/**
 * Runtime checks for PureOne Hot 6/7-level switching.
 * Run: node --experimental-strip-types scripts/check-heat-level.mts
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  activeHeatLevelKey,
  heatLevelDp,
  heatLevelLabel,
  heatLevelOptions,
  isSevenLevelTempDp,
  resolveHeatLevelMode,
  shouldHideCurrentTemp,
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
assert.equal(seven[0].labelKey, 'roomTemp');
assert.equal(seven[0].text, undefined);
assert.deepEqual(
  seven.slice(1).map(item => item.text),
  TEMPS_6
);
assert.equal(heatLevelLabel(seven[0], () => '常温'), '常温');
assert.equal(heatLevelLabel(seven[1], () => '常温'), '113℉');

assert.equal(shouldHideCurrentTemp(7, '1'), true);
assert.equal(shouldHideCurrentTemp(7, 1), true);
assert.equal(shouldHideCurrentTemp(7, '2'), false);
assert.equal(shouldHideCurrentTemp(7, '7'), false);
assert.equal(shouldHideCurrentTemp(6, '1'), false);
assert.equal(shouldHideCurrentTemp(4, '1'), false);
assert.equal(shouldHideCurrentTemp(null, '1'), false);
assert.equal(shouldHideCurrentTemp(7, undefined), false);

assert.equal(activeHeatLevelKey(6, '3', '1'), '3');
assert.equal(activeHeatLevelKey(4, '2', '1'), '2');
assert.equal(activeHeatLevelKey(7, '6', '1'), '1');
assert.equal(activeHeatLevelKey(7, '6', 4), '4');
assert.equal(activeHeatLevelKey(7, '6', undefined), undefined);

assert.equal(strings.en.roomTemp, 'Room');
assert.equal(strings.zh.roomTemp, '常温');
assert.equal(strings.ru.roomTemp, 'Комн.');
assert.ok(strings.ru.roomTemp.length <= 6);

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
assert.ok(home.includes('const showCurrentTemp = Boolean(mainUiConfig.hotWaterTemp) && !hideCurrentTemp;'));

console.log('heat level checks passed');
