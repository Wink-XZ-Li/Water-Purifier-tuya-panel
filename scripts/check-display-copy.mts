/**
 * Display copy for PureEssence RO naming and the shared E15 timeout popup.
 * Run: node --experimental-strip-types scripts/check-display-copy.mts
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import strings from '../src/i18n/strings.ts';

const filterConfig = JSON.parse(
  fs.readFileSync(new URL('../src/configuration/filterConfig.json', import.meta.url), 'utf8')
);
const productConfig = JSON.parse(
  fs.readFileSync(new URL('../src/configuration/productConfig.json', import.meta.url), 'utf8')
);

const PURE_ESSENCE_PID = 'z0xsaptrkwdyjy9i';

/** Same lookup as the home page and the filter page. */
function filterName(pid: string, model: string, kind: 'ro' | 'pcf') {
  const configuration = productConfig[pid];
  const product =
    configuration.productConfig[model] !== undefined
      ? configuration.productConfig[model]
      : configuration.productConfig.default;
  const filterId = kind === 'ro' ? product.roFilter : product.pcfFilter;
  const fallback = kind === 'ro' ? 'defaultRO' : 'defaultPCF';
  const config = filterConfig[filterId] !== undefined ? filterConfig[filterId] : filterConfig[fallback];
  return config.name;
}

const essence = productConfig[PURE_ESSENCE_PID].productConfig;
assert.equal(essence.EWP600A0W.roFilter, 'ERP007A0N');
assert.notEqual(essence.EWP600A0W.roFilter, 'ERP002A0N');
assert.equal(filterConfig.ERP002A0N.name, 'RO');
assert.equal(filterName(PURE_ESSENCE_PID, 'EWP600A0W', 'ro'), 'RO');
assert.equal(filterName(PURE_ESSENCE_PID, 'EWP800A0W', 'ro'), 'RO');
assert.equal(filterName(PURE_ESSENCE_PID, 'EWP1000A0W', 'ro'), 'RO');
assert.equal(filterName(PURE_ESSENCE_PID, 'EWP600A0W', 'pcf'), 'PCF');

const hot = productConfig.yhk26gfskjuyafgh.productConfig;
assert.equal(hot.EWD600A0W.pcfFilter, null);
assert.equal(hot.EWD800A0W.pcfFilter, null);
assert.equal(filterName('yhk26gfskjuyafgh', 'EWD600A0W', 'ro'), 'All-in-One');
assert.equal(filterName('yhk26gfskjuyafgh', 'EWD800A0W', 'ro'), 'All-in-One');

assert.equal(
  strings.en.errorE15Desc,
  'System overrun protection activated after 2 hours of continuous operation.'
);
assert.equal(
  strings.en.errorE15Desc1h,
  'System overrun protection activated after 1 hour of continuous operation.'
);
assert.equal(
  strings.zh.errorE15Desc,
  '系统连续运行 2 小时触发超时保护。'
);
assert.equal(
  strings.zh.errorE15Desc1h,
  '系统连续运行 1 小时触发超时保护。'
);
assert.equal(
  strings.ru.errorE15Desc,
  'Сработала защита от переполнения системы после 2 часов непрерывной работы.'
);
assert.equal(
  strings.ru.errorE15Desc1h,
  'Сработала защита от переполнения системы после 1 часа непрерывной работы.'
);

const home = fs.readFileSync(new URL('../src/pages/home/index.tsx', import.meta.url), 'utf8');
const groupStart = home.indexOf("if (pid === 'dknfai4pqtl1k2hf'");
const groupEnd = home.indexOf("else if (pid === 'ptrtzvzn3e7u8ijm')");
assert.ok(groupStart > 0 && groupEnd > groupStart);
const e15Group = home.slice(groupStart, groupEnd);
const oneHourAt = e15Group.indexOf("Strings.getLang('errorE15Desc1h')");
const twoHourAt = e15Group.indexOf("Strings.getLang('errorE15Desc')");
const essenceBranchAt = e15Group.lastIndexOf("pid === 'z0xsaptrkwdyjy9i'");
assert.ok(essenceBranchAt > 0 && essenceBranchAt < oneHourAt);
assert.ok(oneHourAt > 0 && oneHourAt < twoHourAt);

const twoHourPids = [
  'dknfai4pqtl1k2hf',
  'bijpoxamfcgyokmh',
  'kaaz0cxdgvroa6qp',
  'oekfxto4k2yaglsd',
  'wcssrdbcufckhbzk',
  'lja0jbxm9hdhargs',
  'rdrqs27qctf11vmn',
];
for (const pid of twoHourPids) {
  assert.ok(e15Group.includes(pid), pid);
  assert.ok(e15Group.indexOf(pid) < essenceBranchAt, pid);
}
assert.equal(home.slice(groupEnd).includes('errorE15Desc'), false);
assert.equal(home.includes('supportScheduledFlushing7_5'), true);

console.log('display copy checks passed');
