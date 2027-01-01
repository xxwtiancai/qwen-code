/**
 * @license
 * Copyright 2026 Qwen Team
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  ChatCompressionRecordPayload,
  ChatRecord,
} from './chatRecordingService.js';
import { getUsageOutputTokenCountForPromptEstimate } from './tokenEstimation.js';
import { stripRuntimeSnapshotPrefix } from '../utils/runtimeModelPrefix.js';

export interface ResumeTokenCounts {
  promptTokenCount: number;
  outputTokenCount: number;
  isEstimated: boolean;
  /** The session's model when the count was taken; absent when the record does not say. */
  sessionModel?: string;
}

// The record keeps the session's model apart from the serving model only when
// the two differ; otherwise the serving model is the session's.
function sessionModelOf(record: ChatRecord): string | undefined {
  if (record.sessionModelId) {
    return record.sessionModelId;
  }
  return typeof record.model === 'string' && record.model.trim()
    ? stripRuntimeSnapshotPrefix(record.model.trim())
    : undefined;
}

export class ResumeTokenCountsAccumulator {
  private value: ResumeTokenCounts | undefined;

  add(record: ChatRecord): void {
    if (record.type === 'assistant') {
      const usage = record.usageMetadata;
      const candidate = usage?.promptTokenCount ?? usage?.totalTokenCount;
      if (candidate) {
        const sessionModel = sessionModelOf(record);
        this.value = {
          promptTokenCount: candidate,
          outputTokenCount: getUsageOutputTokenCountForPromptEstimate(usage),
          isEstimated: false,
          ...(sessionModel ? { sessionModel } : {}),
        };
      }
      return;
    }

    if (record.type === 'system' && record.subtype === 'chat_compression') {
      const payload = record.systemPayload as
        | ChatCompressionRecordPayload
        | undefined;
      if (payload?.info) {
        this.value = {
          promptTokenCount: payload.info.newTokenCount,
          outputTokenCount: 0,
          isEstimated: payload.info.newTokenCountIsEstimated ?? true,
        };
      }
    }
  }

  finish(): ResumeTokenCounts | undefined {
    return this.value;
  }
}

export function isResumeTokenCountsCandidate(record: ChatRecord): boolean {
  if (record.type === 'assistant') {
    const usage = record.usageMetadata;
    return Boolean(usage?.promptTokenCount ?? usage?.totalTokenCount);
  }
  if (record.type !== 'system' || record.subtype !== 'chat_compression') {
    return false;
  }
  const payload = record.systemPayload as
    | ChatCompressionRecordPayload
    | undefined;
  return payload?.info !== undefined;
}

export function getResumeTokenCounts(conversation: {
  messages: readonly ChatRecord[];
}): ResumeTokenCounts | undefined {
  const accumulator = new ResumeTokenCountsAccumulator();
  for (const record of conversation.messages) accumulator.add(record);
  return accumulator.finish();
}

/**
 * The saved counts as the active model may use them. The model that took them
 * counted the history with its own tokenizer, so a session resumed under
 * another model starts without them, as a transcript without usage does; the
 * first request then estimates the restored history from its content.
 */
export function resumeTokenCountsForModel(
  counts: ResumeTokenCounts | undefined,
  model: string | undefined,
): ResumeTokenCounts | undefined {
  const active = model?.trim() ? stripRuntimeSnapshotPrefix(model.trim()) : '';
  if (!counts?.sessionModel || !active) {
    return counts;
  }
  return counts.sessionModel === active ? counts : undefined;
}

export function getResumePromptTokenCount(conversation: {
  messages: readonly ChatRecord[];
}): number | undefined {
  return getResumeTokenCounts(conversation)?.promptTokenCount;
}
