// Temporary, not for commit: runs the real /context command on a fixture
// conversation that carries images of several kinds, and saves what it shows
// in both of its forms: the interactive dashboard and the text form (#17321).
import { describe, it, expect, vi, afterEach } from 'vitest';
import * as fs from 'node:fs';
import { cleanup, render } from 'ink-testing-library';
import type { Content } from '@google/genai';
import type { Config } from '@qwen-code/qwen-code-core';
import {
  buildAvailableSkillsReminder,
  wrapSystemReminder,
} from '@qwen-code/qwen-code-core/core/environmentContext.js';
import { ContextUsage } from '../components/views/ContextUsage.js';
import {
  collectContextData,
  contextCommand,
  formatContextUsageText,
} from './contextCommand.js';

const { mockGetLastPromptTokenCount, mockGetLastCachedContentTokenCount } =
  vi.hoisted(() => ({
    mockGetLastPromptTokenCount: vi.fn().mockReturnValue(0),
    mockGetLastCachedContentTokenCount: vi.fn().mockReturnValue(0),
  }));

vi.mock('@qwen-code/qwen-code-core/telemetry/uiTelemetry.js', async () => ({
  uiTelemetryService: {
    getLastPromptTokenCount: mockGetLastPromptTokenCount,
    getLastCachedContentTokenCount: mockGetLastCachedContentTokenCount,
  },
}));

afterEach(() => {
  cleanup();
});

const OUT = process.env['UI_VERIFY_OUT'] ?? '/tmp/qc-prs/ui-verify-17321';
delete process.env['QWEN_IMAGE_TOKEN_ESTIMATE'];

// Header-only images: enough bytes for the parsers, no pixel data.
function png(width: number, height: number): string {
  const b = Buffer.alloc(33);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  b.writeUInt32BE(13, 8);
  b.write('IHDR', 12);
  b.writeUInt32BE(width, 16);
  b.writeUInt32BE(height, 20);
  return b.toString('base64');
}

function jpeg(width: number, height: number): string {
  const b = Buffer.alloc(64);
  b.set([0xff, 0xd8], 0); // SOI
  b.set([0xff, 0xe0], 2); // APP0, 16 bytes long
  b.writeUInt16BE(16, 4);
  b.set([0xff, 0xc0], 20); // SOF0: length, precision, height, width
  b.writeUInt16BE(17, 22);
  b[24] = 8;
  b.writeUInt16BE(height, 25);
  b.writeUInt16BE(width, 27);
  return b.toString('base64');
}

function webp(width: number, height: number): string {
  const b = Buffer.alloc(64);
  b.write('RIFF', 0, 'ascii');
  b.writeUInt32LE(b.length - 8, 4);
  b.write('WEBP', 8, 'ascii');
  b.write('VP8 ', 12, 'ascii');
  b.writeUInt32LE(b.length - 20, 16);
  b.set([0x9d, 0x01, 0x2a], 23); // frame sync, then 14-bit width and height
  b.writeUInt16LE(width, 26);
  b.writeUInt16LE(height, 28);
  return b.toString('base64');
}

function gif(width: number, height: number): string {
  const b = Buffer.alloc(32);
  b.write('GIF89a', 0, 'ascii');
  b.writeUInt16LE(width, 6);
  b.writeUInt16LE(height, 8);
  return b.toString('base64');
}

// What a user pastes or a tool returns, with the charge each should get under
// the default settings.
const pastedImages: Array<
  [string, { mimeType: string; data: string }, number]
> = [
  ['1920x1080 PNG', { mimeType: 'image/png', data: png(1920, 1080) }, 1013],
  ['3840x2160 PNG', { mimeType: 'image/png', data: png(3840, 2160) }, 4050],
  ['1280x720 JPEG', { mimeType: 'image/jpeg', data: jpeg(1280, 720) }, 450],
  ['640x480 WebP', { mimeType: 'image/webp', data: webp(640, 480) }, 258],
  ['32x32 PNG', { mimeType: 'image/png', data: png(32, 32) }, 258],
  ['800x600 GIF', { mimeType: 'image/gif', data: gif(800, 600) }, 1600],
  [
    'bytes no parser accepts, labelled image/png',
    { mimeType: 'image/png', data: 'A'.repeat(400_000) },
    1600,
  ],
  ['a PDF', { mimeType: 'application/pdf', data: 'A'.repeat(400_000) }, 1600],
];

