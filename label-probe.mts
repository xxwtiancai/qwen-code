// Runs the real localization of a tool display name on head 9dbb001938 of
// PR #17320, for every locale the serve package ships.
const root =
  '/Users/xiongweixiao/main/OpenSource/qwen-code/.worktrees/followup-b/packages';
const i18n = await import(`${root}/serve/src/support/i18n/index.js`);
const { TOOL_DISPLAY_BY_NAME } = await import(
  `${root}/cli/src/ui/utils/tool-display-map.js`
);
const wireName = 'get_context_remaining';
const registryDisplayName = TOOL_DISPLAY_BY_NAME[wireName];
const locales = ['en', 'zh', 'zh-TW', 'ja', 'ko', 'ru', 'ar', 'ca', 'es', 'de', 'fr', 'pt'];
for (const lang of locales) {
  await i18n.setLanguageAsync(lang);
  console.log(
    JSON.stringify({ lang, wireName, registryDisplayName, badge: i18n.localizeToolDisplayName(registryDisplayName) }),
  );
}
