# pr-ui-verify evidence — QwenLM/qwen-code#17320, head 9dbb001938

Screenshots of the Web Shell step header for a `get_context_remaining` call
in each of the six languages the Web Shell ships (`*.page.png` is the page,
`*.tool.png` the header element), the Playwright list output
(`web-shell-run.log`), the output of the serve `localizeToolDisplayName` run
for the twelve locales the package ships (`label-probe.out`), and the drivers.

Captured 2026-12-27 with the repository's own Playwright harness
(`driver.spec.ts`, Chromium, daemon stubbed by `client/e2e/utils/mockDaemon`)
and a `tsx` probe against the PR's tree (`label-probe.mts`).
