# Phase 4: scanner

StaffScannerPage remains the public facade. Camera state/controls/decoding, GPS, search, participant data, feedback, incidents, synchronization and scan submission have separate owners. Existing JSX is unchanged after expanding extracted components.

No scan UUID or timestamp generation changed. Durable retries send the original code, clientScanId and offlineScannedAt. The page now delegates to the existing tested offline synchronizer instead of its duplicate loop, which previously incorrectly settled HTTP 500 as a conflict. Explicit terminal results settle; network, 500 and ambiguous results remain pending. Settlements remain scoped to their original owner/event. A session validity predicate stops subsequent requests after owner change. New owner sessions clear prior selection and search, ignore old cache responses and clean up camera/listeners.

Validation: 35 baseline tests passed before extraction; 64 relevant tests pass after extraction. Eighteen original submission traces match requests, overlays, history, cooldown and cleanup. Tests cover accepted/duplicate/terminal results, 500/network, persisted retry keys across module/database restart, owner switch during a request, stale cache responses and camera lifecycle. Real SQLite-backed retry tests remain unchanged.

Measured production maximum: controller hook 196 lines; component 191; complexity 20. Scoped ESLint enforces page <300, modules/components <200, function complexity <=20 and exhaustive dependencies without new suppressions. Full source lint and production build pass. Final complete-suite and integration/browser CI results are recorded in the PR.

No backend routes, payloads, HTTP codes, production data, participants or issued QR values changed. No migration or production deployment.