const skillEntry =
  '<skill>\n<name>\nreport-builder\n</name>\n<description>\nBuild reports (project)\n</description>\n<location>\nproject\n</location>\n</skill>';
const prelude: Content = {
  role: 'user',
  parts: [
    {
      text: wrapSystemReminder(
        `The following skills are available for use with the Skill tool.\n\n<available_skills>\n${skillEntry}\n</available_skills>`,
      ),
    },
    {
      text: wrapSystemReminder(
        'Working directory: /work. Today is 2026-09-18.',
      ),
    },
  ],
};

type InlineData = { mimeType: string; data: string };

function historyWithImages(
  pasted: InlineData[],
  toolScreenshot?: InlineData,
): Content[] {
  const parts: Array<Record<string, unknown>> = [
    { text: 'Please compare these screenshots.' },
  ];
  for (const inlineData of pasted) parts.push({ inlineData });
  return [
    prelude,
    { role: 'user', parts } as unknown as Content,
    {
      role: 'model',
      parts: [{ functionCall: { id: 'call-1', name: 'read_file', args: {} } }],
    } as unknown as Content,
    {
      role: 'user',
      parts: [
        {
          functionResponse: {
            id: 'call-1',
            name: 'read_file',
            response: { output: 'ok' },
            parts: toolScreenshot ? [{ inlineData: toolScreenshot }] : [],
          },
        },
      ],
    } as unknown as Content,
  ];
}

function makeConfig(history: Content[], imageTokenEstimate?: number): Config {
  return {
    getModel: vi.fn().mockReturnValue('fixture-model'),
    getContentGeneratorConfig: vi.fn().mockReturnValue({
      contextWindowSize: 200_000,
    }),
    getToolRegistry: vi.fn().mockReturnValue({
      getAllTools: vi.fn().mockReturnValue([]),
      getFunctionDeclarations: vi.fn().mockReturnValue([]),
      isDeferredAndHidden: vi.fn().mockReturnValue(false),
    }),
    getVisibleTools: vi.fn().mockReturnValue(new Set()),
    getUserMemory: vi.fn().mockReturnValue(''),
    getSystemPrompt: vi.fn().mockReturnValue(undefined),
    getOutputStyle: vi.fn().mockReturnValue(undefined),
    getCodeModeOnly: vi.fn().mockReturnValue(false),
    isTodoWriteEnabled: vi.fn().mockReturnValue(false),
    getAutoMemoryPrompt: vi.fn().mockReturnValue(''),
    getSkillManager: vi.fn().mockReturnValue({
      listSkills: vi.fn().mockResolvedValue([
        {
          name: 'report-builder',
          description: 'Build reports',
          level: 'project',
          filePath: '/skills/report-builder/SKILL.md',
        },
      ]),
    }),
    getDisabledSkillNames: vi.fn().mockReturnValue(new Set()),
    isSkillEnabled: vi.fn().mockReturnValue(true),
    getChatCompression: vi
      .fn()
      .mockReturnValue(
        imageTokenEstimate === undefined ? undefined : { imageTokenEstimate },
      ),
    getAutoCompactThreshold: vi.fn(),
    getExperimentalZedIntegration: vi.fn().mockReturnValue(false),
    isInteractive: vi.fn().mockReturnValue(true),
    getWorkingDir: vi.fn().mockReturnValue(process.cwd()),
    storage: { getProjectRoot: vi.fn().mockReturnValue(process.cwd()) },
    getLlmClient: vi.fn().mockReturnValue({
      isInitialized: vi.fn().mockReturnValue(true),
      getChat: vi.fn().mockReturnValue({
        getLastPromptTokenCount: vi.fn().mockReturnValue(40_000),
        getLastCachedContentTokenCount: vi.fn().mockReturnValue(0),
        isLastPromptTokenCountEstimated: vi.fn().mockReturnValue(false),
        getHistory: vi.fn().mockReturnValue(history),
      }),
    }),
  } as unknown as Config;
}

