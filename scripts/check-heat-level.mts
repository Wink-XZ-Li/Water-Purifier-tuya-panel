/**
 * Runtime checks for PureOne Hot 6/7-level switching.
 * Run: node --experimental-strip-types scripts/check-heat-level.mts
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  activeHeatLevelKey,
  heatLevelDp,
  heatLevelOptions,
  isSevenLevelTempDp,
  resolveHeatLevelMode,
  selectedHeatLevelIndex,
} from '../src/utils/heatLevel.ts';
import strings from '../src/i18n/strings.ts';

const TEMPS_6 = ['113℉', '131℉', '149℉', '167℉', '185℉', '203℉'];
const TEMPS_4 = ['113℉', '167℉', '185℉', '203℉'];

const sixLevelValues = [undefined, null, '', 'default', '105', 0, '0', 1, '1', false, 'level'];
for (const value of sixLevelValues) {
  assert.equal(isSevenLevelTempDp(value), false, `expected 6-level for ${String(value)}`);
  assert.equal(
    resolveHeatLevelMode({ heatingTemp6: true, tempLevelDp: value }),
    6,
    `heatingTemp6 stays on 6 levels for ${String(value)}`
  );
}

for (const value of ['110', 110, '2', 2]) {
  assert.equal(isSevenLevelTempDp(value), true, `expected 7-level for ${String(value)}`);
  assert.equal(resolveHeatLevelMode({ heatingTemp6: true, tempLevelDp: value }), 7);
}

assert.equal(resolveHeatLevelMode({ heatingTemp4: true, tempLevelDp: '110' }), 4);
assert.equal(resolveHeatLevelMode({ heatingTemp4: true, heatingTemp6: true, tempLevelDp: '2' }), 4);
assert.equal(resolveHeatLevelMode({ heatingTemp4: false, heatingTemp6: false, tempLevelDp: '110' }), null);
assert.equal(resolveHeatLevelMode({}), null);

assert.deepEqual(heatLevelDp(4), { code: 'level', id: 105 });
assert.deepEqual(heatLevelDp(6), { code: 'level', id: 105 });
assert.deepEqual(heatLevelDp(7), { code: 'level2', id: 110 });

assert.deepEqual(
  heatLevelOptions(4).map(item => item.text),
  TEMPS_4
);
assert.deepEqual(
  heatLevelOptions(6).map(item => [item.value, item.text]),
  TEMPS_6.map((text, index) => [String(index + 1), text])
);

const seven = heatLevelOptions(7);
assert.deepEqual(
  seven.map(item => item.value),
  ['1', '2', '3', '4', '5', '6', '7']
);
assert.equal(seven[0].text, '77℉');
assert.deepEqual(
  seven.slice(1).map(item => item.text),
  TEMPS_6
);
assert.equal(selectedHeatLevelIndex(7, '6', '1'), 0);
assert.equal(selectedHeatLevelIndex(7, '1', '7'), 6);
assert.equal(heatLevelOptions(7)[selectedHeatLevelIndex(7, '6', '7')].text, '203℉');
// A stale level2 value must not select a 7th gear after DP151 returns to 6-level mode.
assert.equal(selectedHeatLevelIndex(6, '6', '7'), 5);
assert.equal(heatLevelOptions(6)[selectedHeatLevelIndex(6, '6', '7')].text, '203℉');
assert.equal(selectedHeatLevelIndex(6, '1', '7'), 0);
assert.equal(selectedHeatLevelIndex(4, '3', '7'), 2);
assert.equal(selectedHeatLevelIndex(6, undefined, '7'), -1);

assert.equal(activeHeatLevelKey(6, '3', '1'), '3');
assert.equal(activeHeatLevelKey(4, '2', '1'), '2');
assert.equal(activeHeatLevelKey(7, '6', '1'), '1');
assert.equal(activeHeatLevelKey(7, '6', 4), '4');
assert.equal(activeHeatLevelKey(7, '6', undefined), undefined);

for (const locale of [strings.en, strings.zh, strings.ru]) {
  assert.equal(Object.prototype.hasOwnProperty.call(locale, 'roomTemp'), false);
}

const productConfig = JSON.parse(
  fs.readFileSync(new URL('../src/configuration/productConfig.json', import.meta.url), 'utf8')
);
const pureOne = productConfig.yhk26gfskjuyafgh.mainUiConfig;
assert.equal(pureOne.heatingTemp6, true);
assert.equal(pureOne.heatingTemp4, false);
assert.equal(Object.prototype.hasOwnProperty.call(pureOne, 'heatingTemp7'), false);

for (const pid of ['ptrtzvzn3e7u8ijm', 'snqq6cftzk9shssv']) {
  const ui = productConfig[pid].mainUiConfig;
  assert.equal(ui.heatingTemp4, true, pid);
  assert.equal(ui.heatingTemp6, false, pid);
  assert.equal(Object.prototype.hasOwnProperty.call(ui, 'heatingTemp7'), false, pid);
}

const home = fs.readFileSync(new URL('../src/pages/home/index.tsx', import.meta.url), 'utf8');
const marker = 'actions[heatDp.code].set(activekey)';
const markerAt = home.indexOf(marker);
assert.ok(markerAt > 0);
const handler = home.slice(markerAt - 180, markerAt + marker.length);
assert.equal(handler.includes("actions['heat']"), false);
assert.equal(handler.includes('actions["heat"]'), false);
assert.equal(handler.includes('actions.heat'), false);
assert.ok(home.includes('dpId: heatDp.id'));
assert.ok(home.includes('disableMoveControls={disableHeat}'));
assert.ok(home.includes("pointerEvents: disableEditFaucetProp?'none':\"auto\""));
assert.equal(home.includes('shouldHideCurrentTemp'), false);
assert.equal(home.includes('hideCurrentTemp'), false);
assert.equal(home.includes('showCurrentTemp'), false);
assert.ok(home.includes("{tempCurrent+' '+'℉'}"));
assert.ok(home.includes('mainUiConfig.hotWaterTemp &&'));
assert.ok(home.includes('key={heatMode}'));
assert.ok(home.includes('selected: selectedHeatLevelIndex(heatMode, heatLevel, heatLevel2)'));
assert.equal(home.includes('roomTemp'), false);
assert.equal(home.includes('常温'), false);
assert.ok(home.includes("text: '77℉'") === false);
assert.ok(fs.readFileSync(new URL('../src/utils/heatLevel.ts', import.meta.url), 'utf8').includes("text: '77℉'"));
const helper = fs.readFileSync(new URL('../src/utils/heatLevel.ts', import.meta.url), 'utf8');
assert.equal(helper.includes('shouldHideCurrentTemp'), false);

console.log('heat level checks passed');
