// Deterministic stand-in for @/lib/db/client. Captures every parameterised
// statement the real session module issues so tests can assert on the SQL and
// its bound values without a database. State lives on globalThis because the
// Vite module graph and the test file must see the same object.
const state = (globalThis.__sessionDbState ??= {
  queries: [],
  rows: [],
});

export function resetSessionDb() {
  state.queries = [];
  state.rows = [];
  return state;
}

export function getSessionDbState() {
  return state;
}

export function getDb() {
  return (strings, ...values) => {
    state.queries.push({ text: strings.join("?"), values });
    return Promise.resolve(state.rows);
  };
}
