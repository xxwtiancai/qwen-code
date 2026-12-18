# pr-ui-verify evidence — QwenLM/qwen-code#17320, head c8426d2485

Screenshots of the Web Shell step header for a `get_context_remaining` call
(`crop-*.png` enlarged from `*.page.png`; `*.tool.png` is the header element),
the output of the serve and CLI `localizeToolDisplayName` runs
(`serve-labels.log`, `tui-labels.log`), and the drivers.

Captured 2026-12-18 with the repository's own Playwright harness
(`driver.spec.ts`, Chromium, daemon stubbed by `client/e2e/utils/mockDaemon`)
and `tsx` probes against the PR's tree.
