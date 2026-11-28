/**
 * Heat gears for products that share one PID across firmware versions.
 *
 * Old firmware writes DP105 `level` (enum "1"–"6").
 * New firmware reports DP151 `temp_level_dp` and writes DP110 `level2`
 * (enum "1"–"7", where "1" is room temperature and "7" is the hottest).
 *
 * Which DP to use is decided from the live DP151 value, not from whether
 * the schema lists `level2`. DP151's range is `default` / `105` / `110`.
 * The panel usually receives those strings. Firmware that sends the MCU
 * enum index instead uses 0 = default, 1 = 105, 2 = 110, so index 2 is
 * also treated as 7-level mode.
 *
 * DP110 "2"–"7" show the same temperatures as DP105 "1"–"6".
 * Choosing room temperature must not turn the heat switch off.
 */

export type HeatLevelMode = 4 | 6 | 7;

export type HeatLevelOption = {
  value: string;
  text?: string;
  labelKey?: 'roomTemp';
};

export const HEAT_LEVEL_DP_CODE = 'level' as const;
export const HEAT_LEVEL2_DP_CODE = 'level2' as const;
export const HEAT_LEVEL_DP_ID = 105;
export const HEAT_LEVEL2_DP_ID = 110;

const TEMPS_4 = ['113℉', '167℉', '185℉', '203℉'] as const;
const TEMPS_6 = ['113℉', '131℉', '149℉', '167℉', '185℉', '203℉'] as const;

/** True when DP151 says temperature is adjusted with DP110. */
export function isSevenLevelTempDp(tempLevelDp: unknown): boolean {
  return tempLevelDp === '110' || tempLevelDp === 110 || tempLevelDp === '2' || tempLevelDp === 2;
}

/**
 * 4-level products stay on DP105 even if DP151 is present.
 * 6-level products use DP110 only while DP151 reports the level2 DP.
 */
export function resolveHeatLevelMode(config: {
  heatingTemp4?: boolean;
  heatingTemp6?: boolean;
  tempLevelDp?: unknown;
}): HeatLevelMode | null {
  if (config.heatingTemp4) {
    return 4;
  }
  if (config.heatingTemp6) {
    return isSevenLevelTempDp(config.tempLevelDp) ? 7 : 6;
  }
  return null;
}

export function heatLevelDp(mode: HeatLevelMode): { code: 'level' | 'level2'; id: number } {
  if (mode === 7) {
    return { code: HEAT_LEVEL2_DP_CODE, id: HEAT_LEVEL2_DP_ID };
  }
  return { code: HEAT_LEVEL_DP_CODE, id: HEAT_LEVEL_DP_ID };
}

function numbered(texts: readonly string[], startValue: number): HeatLevelOption[] {
  return texts.map((text, index) => ({
    value: String(startValue + index),
    text,
  }));
}

export function heatLevelOptions(mode: HeatLevelMode): HeatLevelOption[] {
  if (mode === 4) {
    return numbered(TEMPS_4, 1);
  }
  if (mode === 6) {
    return numbered(TEMPS_6, 1);
  }
  return [{ value: '1', labelKey: 'roomTemp' }, ...numbered(TEMPS_6, 2)];
}

export function heatLevelLabel(
  option: HeatLevelOption,
  translate: (key: 'roomTemp') => string
): string {
  if (option.labelKey) {
    return translate(option.labelKey);
  }
  return option.text || '';
}

/** Room gear is level2 "1". Numeric 1 is the same value if the bridge coerces the enum. */
export function isRoomTempLevel(level2: unknown): boolean {
  return level2 === '1' || level2 === 1;
}

export function shouldHideCurrentTemp(mode: HeatLevelMode | null, level2: unknown): boolean {
  return mode === 7 && isRoomTempLevel(level2);
}

/**
 * Tab and timer selection. 4- and 6-level modes keep the raw DP105 value so
 * existing equality checks stay the same. 7-level mode stringifies level2
 * so a numeric enum still matches tab keys "1"–"7".
 */
export function activeHeatLevelKey(
  mode: HeatLevelMode,
  level: unknown,
  level2: unknown
): string | number | undefined {
  if (mode !== 7) {
    if (typeof level === 'string' || typeof level === 'number') {
      return level;
    }
    return undefined;
  }
  if (level2 === undefined || level2 === null || level2 === '') {
    return undefined;
  }
  return String(level2);
}
