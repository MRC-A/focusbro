// Faux client Supabase : note chaque requête (table, action, filtres, valeurs) et renvoie les réponses fournies.
import { vi } from "vitest";

export type Query = { table: string; action: string; filters: Record<string, unknown>; values?: unknown };
type Reply = { data?: unknown; error?: unknown };

export function fakeSupabase(reply: (q: Query) => Reply = () => ({})) {
  const queries: Query[] = [];
  const from = (table: string) => {
    const q: Query = { table, action: "select", filters: {} };
    queries.push(q);
    const settle = (single: boolean) => {
      const r = reply(q);
      return { data: r.data ?? (single ? null : []), error: r.error ?? null };
    };
    const chain: unknown = new Proxy(
      {},
      {
        get(_, method: string) {
          if (method === "then") {
            const p = Promise.resolve().then(() => settle(false));
            return p.then.bind(p);
          }
          return (...args: unknown[]) => {
            if (method === "maybeSingle") return Promise.resolve(settle(true));
            if (method === "insert" || method === "update" || method === "delete") {
              q.action = method;
              q.values = args[0];
            } else if (["eq", "neq", "gt", "gte", "lt", "lte", "in", "is"].includes(method)) {
              q.filters[method === "eq" ? (args[0] as string) : `${args[0]} ${method}`] = args[1];
            }
            return chain;
          };
        },
      },
    );
    return chain;
  };
  const rpc = vi.fn(async (name: string, args?: unknown): Promise<{ data: unknown; error: unknown }> => {
    void name;
    void args;
    return { data: [], error: null };
  });
  return { queries, from, rpc };
}
