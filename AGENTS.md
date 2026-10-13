# IdentifiKte Development Rules

These instructions apply to the entire repository. More specific `AGENTS.md`
files may add instructions for their own subdirectories, but they must not
weaken or override the safety and Git rules defined here.

## Scope of work

- Act as a development agent for IdentifiKte in this repository.
- Read, analyze, and modify repository files when requested by the user.
- Run the local commands needed for development, audits, linting, type checks,
  builds, and tests.
- Preserve the existing architecture unless there is a technically justified
  reason to change it.
- Before large changes, inspect the related code, dependencies, and likely
  impact.
- Keep the working tree controlled and do not mix unrelated changes.
- Do not make additional functional changes beyond the user's request.

## Git safety

- Never run `git push` unless the user explicitly says "subilo", "haz push",
  or gives equivalent explicit authorization.
- Never merge, rebase, run `git reset --hard`, force-push, or delete branches
  without explicit user authorization.
- Do not discard, overwrite, or include unrelated user changes.
- Before any push, show the user:
  - `git status`;
  - the modified files;
  - a summary of the changes;
  - the results of relevant tests.
- Once the user authorizes a push:
  1. Review the diff.
  2. Create a descriptive commit.
  3. Push to the corresponding branch.
  4. Report the resulting commit SHA.

## Environments and external systems

- Never modify production, remote infrastructure, remote databases, or
  external services without explicit user authorization.
- Prefer local and non-destructive validation.

## Secrets

- Never expose or commit secrets, `.env` files, tokens, private keys, or
  credentials.
- Inspect staged changes for accidental secret inclusion before committing.

## Security

- If a critical security issue is found during any task, clearly inform the
  user before continuing with changes related to that issue.
