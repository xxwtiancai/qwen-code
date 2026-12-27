# pr-ui-verify evidence — QwenLM/qwen-code#17321, head 224d5ffead

What the `/context` command shows for a conversation that carries images, on
this head: `per-image.txt` is the observation with one image at a time (the
exact charge and the `Messages` row as displayed), `per-image.json` and
`numbers.json` the same numbers as data, `control.txt` / `default.txt` /
`override.txt` the text the command returns in its non-interactive and ACP
modes (without images, with all of them, and with an explicitly configured
estimate), `interactive.txt` the frame of the interactive dashboard, and
`driver.test.tsx` the driver. `mutate.py` and `mutation-check.txt` are the
mutation check recorded in two review threads.

Captured 2026-12-27 with a temporary vitest driver placed next to the command
in the PR's worktree (not for commit); core's built output was from the same
head. The images are header-only and the conversation is a fixture.
