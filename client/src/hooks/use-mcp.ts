import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";

export const MCP_ENDPOINT = "https://promazo-tasks.replit.app/mcp";
export type McpConnection = {
  id: string;
  clientName: string;
  scopes: string[];
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
};
export type McpIdentity = { userId: number; displayName: string };
export type McpConnections = { endpoint: string; connections: McpConnection[]; currentUser: McpIdentity; csrfToken: string };
export type McpTrace = {
  id: string; actorName: string; clientName: string; tool: string;
  targetId: number | null; startedAt: string; finishedAt: string | null;
  durationMs: number | null; outcome: string; summary: string;
};
export type TraceFilters = { tool: string; outcome: string; userId: string; since: string; operation?:string };
export type McpConsent = {
  clientName: string; redirectUri: string; scopes: string[]; csrfToken: string; currentUser: McpIdentity;
};

async function read<T>(url: string): Promise<T> {
  return (await apiRequest("GET", url)).json();
}
async function post<T>(url: string, body: unknown): Promise<T> {
  return (await apiRequest("POST", url, body)).json();
}

export function useMcpConnections() {
  return useQuery<McpConnections>({
    queryKey: ["/api/mcp/connections"],
    queryFn: () => read("/api/mcp/connections"),
    staleTime: 0,
    gcTime: 0,
  });
}

export function useMcpSetup() {
  return useMutation({
    mutationFn: (csrfToken: string) => post<{ url: string; expiresAt: string }>("/api/mcp/setup", { csrfToken }),
    gcTime: 0,
  });
}

export function useConsumeMcpSetup() {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (body: { token: string; csrfToken: string }) =>
      post<{ endpoint: string }>("/api/mcp/setup/consume", body),
    onSuccess: () => { void cache.invalidateQueries({ queryKey: ["/api/mcp/connections"] }); },
    gcTime: 0,
  });
}

export function useRevokeMcpConnection() {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, csrfToken }: { id: string; csrfToken: string }) => {
      await apiRequest("POST", `/api/mcp/connections/${encodeURIComponent(id)}/revoke`, { csrfToken });
      return id;
    },
    onSuccess: (id) => {
      cache.setQueryData<McpConnections>(["/api/mcp/connections"], old => old && ({
        ...old,
        connections: old.connections.map(item => item.id === id ? { ...item, revokedAt: new Date().toISOString() } : item),
      }));
    },
  });
}

export function useMcpTraces(filters: TraceFilters) {
  return useInfiniteQuery({
    queryKey: ["/api/mcp/traces", filters],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams({ offset: String(pageParam), limit: "25", ...filters });
      return read<{ items: McpTrace[]; nextOffset: number | null }>(`/api/mcp/traces?${params}`);
    },
    getNextPageParam: page => page.nextOffset ?? undefined,
    staleTime: 0,
    refetchInterval: 5000,
  });
}

export function useMcpMembers(enabled: boolean) {
  return useQuery<{ id: number; displayName: string; email: string }[]>({
    queryKey: ["/api/admin/users"],
    queryFn: () => read("/api/admin/users"),
    enabled,
  });
}

export function useMcpConsent(request: string) {
  return useQuery<McpConsent>({
    queryKey: ["/api/mcp/consent", request],
    queryFn: () => read(`/api/mcp/consent?${new URLSearchParams({ request })}`),
    enabled: !!request,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
}

export function useDecideMcpConsent() {
  return useMutation({
    mutationFn: (body: { request: string; csrfToken: string; approve: boolean; write: boolean }) =>
      post<{ redirectUrl: string }>("/api/mcp/consent", body),
    onSuccess: result => { window.location.assign(result.redirectUrl); },
    gcTime: 0,
  });
}
