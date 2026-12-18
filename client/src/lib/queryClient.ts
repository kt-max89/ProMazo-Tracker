import { QueryClient, QueryFunction } from "@tanstack/react-query";
import { TASK_COMPLETION_EVENT } from "./task-celebration";

async function throwIfResNotOk(res: Response) {
  if (!res.ok) {
    const text = (await res.text()) || res.statusText;
    let message = text;
    try {
      const body = JSON.parse(text);
      if (typeof body?.message === "string") message = body.message;
    } catch {
      // Non-JSON responses are already suitable as the fallback message.
    }
    throw new Error(message || `Request failed with status ${res.status}`);
  }
}

export async function apiRequest(
  method: string,
  url: string,
  data?: unknown | undefined,
): Promise<Response> {
  const res = await fetch(url, {
    method,
    headers: data ? { "Content-Type": "application/json" } : {},
    body: data ? JSON.stringify(data) : undefined,
    credentials: "include",
  });

  await throwIfResNotOk(res);
  if (method.toUpperCase() === "PATCH" && /^\/api\/tasks\/\d+$/.test(url) && res.headers.get("X-Task-Completed") === "1") {
    void res.clone().json().then(task => {
      if (task.status === "done" && typeof window !== "undefined") window.dispatchEvent(new CustomEvent(TASK_COMPLETION_EVENT, { detail: task }));
    }).catch(() => {});
  }
  return res;
}

type UnauthorizedBehavior = "returnNull" | "throw";
export const getQueryFn: <T>(options: {
  on401: UnauthorizedBehavior;
}) => QueryFunction<T> =
  ({ on401: unauthorizedBehavior }) =>
  async ({ queryKey }) => {
    const res = await fetch(queryKey.join("/") as string, {
      credentials: "include",
    });

    if (unauthorizedBehavior === "returnNull" && res.status === 401) {
      return null;
    }

    await throwIfResNotOk(res);
    return await res.json();
  };

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryFn: getQueryFn({ on401: "throw" }),
      refetchInterval: false,
      refetchOnWindowFocus: false,
      staleTime: Infinity,
      retry: false,
    },
    mutations: {
      retry: false,
    },
  },
});
