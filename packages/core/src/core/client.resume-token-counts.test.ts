/**
 * @license
 * Copyright 2026 Qwen Team
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * A resumed session inherits the prompt and output token counts of its last
 * recorded turn. The model that turn ran on took them, so a session resumed
 * under another model does not start from them: that model's count of the
 * history says nothing about the window of the one now in use.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { LlmClient } from './client.js';
import type { Config } from '../config/config.js';
import type { ResumedSessionData } from '../services/sessionService.js';
import type { LlmChat } from './llm-chat.js';
import { uiTelemetryService } from '../telemetry/uiTelemetry.js';
import { modelText } from '../test-utils/model-fixtures.js';

const T0 = '2026-01-01T00:00:00.000Z';
const SAVED = 'model-a';
const ACTIVE = 'model-b';

/** A transcript whose last turn ran on `model` and used 200 prompt tokens. */
function savedSession(model: string): ResumedSessionData {
  return {
    conversation: {
      sessionId: 'saved-session',
      projectHash: 'project-1',
      startTime: T0,
      lastUpdated: T0,
      messages: [
        {
          uuid: 'a-1',
          parentUuid: null,
          sessionId: 'saved-session',
          timestamp: T0,
          type: 'assistant',
          cwd: '/',
          version: '1.0.0',
          model,
          message: modelText('done'),
          usageMetadata: {
            promptTokenCount: 200,
            candidatesTokenCount: 60,
            thoughtsTokenCount: 20,
            totalTokenCount: 280,
          },
        },
      ],
    },
    filePath: '/test/session.jsonl',
    lastCompletedUuid: null,
  } as unknown as ResumedSessionData;
}

/** The counts the selective restore hands over for that turn. */
function savedCounts(sessionModel?: string) {
  return {
    promptTokenCount: 200,
    outputTokenCount: 80,
    isEstimated: false,
    ...(sessionModel ? { sessionModel } : {}),
  };
}

function makeEnv() {
  let resumedData: ResumedSessionData | undefined;
  let runtime: object | undefined;
  let model = SAVED;
  const config = {
    getSessionId: () => 'saved-session',
    getResumedSessionData: () => resumedData,
    getSessionRestoreRuntime: () => runtime,
    getToolRegistry: () => ({ getTool: () => undefined }),
    getModel: () => model,
  } as unknown as Config;
  const client = new LlmClient(config);
  const seed = vi.fn();
  const fakeChat = {
    seedResumeTokenCounts: seed,
    setCompletedToolCallIds: vi.fn(),
  } as unknown as LlmChat;
  vi.spyOn(client, 'startChat').mockImplementation(async function (
    this: LlmClient,
  ) {
    (this as unknown as { chat: LlmChat }).chat = fakeChat;
    return fakeChat;
  });
  const activate = (active: string) => {
    model = active;
    return client.initialize();
  };
  return {
    seed,
    resumeTranscript: (saved: ResumedSessionData, active: string) => {
      resumedData = saved;
      return activate(active);
    },
    resumeRuntime: (counts: object, active: string) => {
      runtime = {
        apiHistory: [],
        resumeTokenCounts: counts,
        uiTelemetryEvents: [],
        recording: { lastCompletedUuid: 'a-1', turnParentUuids: [] },
        goalRecords: [],
        initialTurn: 0,
        backgroundNotificationTaskIds: [],
      };
      return activate(active);
    },
  };
}

describe('token counts of a session resumed under another model', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('does not seed a transcript count another model took', async () => {
    const env = makeEnv();

    await env.resumeTranscript(savedSession(SAVED), ACTIVE);

    expect(env.seed).not.toHaveBeenCalled();
    expect(uiTelemetryService.getLastPromptTokenCount()).not.toBe(200);
  });

  it('does not seed a selective-restore count another model took', async () => {
    const env = makeEnv();

    await env.resumeRuntime(savedCounts(SAVED), ACTIVE);

    expect(env.seed).not.toHaveBeenCalled();
  });

  it('seeds a transcript count under the model that took it', async () => {
    const env = makeEnv();

    await env.resumeTranscript(savedSession(SAVED), SAVED);

    expect(env.seed).toHaveBeenCalledWith(200, 80, false);
  });

  it('seeds a selective-restore count under the model that took it', async () => {
    const env = makeEnv();

    await env.resumeRuntime(savedCounts(SAVED), SAVED);

    expect(env.seed).toHaveBeenCalledWith(200, 80, false);
  });

  it('seeds a count the transcript does not attribute to any model', async () => {
    const env = makeEnv();

    await env.resumeRuntime(savedCounts(), ACTIVE);

    expect(env.seed).toHaveBeenCalledWith(200, 80, false);
  });
});
