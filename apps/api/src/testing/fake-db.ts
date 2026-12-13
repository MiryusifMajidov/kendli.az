/**
 * Test double for the Drizzle database: every query builder chain records its calls and, when awaited,
 * resolves to the next queued result (in await order, so subquery builders that are never awaited do
 * not consume results). Lets service specs check what is selected and how rows are mapped without a
 * running Postgres. Only imported by *.spec.ts files.
 */
export interface RecordedCall {
  chain: number;
  method: string;
  args: unknown[];
}

export function fakeDb(results: unknown[]) {
  const calls: RecordedCall[] = [];
  /** awaited[n] = chain id of the n-th awaited query. */
  const awaited: number[] = [];
  let chains = 0;

  const chain = (id: number): unknown => {
    const proxy: unknown = new Proxy(
      {},
      {
        get(_target, prop) {
          if (prop === 'then') {
            return (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => {
              const result = results[awaited.length] ?? [];
              awaited.push(id);
              return Promise.resolve(result).then(resolve, reject);
            };
          }
          return (...args: unknown[]) => {
            calls.push({ chain: id, method: String(prop), args });
            return proxy;
          };
        },
      },
    );
    return proxy;
  };

  const start = (method: string) => (...args: unknown[]) => {
    const id = chains++;
    calls.push({ chain: id, method, args });
    return chain(id);
  };

  const db: Record<string, unknown> = {
    select: start('select'),
    insert: start('insert'),
    update: start('update'),
    delete: start('delete'),
    /** Raw SQL; queue `{ rows: [...] }` for it, the node-postgres result shape. */
    execute: start('execute'),
    transaction: (fn: (tx: unknown) => unknown) => Promise.resolve(fn(db)),
  };

  /** Calls of the n-th awaited query, e.g. callsOf(0) for the first one executed. */
  const callsOf = (n: number) => calls.filter((c) => c.chain === awaited[n]);
  const arg = (n: number, method: string) => callsOf(n).find((c) => c.method === method)?.args[0];
  const executed = () => awaited.length;

  return { db: db as never, calls, callsOf, arg, executed };
}

export const PUBLIC_BASE = 'https://media.kendli.test';
export const fakeConfig = { get: () => PUBLIC_BASE } as never;
