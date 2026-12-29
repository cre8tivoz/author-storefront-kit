// Deterministic stand-in for @/lib/db/client. State lives on globalThis so the
// Vite module graph and the test file see the same object.
const state = (globalThis.__adminAuthDbState ??= {
  mode: "ok",
  queries: [],
  begins: 0,
});

export function resetAdminAuthDb(mode = "ok") {
  state.mode = mode;
  state.queries = [];
  state.begins = 0;
  return state;
}

export function getAdminAuthDbState() {
  return state;
}

function makeTx() {
  return (strings, ...values) => {
    const text = strings.join("?");
    state.queries.push({ text, values });

    if (state.mode === "insertRejects" && /insert\s+into\s+admin_auth_events/i.test(text)) {
      return Promise.reject(new Error("simulated insert rejection"));
    }

    return Promise.resolve([]);
  };
}

export function getAuditDb() {
  if (state.mode === "getDbThrows") {
    throw new Error("simulated audit database unavailable");
  }

  return {
    async begin(callback) {
      state.begins += 1;
      if (state.mode === "hang") {
        return new Promise(() => {});
      }
      return Promise.resolve().then(() => callback(makeTx()));
    },
  };
}
