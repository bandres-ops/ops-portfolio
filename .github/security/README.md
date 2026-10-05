# Repository security checks

`security-controls.yml` audits production dependencies in all seven locked
packages on pull requests, pushes to `main`, and weekly. The weekly run detects
new registry advisories even when package files have not changed.

The audit uses `npm audit --omit=dev --audit-level=high`. The policy script
accepts only the exact HIGH/CRITICAL GHSA entries recorded in
`dependency-audit-baseline.json`; a new advisory or a severity increase fails
the job. Low and moderate findings are reported by the audit but do not gate
this check. Remove baseline entries after the affected dependency is fixed.

The snapshot records existing production debt, including one CRITICAL and six
HIGH advisories in marketing, 25 HIGH in attendee-mobile, and smaller HIGH
baselines in attendee-web and staff-mobile. The API production baseline has
three MODERATE and no HIGH/CRITICAL findings. A full API audit also reports
three known HIGH development advisories through nodemon, chokidar, and braces;
`--omit=dev` excludes them.

Gitleaks runs on pull requests and pushes, scanning every commit introduced by
that event with full Git history available and fully redacted output. This
keeps prior history outside the event range from making every later change
fail while still checking all commits added by a change.