describe('the /context command with images in the conversation', () => {
  it('saves both forms of its output for a fixture conversation', async () => {
    fs.mkdirSync(OUT, { recursive: true });
    const control = await collectContextData(
      makeConfig(historyWithImages([])),
      false,
    );
    const everyImage = pastedImages.map(([, inlineData]) => inlineData);
    const withImages = await collectContextData(
      makeConfig(historyWithImages(everyImage, everyImage[0])),
      false,
    );
    const override = await collectContextData(
      makeConfig(historyWithImages(everyImage, everyImage[0]), 1500),
      false,
    );
    const expectedImages = 11_842;
    expect(withImages.breakdown.messages - control.breakdown.messages).toBe(
      expectedImages,
    );
    expect(override.breakdown.messages - control.breakdown.messages).toBe(
      9 * 1500,
    );

    // One image at a time, so that each charge is seen on its own.
    const messagesRow = (text: string): string =>
      (text.split('\n').find((line) => line.includes('Messages')) ?? '').trim();
    const perImage: Array<{ name: string; tokens: number; row: string }> = [];
    for (const [name, inlineData, expected] of pastedImages) {
      const item = await collectContextData(
        makeConfig(historyWithImages([inlineData])),
        false,
      );
      const tokens = item.breakdown.messages - control.breakdown.messages;
      expect(tokens).toBe(expected);
      perImage.push({
        name,
        tokens,
        row: messagesRow(formatContextUsageText(item)),
      });
    }
    const toolItem = await collectContextData(
      makeConfig(historyWithImages([], everyImage[0])),
      false,
    );
    const toolTokens = toolItem.breakdown.messages - control.breakdown.messages;
    expect(toolTokens).toBe(1013);
    perImage.push({
      name: 'the same 1920x1080 PNG returned by read_file',
      tokens: toolTokens,
      row: messagesRow(formatContextUsageText(toolItem)),
    });

    const textControl = formatContextUsageText(control);
    const textDefault = formatContextUsageText(withImages);
    const textOverride = formatContextUsageText(override);
    fs.writeFileSync(`${OUT}/control.txt`, textControl);
    fs.writeFileSync(`${OUT}/default.txt`, textDefault);
    fs.writeFileSync(`${OUT}/override.txt`, textOverride);
    const width = Math.max(...perImage.map((entry) => entry.name.length));
    fs.writeFileSync(
      `${OUT}/per-image.txt`,
      `Messages without any image: ${messagesRow(textControl)}\n` +
        'One image in the same conversation:\n' +
        perImage
          .map(
            (entry) =>
              `  ${entry.name.padEnd(width)}  ${String(entry.tokens).padStart(5)} tokens   row: ${entry.row}`,
          )
          .join('\n'),
    );
    fs.writeFileSync(
      `${OUT}/per-image.json`,
      JSON.stringify(perImage, null, 2),
    );

    // The command itself, in the mode that prints text (non-interactive, ACP).
    const action = await contextCommand.action!(
      {
        services: {
          config: makeConfig(historyWithImages(everyImage, everyImage[0])),
        },
        executionMode: 'non_interactive',
        ui: {},
      } as never,
      '',
    );
    expect(action).toEqual({
      type: 'message',
      messageType: 'info',
      content: textDefault,
    });
    fs.writeFileSync(
      `${OUT}/command-non-interactive.txt`,
      String(action.content),
    );

    // The interactive dashboard: the component the terminal UI mounts for the
    // item the command adds, fed with what the command collected.
    const { lastFrame } = render(
      <ContextUsage
        modelName={withImages.modelName}
        totalTokens={withImages.totalTokens}
        contextWindowSize={withImages.contextWindowSize}
        breakdown={withImages.breakdown}
        builtinTools={withImages.builtinTools}
        mcpTools={withImages.mcpTools}
        instructionFiles={withImages.instructionFiles}
        memoryFiles={withImages.memoryFiles}
        skills={withImages.skills}
        isEstimated={withImages.isEstimated}
        showDetails={withImages.showDetails}
      />,
    );
    fs.writeFileSync(`${OUT}/interactive.txt`, lastFrame());

    fs.writeFileSync(
      `${OUT}/numbers.json`,
      JSON.stringify(
        {
          control: { messages: control.breakdown.messages },
          withImages: { messages: withImages.breakdown.messages },
          override: { messages: override.breakdown.messages },
          expectedImages,
          perImage,
        },
        null,
        2,
      ),
    );
  });
});
