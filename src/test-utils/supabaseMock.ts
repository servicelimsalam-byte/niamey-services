/**
 * Fabrique un faux client Supabase pour les tests unitaires des services.
 * `from()` renvoie un builder chaînable dont les méthodes terminales
 * (single/maybeSingle) résolvent la valeur passée via __setChain.
 */
export type SupabaseMock = {
  auth: { getUser: jest.Mock };
  from: jest.Mock;
  rpc: jest.Mock;
  functions: { invoke: jest.Mock };
  channel: jest.Mock;
  removeChannel: jest.Mock;
  storage: {
    from: jest.Mock;
  };
  __setChain: (result: { data: unknown; error: unknown }) => void;
};

function chain(terminal: () => { data: unknown; error: unknown }) {
  const cache = new Map<string | symbol, unknown>();
  const builder = new Proxy(
    {},
    {
      get: (_target, prop) => {
        if (typeof prop === 'symbol') return undefined;
        if (prop === 'then') {
          // Le builder est awaitable : il résout le résultat terminal,
          // comme le client Supabase réel dont les requêtes sont des PromiseLike.
          return (resolve: (value: unknown) => void) => resolve(terminal());
        }
        if (prop === 'maybeSingle' || prop === 'single') {
          return jest.fn(terminal);
        }
        if (!cache.has(prop)) {
          cache.set(prop, jest.fn(() => builder));
        }
        return cache.get(prop);
      },
    },
  );
  return builder;
}

export function buildSupabaseMock(): SupabaseMock {
  let current: { data: unknown; error: unknown } = { data: null, error: null };
  const m: SupabaseMock = {
    auth: {
      getUser: jest.fn().mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null }),
    },
    from: jest.fn(() => chain(() => current)),
    rpc: jest.fn().mockResolvedValue({ data: null, error: null }),
    functions: {
      invoke: jest.fn().mockResolvedValue({
        data: { payment_id: 'p-1', reference: 'idem-key', status: 'pending' },
        error: null,
      }),
    },
    channel: jest.fn(() => ({
      on: jest.fn(() => ({
        on: jest.fn(() => ({ subscribe: jest.fn(() => ({ unsubscribe: jest.fn() })) })),
      })),
    })),
    removeChannel: jest.fn(),
    storage: {
      from: jest.fn(() => ({
        upload: jest.fn().mockResolvedValue({ data: { path: 'user-1/x.jpg' }, error: null }),
        getPublicUrl: jest
          .fn()
          .mockReturnValue({ data: { publicUrl: 'https://cdn.supabase.co/post-media/user-1/x.jpg' } }),
      })),
    },
    __setChain: (result) => {
      current = result;
    },
  };
  return m;
}
