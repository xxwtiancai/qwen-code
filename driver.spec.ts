// Temporary, not for commit: renders a get_context_remaining tool call in the
// real Web Shell under each client language and saves screenshots (#17320).
import { expect } from '@playwright/test';
import { test } from './utils/test';
import {
  assistantTextEvent,
  createWebShellDaemonScenario,
  installMockDaemon,
  toolCallEvent,
  turnCompleteEvent,
  userTextEvent,
} from './utils/mockDaemon';

const out = process.env['UI_VERIFY_OUT'] ?? '/tmp/qc-prs/ui-verify-17320';
const output = [
  'Context window: 1000000 tokens',
  'Used: 183420 tokens',
  'Remaining window headroom: 636580 tokens (against the window; 636580 until the auto-compaction level)',
  'Auto-compaction level: 820000 tokens',
].join('\n');
// The Web Shell carries tool labels in its two Chinese catalogs only; in ar,
// ja and ru the label is the English one, which is the documented fallback.
const cases = [
  ['en', 'GetContextRemaining'],
  ['zh-CN', '查询剩余上下文'],
  ['zh-TW', '查詢剩餘上下文'],
  ['ru', 'GetContextRemaining'],
  ['ja', 'GetContextRemaining'],
  ['ar', 'GetContextRemaining'],
] as const;

for (const [language, label] of cases) {
  test(`get_context_remaining is labelled in ${language}`, async ({
    page,
    baseURL,
  }, testInfo) => {
    const scenario = createWebShellDaemonScenario({
      events: [
        userTextEvent('How much context do you have left?', { id: 1 }),
        toolCallEvent('ctx-remaining-1', 'get_context_remaining', {}, {
          id: 2,
          rawOutput: { output },
        }),
        assistantTextEvent('About 64% of the window is still free.', {
          id: 3,
        }),
        turnCompleteEvent('done', { id: 4 }),
      ],
    });
    await page.setViewportSize({ width: 1400, height: 900 });
    await installMockDaemon(page, scenario, {
      baseURL: String(testInfo.project.use.baseURL ?? baseURL),
    });
    await page.goto(`/session/${scenario.sessionId}?lang=${language}`);
    await expect(
      page.getByText('How much context do you have left?', { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText('About 64% of the window is still free.', {
        exact: true,
      }),
    ).toBeVisible();
    // A finished tool call starts folded into its step row; open it.
    const steps = page.getByRole('button', {
      name: /展开步骤|展開|xpand|Развернуть шаги|توسيع الخطوات/,
    });
    await expect(steps).toHaveCount(1);
    await steps.click();
    const header = page.getByText(label, { exact: true }).first();
    await expect(header).toBeVisible();
    await page.screenshot({ path: `${out}/${language}.page.png` });
    await header
      .locator('xpath=ancestor::*[3]')
      .screenshot({ path: `${out}/${language}.tool.png` });
    // The raw wire name stays out of the header: only the label is shown.
    await expect(
      page.getByText('get_context_remaining', { exact: true }),
    ).toHaveCount(0);
    await testInfo.attach(`label-${language}`, {
      body: label,
      contentType: 'text/plain',
    });
  });
}
