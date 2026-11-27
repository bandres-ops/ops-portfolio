# Operational map: Phase 2

The historical page and canvas remain facades. Access, references, locations, checkpoints, selection, navigation and summary have separate hooks. Map lifecycle, placement and each layer painter are separated from presentation. Requests, errors, drawing order, popups, polling and socket behavior remain unchanged.

Scoped ESLint enforces page <300 lines, components/modules <200 lines, function complexity <=20 and exhaustive dependencies without suppressions. Measured: page 39; largest component 156; largest hook 168; maximum complexity 18.

Effect dependencies were audited: setters and refs are stable. Selection/history updates use a separate live-state ref and do not reconnect the socket. Request sequence guards and cleanup are preserved.

Validation: 45 tests in nine suites; page characterization passes against original and extracted implementations; layer snapshots captured from the original implementation pass after extraction; expanded JSX comparison confirms unchanged markup; full source lint and production build pass. Final CI results are recorded in PR #8.

No migrations, production data changes, participant changes or credential/QR changes.
