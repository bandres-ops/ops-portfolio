# Workflow files in this monorepo

GitHub Actions discovers repository workflows only under the repository-root
`.github/workflows/` directory. This nested directory is inside
`06_IdentifiKte/`, so none of the YAML files beside this README is executable
as a workflow in the `ops-portfolio` repository.

The active CI and security controls live under the root `.github/workflows/`:

- `ci.yml` runs repository CI and the workflow-bypass guard.
- The root CI workflow's `critical-browser-e2e` job installs the locked browser
  runner and executes `e2e-audit/tests/critical-flows.spec.js` against isolated
  PostgreSQL and local payment mocks. A failed journey fails that CI check.
- `security-controls.yml` runs production dependency auditing and scans every
  commit introduced by each pull request or push for secrets.
- `codeql.yml` runs CodeQL analysis.

The nested files are retained as historical pipeline specifications. They are
not a source of required or active protection for this monorepo. Update the
root workflows when changing active repository checks.

The PostgreSQL backup and restore-test workflows have been moved to the root
`.github/workflows/postgres-backup-r2.yml` and
`.github/workflows/postgres-restore-test.yml`. They are no longer retained here
as duplicate historical YAML files. Their configuration is documented in
`06_IdentifiKte/docs/backups-and-restore.md`.
