/**
 * @license
 * Copyright 2026 Qwen
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import { AgentTerminateMode } from './runtime/agent-types.js';
import { toModelVisibleSubagentResult } from './subagent-result.js';

describe('toModelVisibleSubagentResult', () => {
  it.each([
    ['', ''],
    ['plain text', 'plain text'],
    ['<summary>just summary</summary>', 'just summary'],
    ['<analysis>scratch</analysis><summary>visible</summary>', 'visible'],
    [
      '<analysis>scratch <summary>hidden</summary></analysis><summary>visible</summary>',
      'visible',
    ],
    [
      '<analysis type="scratch">scratch</analysis><summary kind="final">visible</summary>',
      'visible',
    ],
    ['<analysis>scratch\n<summary>visible</summary>', 'visible'],
    ['a<analysis>one</analysis>b<analysis>two</analysis>', 'ab'],
    ['prefix <summary>visible</summary> suffix', 'prefix visible suffix'],
    [
      'important context<summary>additional info</summary>',
      'important context additional info',
    ],
    [
      '<summary>part1</summary> middle <summary>part2</summary>',
      'part1 middle part2',
    ],
    [
      '<analysis>scratch</analysis><summary>Fix: replace <analysis> tag in src/app.tsx line 42</summary>',
      'Fix: replace <analysis> tag in src/app.tsx line 42',
    ],
    [
      '<summary>visible <analysis>hidden scratch</analysis></summary>',
      'visible',
    ],
    ['<analysis>outer<analysis>inner</analysis>LEAKED</analysis>', ''],
    [
      '<summary>visible <analysis>outer<analysis>inner</analysis>LEAKED</analysis></summary>',
      'visible',
    ],
    ['<summary>Done<analysis/>leaked</summary>', 'Done leaked'],
    ['literal </analysis> marker', 'literal </analysis> marker'],
    // The spacing of the result's own text stays: the indentation of a list
    // and of a code block inside a summary.
    ['plan:\n  - a\n  - b', 'plan:\n  - a\n  - b'],
    [
      '<summary>\n```python\ndef f():\n    if x:\n        return 1\n```\n</summary>',
      '```python\ndef f():\n    if x:\n        return 1\n```',
    ],
    // The two sides of a removed tag or block are joined by one space at
    // most, whichever side already has one.
    ['a <summary>b</summary> c', 'a b c'],
    ['a <analysis>x</analysis> b', 'a b'],
    ['a <analysis/> b', 'a b'],
    ['<summary>b <analysis>x</analysis> y</summary>', 'b y'],
    ['<summary>Done <analysis/> leaked</summary>', 'Done leaked'],
  ])('returns model-visible text for %j', (input, expected) => {
    expect(toModelVisibleSubagentResult(input)).toBe(expected);
  });

  it('preserves raw diagnostics for non-goal terminations', () => {
    const raw = '<analysis>debug</analysis><summary>partial</summary>';

    expect(toModelVisibleSubagentResult(raw, AgentTerminateMode.ERROR)).toBe(
      raw,
    );
  });
});
