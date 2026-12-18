# pr-ui-verify evidence — QwenLM/qwen-code#17320, head bd55f8e280

Re-run of the report first made for `c8426d2485` (branch
`ui-verify-17320-c8426d2485`), on the head that merges `main` through
`bf6cb55291`. The PR's diff is unchanged from that head apart from one entry
in a deferred-tool list in a test file.

Screenshots of the Web Shell step header for a `get_context_remaining` call
(`crop-*.png` enlarged 4x from `*.page.png`; `*.tool.png` is the header
element; `*.box.json` is where the header was drawn), the output of the serve
and CLI `localizeToolDisplayName` runs (`serve-labels.log`, `tui-labels.log`),
and the drivers.

Captured 2026-12-18 18:16 UTC with the repository's own Playwright harness
(`driver.spec.ts`, Chromium, daemon stubbed by `client/e2e/utils/mockDaemon`)
and `tsx` probes against the PR's tree; 3 of 3 browser tests passed.
