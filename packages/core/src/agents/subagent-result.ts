/**
 * @license
 * Copyright 2026 Qwen
 * SPDX-License-Identifier: Apache-2.0
 */

import { AgentTerminateMode } from './runtime/agent-types.js';

function isClosingAnalysisTag(tag: string): boolean {
  return tag.startsWith('</');
}

function isSelfClosingTag(tag: string): boolean {
  return tag.endsWith('/>');
}

function findAnalysisCloseEnd(text: string, from: number): number {
  const tagPattern = /<\/?analysis\b[^>]*>/gi;
  let depth = 1;
  tagPattern.lastIndex = from;

  while (true) {
    const match = tagPattern.exec(text);
    if (!match) {
      return -1;
    }

    const tag = match[0].toLowerCase();
    if (isClosingAnalysisTag(tag)) {
      depth -= 1;
      if (depth === 0) {
        return match.index + match[0].length;
      }
    } else if (!isSelfClosingTag(tag)) {
      depth += 1;
    }
  }
}

// A space the text has on both sides of a removed block would double up, so
// the scan resumes past the second one.
function skipDoubledSpace(result: string, text: string, index: number): number {
  return result.endsWith(' ') && text[index] === ' ' ? index + 1 : index;
}

// Cuts a tag or block out and joins its two sides with one space at most: a
// space either side already has is that space. Only the removal is joined,
// so the spacing of the result's own text, such as indented code, stays.
function cutOut(
  result: string,
  text: string,
  index: number,
  start: number,
  end: number,
): [string, number] {
  result += text.slice(index, start);
  if (result.endsWith(' ')) {
    return text[end] === ' ' ? [result, end + 1] : [result, end];
  }
  return [text[end] === ' ' ? result : result + ' ', end];
}

function stripClosedAnalysisBlocks(text: string): string {
  const tagPattern = /<\/?analysis\b[^>]*>/gi;
  let result = '';
  let index = 0;

  while (true) {
    tagPattern.lastIndex = index;
    const match = tagPattern.exec(text);
    if (!match) {
      return result + text.slice(index);
    }

    const tag = match[0].toLowerCase();
    const start = match.index;
    const end = start + match[0].length;

    if (isClosingAnalysisTag(tag)) {
      result += text.slice(index, end);
      index = end;
      continue;
    }

    if (isSelfClosingTag(tag)) {
      [result, index] = cutOut(result, text, index, start, end);
      continue;
    }

    const closeEnd = findAnalysisCloseEnd(text, end);
    if (closeEnd === -1) {
      result += text.slice(index, end);
      index = end;
      continue;
    }

    [result, index] = cutOut(result, text, index, start, closeEnd);
  }
}

function stripSummaryTags(text: string): string {
  const tagPattern = /<\/?summary\b[^>]*>/gi;
  let result = '';
  let index = 0;

  while (true) {
    tagPattern.lastIndex = index;
    const match = tagPattern.exec(text);
    if (!match) {
      return result + text.slice(index);
    }

    [result, index] = cutOut(
      result,
      text,
      index,
      match.index,
      match.index + match[0].length,
    );
  }
}

function stripVisibleTags(text: string): string {
  return stripSummaryTags(stripClosedAnalysisBlocks(text));
}

function stripAnalysisOutsideSummary(text: string): string {
  const tagPattern = /<\/?(?:analysis|summary)\b[^>]*>/gi;
  let result = '';
  let index = 0;
  let summaryDepth = 0;

  while (true) {
    tagPattern.lastIndex = index;
    const match = tagPattern.exec(text);
    if (!match) {
      return result + text.slice(index);
    }

    const tag = match[0].toLowerCase();
    const start = match.index;
    const end = start + match[0].length;

    if (summaryDepth > 0) {
      result += text.slice(index, end);
      if (tag.startsWith('<summary')) {
        summaryDepth += 1;
      } else if (tag.startsWith('</summary')) {
        summaryDepth -= 1;
      }
      index = end;
      continue;
    }

    if (tag.startsWith('<summary')) {
      result += text.slice(index, end);
      summaryDepth = 1;
      index = end;
      continue;
    }

    if (!tag.startsWith('<analysis')) {
      result += text.slice(index, end);
      index = end;
      continue;
    }

    result += text.slice(index, start);
    if (isSelfClosingTag(tag)) {
      index = skipDoubledSpace(result, text, end);
      continue;
    }

    const closeEnd = findAnalysisCloseEnd(text, end);
    if (closeEnd !== -1) {
      index = closeEnd;
    } else {
      const rest = text.slice(end);
      const summaryIndex = rest.search(/<summary\b[^>]*>/i);
      index = summaryIndex === -1 ? text.length : end + summaryIndex;
    }
    index = skipDoubledSpace(result, text, index);
  }
}

/** Keeps successful subagent scratchpad tags out of the parent model context. */
export function toModelVisibleSubagentResult(
  text: string,
  terminateMode = AgentTerminateMode.GOAL,
): string {
  if (terminateMode !== AgentTerminateMode.GOAL) {
    return text;
  }

  return stripVisibleTags(stripAnalysisOutsideSummary(text).trim()).trim();
}
