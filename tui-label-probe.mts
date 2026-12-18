// Prints the name the terminal UI gives a get_context_remaining call in each
// locale it ships (#17320): the registry name from TOOL_DISPLAY_BY_NAME, then
// what the UI shows after localization.
import { TOOL_DISPLAY_BY_NAME } from './src/ui/utils/tool-display-map.js';
import {
  getCurrentLanguage,
  initializeI18n,
  localizeToolDisplayName,
} from './src/i18n/index.js';

for (const lang of ['en', 'zh', 'zh-TW', 'ru', 'ar']) {
  await initializeI18n(lang);
  const wireName = 'get_context_remaining';
  const registered = TOOL_DISPLAY_BY_NAME[wireName] ?? wireName;
  console.log(
    JSON.stringify({
      lang: getCurrentLanguage(),
      wireName,
      registered,
      registryDisplayName: localizeToolDisplayName(registered),
    }),
  );
}
