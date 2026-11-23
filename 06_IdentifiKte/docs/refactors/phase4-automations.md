# Phase 4: automations

AdvancedAutomationBuilder remains the public facade. Draft state, shared field controls, predicates/groups, modern/legacy layouts and individual action editors are separated. Each of the six action editors receives local config and onConfigChange plus only its required catalogs; none receives the whole draft, sibling actions or a save callback. Delay has its own editor.

Tree normalization and immutable child replacement/removal/append operations are pure utilities. Group creation retains the existing maximum depth of five. Existing IDs, action/delay order, entitlement validation and save payloads are preserved.

Ten characterization tests passed before and after extraction, including six DOM snapshots captured from the original implementation. Twenty-seven targeted tests cover normalization, all action types, depth boundaries, nested edits, input immutability, isolated editor changes and execution order. Two preexisting editor defects found by focused tests are corrected: type selection called onChange twice (the second value was undefined); delay fields read step.config instead of step.delay. Their intended save shape is unchanged.

Measured production maximum: component 108 lines; draft hook 98; complexity 19. Scoped ESLint enforces components/modules <200 lines, complexity <=20 and exhaustive dependencies without new suppressions. Full source lint and production build pass. Final complete-suite and integration/browser CI results are recorded in the PR.

No API, production rules, participant records or issued QR values changed. No migration or deployment.
