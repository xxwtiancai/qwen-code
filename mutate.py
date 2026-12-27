#!/usr/bin/env python3
"""Applies one named mutation to the PR 17321 worktree (source files only),
for a mutation check of the image budget tests. Prints the test cases that
fail under it. The caller restores the files with git checkout afterwards.
usage: mutate.py <name>   (names: m1a, m1b, m1c, m2)"""
import pathlib
import subprocess
import sys

WT = pathlib.Path(
    '/Users/xiongweixiao/main/OpenSource/qwen-code/.worktrees/f17321/packages/core'
)
BASE = WT / 'src/core/baseLlmClient.ts'
SLIM = WT / 'src/services/compactionInputSlimming.ts'

# Guard 1: only an image priced above the flat estimate is a candidate.
GUARD1 = [
    (SLIM, "      if (above <= 0) return part;\n      pricedAboveFlat += above;\n",
            "      pricedAboveFlat += Math.max(above, 1);\n"),
]
# Guard 2: the request is rebuilt only if it was not too short under flat pricing.
GUARD2 = [
    (BASE, "  if (basePriced) {\n", "  if (basePriced || true) {\n"),
]
# The rebuilt request carries a limit of its own on every wire.
CEILING = [
    (BASE, "      { carryCeiling: true },\n", "      {},\n"),
]
MUTATIONS = {'m1a': GUARD1, 'm1b': GUARD2, 'm1c': GUARD1 + GUARD2, 'm2': CEILING}

name = sys.argv[1]
for path, old, new in MUTATIONS[name]:
    text = path.read_text(encoding='utf8')
    assert text.count(old) == 1, (path.name, old, text.count(old))
    path.write_text(text.replace(old, new), encoding='utf8')
print(f'applied {name}:', ', '.join(p.name for p, _, _ in MUTATIONS[name]))

r = subprocess.run(
    ['npx', 'vitest', 'run', 'src/core/baseLlmClient.image-budget.test.ts'],
    cwd=WT, capture_output=True, text=True,
)
out = r.stdout + r.stderr
fails = sorted({line.strip().split(' > ')[-1][:110]
                for line in out.splitlines()
                if line.strip().startswith('×') or ' FAIL ' in line and '>' in line})
print('vitest rc:', r.returncode)
summary = [line.strip() for line in out.splitlines()
           if line.strip().startswith(('Tests ', 'Test Files '))]
print(' | '.join(summary))
for f in fails:
    print('  FAIL', f)
