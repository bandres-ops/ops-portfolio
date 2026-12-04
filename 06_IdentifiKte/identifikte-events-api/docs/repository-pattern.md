# Data Access: Repository Pattern

This document is the **standard for database access** in the Events API. It
describes the pattern that already exists under `src/repositories/`, when to use
it, and how we adopt it going forward. It complements
[`architecture.md`](./architecture.md) (multi-tenant RLS) — read that first, as
tenant isolation is assumed throughout.

## The decision (M1)

- **The repository layer is the target pattern for all SQL.** New data access
  goes through a repository, not raw `db.query(...)` inside a controller or an
  ad-hoc service.
- **Adoption is incremental, not a big-bang rewrite.** At the time of writing,
  ~67 of ~137 controllers still issue raw SQL. We migrate them *opportunistically*
  — when you are already editing a controller for another reason, move its SQL
  into (or into a new) repository. We do **not** schedule a mass migration: each
  moved query must be re-validated against the integration suite (PostgreSQL),
  and a sweeping change across half the controllers is high-risk for little
  immediate benefit.
- **No formal DTO layer.** Input and output are already guarded by Zod
  (validation) and by RLS (tenant scoping). Repositories return plain row
  objects. Normalize a row's shape only where an inconsistent shape has caused a
  real bug — do not add a DTO/mapper tier for its own sake.

If you believe a case justifies deviating from this (e.g. a genuinely
performance-critical path), say so explicitly in the PR rather than silently
bypassing the layer.

## What a repository is

A repository is a class that **encapsulates the SQL for one domain entity or one
cohesive query area**. It extends `BaseRepository` and is exported as a
singleton.

```js
// src/repositories/BaseRepository.js (abridged)
class BaseRepository {
  // Returns the injected transaction client, or the global pool.
  getDb(client = null) {
    return client || db.pool;
  }

  // Execute a parameterized query against the client or the pool.
  async query(sql, params = [], client = null) {
    return await this.getDb(client).query(sql, params);
  }
}
```

A concrete repository:

```js
const BaseRepository = require('./BaseRepository');

class RegistrationRepository extends BaseRepository {
  async findRegistrationsWithFilters(eventId, filters = {}, pagination = {}) {
    // Build parameterized SQL ($1, $2, ...). Never interpolate user input.
    const result = await this.query(
      `SELECT ... FROM registrations r WHERE r.event_id = $1 AND r.deleted_at IS NULL`,
      [eventId],
    );
    return result.rows;
  }
}

// Exported as a singleton — consumers `require` it directly.
module.exports = new RegistrationRepository();
```

Consumers:

```js
const registrationRepository = require('../../../repositories/RegistrationRepository');
// ... inside a controller/service:
const rows = await registrationRepository.findRegistrationsWithFilters(eventId, filters);
```

## Rules

1. **SQL lives in repositories.** Controllers orchestrate HTTP; services
   orchestrate business logic; repositories own SQL. A controller should not
   contain a `db.query(...)` string.
2. **Always parameterize.** Use `$1, $2, ...` placeholders and a `params` array.
   Never build SQL by string-concatenating request values. Dynamic column lists
   (sort columns, filter columns) must come from an **allow-list**, never
   straight from the request.
3. **Do not re-implement tenant isolation.** RLS + the `database.js` interceptor
   enforce `organization_id` scoping at the engine level (see
   [`architecture.md`](./architecture.md)). Repository `WHERE` clauses filter by
   *business* keys (`event_id`, status, …), not by `organization_id`. Adding a
   manual org filter is redundant and signals a misunderstanding of the model.
4. **Return plain rows / row objects.** No DTO mapper tier (see the decision
   above). `parseInt` counts and coerce obviously-typed scalars where a caller
   would otherwise get a string, but do not reshape wholesale.
5. **One singleton per repository.** Export `new XRepository()`. Repositories are
   stateless (all state lives in the DB), so a shared instance is safe and avoids
   per-request allocation.

## Transactions

For atomic multi-step writes, wrap the work in `db.withTransaction` and thread
the `client` through every repository call so they share one transaction:

```js
const db = require('../config/database');

await db.withTransaction(async (client) => {
  await someRepository.insertX(payload, client);
  await otherRepository.updateY(id, patch, client);
  // throwing here rolls the whole thing back
});
```

- `withTransaction` opens the connection, runs `BEGIN`, calls your callback with
  the `client`, then `COMMIT`s — or `ROLLBACK`s and re-throws on any error.
- A repository method that must participate in a transaction takes `client` as
  its **last argument** and passes it to `this.query(sql, params, client)`.
  Omitting `client` runs the method on the pool (its own implicit transaction).
- Both `withTransaction` and the plain `query` path **require an active tenant
  context** (`tenantContext` / `AsyncLocalStorage`); they throw
  `TENANT_CONTEXT_REQUIRED` otherwise. Background jobs and scripts must establish
  a tenant/global context before touching the DB.

## Error handling

- Let unexpected DB errors propagate. Express 5 auto-forwards async rejections to
  the error middleware; a `try/catch` that only re-throws or calls `next(err)`
  adds nothing.
- Keep a `catch` **only** when it does real work: a `ROLLBACK`/cleanup, or
  translating a specific driver error (e.g. a unique-violation `23505`) into a
  domain `AppError`.

## Where to put a new repository

- One file per entity/area under `src/repositories/`, named `XRepository.js`
  (PascalCase for the entity class).
- Large query areas may use a subfolder of focused query modules (see
  `repositories/finance/`, `repositories/superadmin/`), re-exported or consumed
  by the area's repository/service.

## Checklist for a PR that touches data access

- [ ] New SQL is in a repository, not in a controller.
- [ ] Every value is parameterized; dynamic identifiers come from an allow-list.
- [ ] No manual `organization_id` filter added (RLS owns that).
- [ ] Multi-step writes use `withTransaction` and pass `client` through.
- [ ] No new DTO/mapper tier introduced.
- [ ] Integration tests (`npm run test:integration`, needs PostgreSQL) pass for
      the touched area.
