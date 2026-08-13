const { AsyncLocalStorage } = require('async_hooks');
const store = new AsyncLocalStorage();

const runWithTenantContext = (context, fn) => {
  return store.run(context, fn);
};

async function dbQuery() {
  const context = store.getStore();
  console.log('Context inside dbQuery:', context);
  return 'ok';
}

async function fetchUser() {
  return await dbQuery();
}

async function login() {
  runWithTenantContext({ bypassRLS: true }, async () => {
    await fetchUser();
  });
}

login();
