# Multi-Tenant SaaS Architecture

IdentifiKte operates as a multi-tenant Software-as-a-Service (SaaS). It uses a single PostgreSQL database to store data for all organizations (tenants), utilizing Row Level Security (RLS) to enforce strict data isolation.

## Core Concepts

### Organization
The `organizations` table is the root entity. Every tenant is represented as an Organization. 

### Roles
- **SaaS Owner (`saas_owner`)**: The global owner of the SaaS platform. Has access to the global SaaS SuperAdmin dashboard (`/saas-panel`), bypasses RLS, and does not belong to any organization.
- **Superadmin**: Global system administrators who can create organizations, manage superadmins, and access all events.
- **Owner**: The administrator of an organization. Owners have full access (`*`) to all events and data within their organization.
- **Admin**: An event-level or sub-level administrator within an organization.
- **Staff**: Operational users (checkers, leads, coordinators) who work at specific events.

## Tenant Isolation (Row Level Security)

All tenant-specific tables (`users`, `events_base`, `registrations_base`, `staff`, `audit_logs`, etc.) contain an `organization_id` column. 

PostgreSQL Row Level Security (RLS) is enabled on these tables. The policies ensure that a query can only read or modify rows where `organization_id` matches the current session's active organization.

### Middleware and Database Interceptor

To prevent data leaks, the application never relies purely on WHERE clauses in application code. Instead:

1. **`tenantContext.js` Middleware**: Extracts the `organizationId` from the authenticated user's JWT token and stores it in an `AsyncLocalStorage` context.
2. **`database.js` Interceptor**: Before any query is executed, the database connection pool intercepts the request and runs:
   ```sql
   SET SESSION app.current_org_id = 'the-org-uuid';
   ```
3. **Database Defaults**: In PostgreSQL, the tables are configured so that `INSERT` statements automatically default to `current_setting('app.current_org_id')` for the `organization_id` column.

This ensures that even if an engineer writes `SELECT * FROM registrations`, the database engine will strictly filter the results to only the registrations belonging to the current organization.
