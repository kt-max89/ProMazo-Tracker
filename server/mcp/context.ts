import { AsyncLocalStorage } from "node:async_hooks";

// Existing services participate in a single MCP write transaction, including
// task history and idempotency. Browser/chat callers have no context.
export const operationContext = new AsyncLocalStorage<{
  executor: any;
  operationId: string;
  changed: boolean;
}>();
