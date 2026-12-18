// Prints what the serve side puts on a chat-stream badge for the
// get_context_remaining tool in each locale it ships (#17320).
import { getCurrentLanguage, initializeI18n, localizeToolDisplayName, t } from '@qwen-code/serve/support/i18n/index.js';

for (const lang of ['en', 'zh', 'zh-TW', 'ru', 'ar']) {
  await initializeI18n(lang);
  const wire = 'get_context_remaining';
  console.log(
    JSON.stringify({
      lang: getCurrentLanguage(),
      badge: localizeToolDisplayName('GetContextRemaining'),
      toolNameKey: t(`toolName.${wire}`),
    }),
  );
}
