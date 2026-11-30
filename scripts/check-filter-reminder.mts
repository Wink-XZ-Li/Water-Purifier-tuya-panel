/**
 * Runtime checks for the filter-life reminder window.
 * Run: node --experimental-strip-types scripts/check-filter-reminder.mts
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
const stubUrl = new URL('./stubs/ray-js-ray.mjs', import.meta.url).href;

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '@ray-js/ray') {
      return { url: stubUrl, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});

const {
  FILTER_REMINDER_ADVANCE_DAYS,
  FILTER_REMINDER_COOLDOWN_MS,
  FILTER_REMINDER_URGENT_PERCENT,
  getFilterReminderStartPercent,
  getFilterReminderStorageKey,
  hasFilterBeenReset,
  isFilterInReminderWindow,
  clearFilterReminderSession,
  filterReminderCopyKind,
  hasFilterReminderBeenShownThisSession,
  markFilterReminderShownThisSession,
  resolveFilterReminderMode,
  shouldClearFilterReminderCooldown,
  shouldOpenFilterReminder,
  shouldOpenFilterReminderThisSession,
} = await import('../src/utils/filterReminder.ts');
const strings = (await import('../src/i18n/strings.ts')).default;

const EXPECTED_START_PERCENT = {
  360: 5,
  720: 3,
  730: 3,
  1080: 2,
};

assert.equal(FILTER_REMINDER_ADVANCE_DAYS, 15);
assert.equal(FILTER_REMINDER_URGENT_PERCENT, 1);
assert.equal(FILTER_REMINDER_COOLDOWN_MS, 24 * 60 * 60 * 1000);
assert.notEqual(FILTER_REMINDER_COOLDOWN_MS, 7 * 24 * 60 * 60 * 1000);

for (const [daysText, percent] of Object.entries(EXPECTED_START_PERCENT)) {
  const maxDays = Number(daysText);
  assert.equal(getFilterReminderStartPercent(maxDays), percent, `start percent for ${maxDays}`);
  assert.equal(
    getFilterReminderStartPercent(maxDays),
    Math.ceil((FILTER_REMINDER_ADVANCE_DAYS / maxDays) * 100)
  );
  const daysAtThreshold = (percent / 100) * maxDays;
  const daysOnePointLower = ((percent - 1) / 100) * maxDays;
  assert.ok(daysAtThreshold >= FILTER_REMINDER_ADVANCE_DAYS, `${maxDays} @ ${percent}%`);
  assert.ok(daysOnePointLower < FILTER_REMINDER_ADVANCE_DAYS, `${maxDays} @ ${percent - 1}%`);
}

assert.equal(getFilterReminderStartPercent(0), null);
assert.equal(getFilterReminderStartPercent(undefined), null);
assert.equal(getFilterReminderStartPercent(Number.NaN), null);

// 730 天的 3% 约 22 天，含在窗口内；4% 已超出该滤芯的起始阈值。
assert.equal(isFilterInReminderWindow(3, 730), true);
assert.equal(isFilterInReminderWindow(4, 730), false);
assert.equal(resolveFilterReminderMode(3, 100, 730, 360), 'daily');
assert.equal(resolveFilterReminderMode(4, 100, 730, 360), 'none');
assert.equal(resolveFilterReminderMode(1, 100, 730, 360), 'every-open');
assert.equal(resolveFilterReminderMode(0, 100, 730, 360), 'every-open');

assert.equal(isFilterInReminderWindow(5, 360), true);
assert.equal(isFilterInReminderWindow(6, 360), false);
assert.equal(isFilterInReminderWindow(3, 720), true);
assert.equal(isFilterInReminderWindow(4, 720), false);
assert.equal(isFilterInReminderWindow(2, 1080), true);
assert.equal(isFilterInReminderWindow(3, 1080), false);

// 同一台机器上 RO / PCF 的 maxDays 可以不同，任一支进入窗口就提醒。
assert.equal(resolveFilterReminderMode(3, 80, 1080, 360), 'none');
assert.equal(resolveFilterReminderMode(80, 5, 1080, 360), 'daily');
assert.equal(resolveFilterReminderMode(2, 80, 1080, 360), 'daily');
assert.equal(resolveFilterReminderMode(2, 5, 1080, 360), 'daily');
assert.equal(resolveFilterReminderMode(1, 80, 1080, 360), 'every-open');
assert.equal(resolveFilterReminderMode(50, 1, 1080, 360), 'every-open');
assert.equal(resolveFilterReminderMode(undefined, undefined, 1080, 360), 'none');
assert.equal(resolveFilterReminderMode(undefined, 4, 1080, 360), 'daily');
assert.equal(resolveFilterReminderMode(2, undefined, 1080, 360), 'daily');

const now = 1_700_000_000_000;
const day = FILTER_REMINDER_COOLDOWN_MS;
assert.equal(shouldOpenFilterReminder('none', null, now), false);
assert.equal(shouldOpenFilterReminder('daily', null, now), true);
assert.equal(shouldOpenFilterReminder('daily', Number.NaN, now), true);
assert.equal(shouldOpenFilterReminder('daily', now - day, now), false);
assert.equal(shouldOpenFilterReminder('daily', now - day + 1, now), false);
assert.equal(shouldOpenFilterReminder('daily', now - day - 1, now), true);
assert.equal(shouldOpenFilterReminder('daily', now - 23 * 60 * 60 * 1000, now), false);
assert.equal(shouldOpenFilterReminder('daily', now - 2 * day, now), true);
// 6 天前弹过：旧的 7 天冷却会拦住，现在必须再弹。
assert.equal(shouldOpenFilterReminder('daily', now - 6 * day, now), true);
// ≤1% uses the same 24h comparison as the 15-day window. Exactly 1 day still stays closed.
assert.equal(shouldOpenFilterReminder('every-open', null, now), true);
assert.equal(shouldOpenFilterReminder('every-open', Number.NaN, now), true);
assert.equal(shouldOpenFilterReminder('every-open', now - 1000, now), false);
assert.equal(shouldOpenFilterReminder('every-open', now, now), false);
assert.equal(shouldOpenFilterReminder('every-open', now - day, now), false);
assert.equal(shouldOpenFilterReminder('every-open', now - day + 1, now), false);
assert.equal(shouldOpenFilterReminder('every-open', now - 23 * 60 * 60 * 1000, now), false);
assert.equal(shouldOpenFilterReminder('every-open', now - day - 1, now), true);
assert.equal(shouldOpenFilterReminder('every-open', now - 2 * day, now), true);

// One panel session, whether urgent or in the 15-day window: the first open may show.
// Home hide/show, returning from the filter page, and later DP updates must not show again.
// A cooldown miss does not consume the session, so the next day can show once.
function openIfThisSessionAllows(mode, lastShownAtMs) {
  if (!shouldOpenFilterReminderThisSession(mode, lastShownAtMs, now)) {
    return false;
  }
  markFilterReminderShownThisSession();
  return true;
}

clearFilterReminderSession();
assert.equal(hasFilterReminderBeenShownThisSession(), false);
assert.equal(openIfThisSessionAllows('every-open', null), true, 'urgent first show');
assert.equal(hasFilterReminderBeenShownThisSession(), true);
assert.equal(openIfThisSessionAllows('every-open', null), false, 'dp update');
assert.equal(openIfThisSessionAllows('every-open', now - 2 * day), false, 'home hide/show');
assert.equal(openIfThisSessionAllows('daily', null), false, 'return from filter page');
assert.equal(hasFilterReminderBeenShownThisSession(), true);

clearFilterReminderSession();
assert.equal(openIfThisSessionAllows('daily', null), true, '15-day window first show');
assert.equal(openIfThisSessionAllows('daily', null), false, 'second home show');
assert.equal(openIfThisSessionAllows('every-open', now - 2 * day), false, 'later urgent dp');

clearFilterReminderSession();
assert.equal(openIfThisSessionAllows('every-open', now - 1000), false, 'urgent still inside 24h');
assert.equal(hasFilterReminderBeenShownThisSession(), false, 'cooldown miss does not consume the session');
assert.equal(openIfThisSessionAllows('daily', now - day), false, 'exactly 1 day stays closed');
assert.equal(hasFilterReminderBeenShownThisSession(), false);
assert.equal(openIfThisSessionAllows('every-open', now - day - 1), true, 'next day urgent can show once');
assert.equal(openIfThisSessionAllows('every-open', null), false, 'same new session does not show twice');

markFilterReminderShownThisSession();
clearFilterReminderSession();
assert.equal(hasFilterReminderBeenShownThisSession(), false);
assert.equal(openIfThisSessionAllows('daily', null), true, 'reset can allow a later window');

assert.equal(shouldClearFilterReminderCooldown(100, 100, 360, 1080), true);
assert.equal(shouldClearFilterReminderCooldown(5, 100, 360, 1080), false);
assert.equal(shouldClearFilterReminderCooldown(6, 100, 360, 1080), true);
assert.equal(shouldClearFilterReminderCooldown(3, 100, 1080, 360), true);
assert.equal(shouldClearFilterReminderCooldown(2, 100, 1080, 360), false);
assert.equal(shouldClearFilterReminderCooldown(1, 100, 1080, 360), false);
assert.equal(shouldClearFilterReminderCooldown(0, 80, 730, 360), false);
assert.equal(shouldClearFilterReminderCooldown(undefined, undefined, 360, 1080), false);
assert.equal(shouldClearFilterReminderCooldown(50, undefined, 360, 1080), true);
assert.equal(shouldClearFilterReminderCooldown(4, undefined, 360, 1080), false);

assert.equal(hasFilterBeenReset({ ro: 4, pcf: 4 }, 80, 4), true);
assert.equal(hasFilterBeenReset({ ro: 80, pcf: 80 }, 4, 4), false);
assert.equal(hasFilterBeenReset({}, 80, 80), false);
assert.equal(getFilterReminderStorageKey('dev-1'), 'popFilterDate_dev-1');

const filterConfig = JSON.parse(
  fs.readFileSync(new URL('../src/configuration/filterConfig.json', import.meta.url), 'utf8')
);
const seenMaxDays = new Set();
for (const [key, value] of Object.entries(filterConfig)) {
  if (!value || typeof value !== 'object' || !Object.prototype.hasOwnProperty.call(value, 'maxDays')) {
    continue;
  }
  const maxDays = value.maxDays;
  seenMaxDays.add(maxDays);
  assert.equal(
    getFilterReminderStartPercent(maxDays),
    EXPECTED_START_PERCENT[maxDays],
    `${key} maxDays ${maxDays}`
  );
}
assert.deepEqual([...seenMaxDays].sort((a, b) => a - b), [360, 720, 730, 1080]);

// remindPercentage 不是新规则。ERP007A0N 的 98 若当成「剩余 ≤2%」会和 720 天的 3% 冲突。
assert.equal(filterConfig.ERP007A0N.remindPercentage, 98);
assert.equal(filterConfig.ERP007A0N.maxDays, 720);
assert.equal(getFilterReminderStartPercent(720), 3);
assert.notEqual(100 - filterConfig.ERP007A0N.remindPercentage, 3);
assert.equal(filterConfig.ERP010A0N.maxDays, 730);
assert.equal(getFilterReminderStartPercent(filterConfig.ERP010A0N.maxDays), 3);

const productConfig = JSON.parse(
  fs.readFileSync(new URL('../src/configuration/productConfig.json', import.meta.url), 'utf8')
);
// 与首页相同：滤芯 ID 缺失或没有 maxDays 时回退到 defaultRO / defaultPCF。
function resolveFilterMaxDays(filterId, fallbackKey) {
  const named = typeof filterId === 'string' ? filterConfig[filterId] : undefined;
  const filter = named && typeof named.maxDays === 'number' ? named : filterConfig[fallbackKey];
  assert.equal(typeof filter.maxDays, 'number', `${fallbackKey} fallback`);
  return filter.maxDays;
}

for (const [pid, product] of Object.entries(productConfig)) {
  const models = product.productConfig || {};
  for (const [model, cfg] of Object.entries(models)) {
    const roMaxDays = resolveFilterMaxDays(cfg.roFilter, 'defaultRO');
    const pcfMaxDays = resolveFilterMaxDays(cfg.pcfFilter, 'defaultPCF');
    assert.equal(
      getFilterReminderStartPercent(roMaxDays),
      EXPECTED_START_PERCENT[roMaxDays],
      `${pid} ${model} RO`
    );
    assert.equal(
      getFilterReminderStartPercent(pcfMaxDays),
      EXPECTED_START_PERCENT[pcfMaxDays],
      `${pid} ${model} PCF`
    );
  }
}

const helper = fs.readFileSync(new URL('../src/utils/filterReminder.ts', import.meta.url), 'utf8');
assert.equal(helper.includes('remindPercentage'), false);
assert.equal(helper.includes('<= 10'), false);
assert.equal(helper.includes('< 3'), false);
assert.equal(helper.includes('* 7'), false);
assert.ok(helper.includes('Math.ceil((FILTER_REMINDER_ADVANCE_DAYS / maxDays) * 100)'));
assert.equal(/if \(mode === 'every-open'\) \{\s*return true;/.test(helper), false);
assert.ok(helper.includes('filterReminderShownThisSession'));

const home = fs.readFileSync(new URL('../src/pages/home/index.tsx', import.meta.url), 'utf8');
assert.equal(home.includes('<= 10'), false);
assert.equal(home.includes('<=10'), false);
assert.equal(home.includes('< 3'), false);
assert.ok(home.includes('resolveFilterReminderMode('));
assert.ok(home.includes('isFilterInReminderWindow('));
assert.ok(home.includes('shouldOpenFilterReminderThisSession(reminderMode,'));
assert.equal(home.includes('shouldOpenFilterReminder('), false);
assert.ok(home.includes('markFilterReminderShownThisSession()'));
assert.ok(home.includes('hasFilterReminderBeenShownThisSession()'));
assert.equal(home.includes("if (reminderMode === 'every-open')"), false);
assert.equal(home.includes('每次打开首页都弹'), false);
assert.ok(home.includes('ro_config.maxDays'));
assert.ok(home.includes('pcf_config.maxDays'));

const onHideStart = home.indexOf("usePageEvent('onHide'");
const onHideEnd = home.indexOf('useEffect', onHideStart);
assert.ok(onHideStart > 0 && onHideEnd > onHideStart);
const onHideBlock = home.slice(onHideStart, onHideEnd);
assert.equal(onHideBlock.includes('clearFilterReminderSession'), false);
assert.equal(onHideBlock.includes('markFilterReminderShownThisSession'), false);
assert.equal(onHideBlock.includes('filterReminderShownThisSession'), false);
assert.ok(onHideBlock.includes('tryOpenFilterReminder') === false);
assert.ok(home.includes("usePageEvent('onShow'") && home.includes('tryOpenFilterReminder();'));
assert.ok(home.includes('roFiltertime, pcfFiltertime, filterDeviceId, tryOpenFilterReminder'));

const markAt = home.indexOf('markFilterReminderShownThisSession()');
const filterPopupAt = home.indexOf('popup.open({');
assert.ok(markAt > 0 && filterPopupAt > markAt);
const resetAt = home.indexOf('hasFilterBeenReset(');
const sessionClearAt = home.indexOf('clearFilterReminderSession(');
assert.ok(resetAt > 0 && sessionClearAt > resetAt && sessionClearAt - resetAt < 900);
assert.ok(home.includes('clearFilterReminderCooldown(filterDeviceId)'));

const filterPage = fs.readFileSync(new URL('../src/pages/home/filter/index.tsx', import.meta.url), 'utf8');
assert.ok(filterPage.includes('ro_config.maxDays'));
assert.ok(filterPage.includes('pcf_config.maxDays'));
assert.ok(filterPage.includes('shouldClearFilterReminderCooldown'));
assert.ok(filterPage.includes('clearFilterReminderCooldown'));
assert.ok(filterPage.includes('clearFilterReminderSession('));

const stringsFile = fs.readFileSync(new URL('../src/i18n/strings.ts', import.meta.url), 'utf8');
assert.equal(stringsFile.includes('≤10%'), false);
assert.equal(stringsFile.includes('<=10%'), false);

const FILTER_POPUP_COPY = {
  en: {
    filterReminderTitle: 'Filter Life Reminder',
    filterReminderBody:
      'Your filter is nearing the end of its service life. Consider ordering replacements soon.',
    filterDueTitle: 'Filter Replacement Due',
    filterDueBody:
      'Your filter has reached the end of its service life. Replace the filter and reset the unit. The app will update its status automatically.',
  },
  ru: {
    filterReminderTitle: 'Напоминание о сроке службы фильтра',
    filterReminderBody:
      'Срок службы вашего фильтра подходит к концу. Рекомендуем заранее заказать сменный фильтр.',
    filterDueTitle: 'Требуется замена фильтра',
    filterDueBody:
      'Срок службы вашего фильтра истёк. Замените фильтр и сбросьте индикатор ресурса на устройстве. Приложение автоматически обновит его статус.',
  },
  zh: {
    filterReminderTitle: '滤芯即将到期',
    filterReminderBody: '您的滤芯即将到达使用寿命，建议尽快订购更换滤芯。',
    filterDueTitle: '滤芯已到期',
    filterDueBody:
      '您的滤芯已到达使用寿命。请更换滤芯，并在设备上复位寿命指示，应用会自动更新状态。',
  },
};

for (const locale of ['en', 'ru', 'zh']) {
  for (const [key, value] of Object.entries(FILTER_POPUP_COPY[locale])) {
    assert.equal(strings[locale][key], value, `${locale}.${key}`);
    assert.equal(/\bRO\b|\bPCF\b/.test(value), false, `${locale}.${key} names a cartridge`);
  }
  assert.equal(strings[locale].filterLifeEnded.length > 0, true, `${locale} filter status line`);
  for (const removed of [
    'filterAlertHeader',
    'filterExpiredSingle',
    'filterExpiredPlural',
    'filterRemainingHint',
    'replaceNowForOptimalPerformance',
    'andWord',
  ]) {
    assert.equal(Object.prototype.hasOwnProperty.call(strings[locale], removed), false, removed);
  }
}

assert.equal(filterReminderCopyKind('every-open'), 'due');
assert.equal(filterReminderCopyKind('daily'), 'reminder');
assert.equal(filterReminderCopyKind('none'), null);
// One cartridge at ≤1% and the other only in the 15-day window: Due copy only.
assert.equal(resolveFilterReminderMode(0, 5, 1080, 360), 'every-open');
assert.equal(filterReminderCopyKind(resolveFilterReminderMode(0, 5, 1080, 360)), 'due');
assert.equal(filterReminderCopyKind(resolveFilterReminderMode(1, 4, 730, 360)), 'due');
assert.equal(filterReminderCopyKind(resolveFilterReminderMode(3, 100, 730, 360)), 'reminder');
assert.equal(filterReminderCopyKind(resolveFilterReminderMode(2, 5, 1080, 360)), 'reminder');
assert.equal(filterReminderCopyKind(resolveFilterReminderMode(80, 80, 360, 1080)), null);

assert.equal(home.includes('🔔'), false);
assert.equal(home.includes('filterAlertHeader'), false);
assert.equal(home.includes('getFilterReminderMessage'), false);
assert.equal(home.includes('filterExpired'), false);
assert.equal(home.includes('filterRemainingHint'), false);
assert.equal(home.includes('replaceNowForOptimalPerformance'), false);
assert.ok(home.includes('filterReminderCopyKind(reminderMode)'));
assert.ok(home.includes("copyKind === 'due' ? 'filterDueTitle' : 'filterReminderTitle'"));
assert.ok(home.includes("copyKind === 'due' ? 'filterDueBody' : 'filterReminderBody'"));
assert.ok(home.includes("Strings.getLang('buyNow')"));
assert.ok(home.includes("Strings.getLang('confirm')"));

const lines = ['maxDays → start percent (remaining days at that percent):'];
for (const [daysText, percent] of Object.entries(EXPECTED_START_PERCENT)) {
  const maxDays = Number(daysText);
  lines.push(`  ${maxDays} → ${percent}% (${((percent / 100) * maxDays).toFixed(1)} days)`);
}
console.log(lines.join('\n'));
console.log('filter reminder checks passed');
