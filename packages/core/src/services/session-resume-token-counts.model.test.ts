/**
 * @license
 * Copyright 2026 Qwen Team
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * The token counts saved with a session remember which model the session ran
 * on when they were taken, so that a resume under another model can leave
 * them out.
 */

import { describe, expect, it } from 'vitest';
import type { ChatRecord } from './chatRecordingService.js';
import {
  getResumeTokenCounts,
  resumeTokenCountsForModel,
  type ResumeTokenCounts,
} from './session-resume-token-counts.js';

const T0 = '2026-01-01T00:00:00.000Z';

/** An assistant turn that used 200 prompt tokens; `fields` name the model. */
function turn(fields: object): ChatRecord {
  return {
    uuid: 'a-1',
    parentUuid: null,
    sessionId: 'saved-session',
    timestamp: T0,
    type: 'assistant',
    cwd: '/',
    version: '1.0.0',
    usageMetadata: {
      promptTokenCount: 200,
      candidatesTokenCount: 60,
      thoughtsTokenCount: 20,
      totalTokenCount: 280,
    },
    ...fields,
  } as unknown as ChatRecord;
}

const saved: ResumeTokenCounts = {
  promptTokenCount: 200,
  outputTokenCount: 80,
  isEstimated: false,
  sessionModel: 'model-a',
};

describe('saved token counts and the model that took them', () => {
  it.each([
    ['the serving model, when it was the session model', { model: 'model-a' }],
    [
      'the session model, when another model served the turn',
      { model: 'serving-1', sessionModelId: 'model-a' },
    ],
    [
      'the serving model without its runtime prefix',
      { model: '$runtime|oauth|model-a' },
    ],
  ])('remember %s', (_name, fields) => {
    expect(
      getResumeTokenCounts({ messages: [turn(fields)] })?.sessionModel,
    ).toBe('model-a');
  });

  it.each([
    ['kept for the model that took them', 'model-a', true],
    ['left out for another model', 'model-b', false],
    [
      'kept for the model that took them under its runtime prefix',
      ' $runtime|oauth|model-a ',
      true,
    ],
    ['kept when the active model is unknown', undefined, true],
    ['kept when the active model is blank', '  ', true],
  ])('are %s', (_name, active, kept) => {
    expect(resumeTokenCountsForModel(saved, active)).toBe(
      kept ? saved : undefined,
    );
  });

  it('are kept when the record does not attribute them to any model', () => {
    const { sessionModel: _sessionModel, ...unattributed } = saved;

    expect(resumeTokenCountsForModel(unattributed, 'model-b')).toBe(
      unattributed,
    );
    expect(resumeTokenCountsForModel(undefined, 'model-b')).toBeUndefined();
  });
});
