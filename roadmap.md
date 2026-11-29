# Migration roadmap

- [x] Inspect the archive safely; inventory screens, schema, auth, uploads, providers, public endpoints, and scheduled work without running imported code.
- [x] Rebuild the SnapSolve pages and APIs, recreate its Cloud schema/login boundaries, and add the private storage and daily sync schedule.
- [x] Sanitize the newly attached backup; it contains source code, but no importable database or user records.
- [x] Port the missing NCERT citations and quiz-boundary fixes from d0f61f3; 9dc and 45c changed only the source roadmap.
- [x] Restyle the existing Reader report with a responsive table based on actual on-device reads; original database rows still await export.
- [x] Confirm the latest GitHub backup ZIP is identical to the earlier source archive; its d0 NCERT/quiz changes are now merged without copying dependencies, builds, caches, or secrets.
- [x] Verify the homepage and report table; the build, 30 focused tests, mobile/desktop rendering, filters, and clear action passed.
- [x] Verify the Reader report modernization is already present on GitHub main; the report route and local read-log helper match the project exactly.
- [x] Check the reported backend issue; preview logs showed 28 successful requests and no runtime exceptions.
- [ ] Complete live AI, auth, data, and scheduled-sync verification after original records and provider access are supplied.
- [x] Add and verify the uploaded direct Obsidian Vault quiz-save feature; build and 40 focused tests passed.
- [x] Fix the six previously reported test failures; the full suite now has 800 passing tests and 2 live-provider checks skipped.
- [x] Run the full suite (800 passed, 2 live checks skipped) and add the verified fixes to the connected GitHub repository.
- [ ] Connect GitHub API in the new workspace, then push the tested fixes (local commit 258cd74) to GitHub main.
