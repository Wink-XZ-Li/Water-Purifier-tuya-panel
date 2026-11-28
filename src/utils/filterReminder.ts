import { removeStorage } from '@ray-js/ray';

/** 3%–10%（含 3% 与 10%）滤芯临期提醒的冷却时间：7 天 */
export const FILTER_REMINDER_COOLDOWN_MS = 1000 * 3600 * 24 * 7;

export function getFilterReminderStorageKey(deviceId: string) {
  return `popFilterDate_${deviceId}`;
}

export function clearFilterReminderCooldown(deviceId?: string) {
  if (!deviceId) {
    return;
  }
  removeStorage({ key: getFilterReminderStorageKey(deviceId) });
}

/** 任一滤芯寿命较上次上升，视为复位成功 */
export function hasFilterBeenReset(
  prev: { ro?: number; pcf?: number },
  roFiltertime?: number,
  pcfFiltertime?: number
) {
  const roIncreased =
    typeof prev.ro === 'number' && typeof roFiltertime === 'number' && roFiltertime > prev.ro;
  const pcfIncreased =
    typeof prev.pcf === 'number' && typeof pcfFiltertime === 'number' && pcfFiltertime > prev.pcf;
  return roIncreased || pcfIncreased;
}

/** 当前已不在 ≤10% 提醒区间（通常是复位后寿命回升），应清掉冷却以便下次重新计 */
export function shouldClearFilterReminderCooldown(roFiltertime?: number, pcfFiltertime?: number) {
  const roReady = typeof roFiltertime === 'number';
  const pcfReady = typeof pcfFiltertime === 'number';
  if (!roReady && !pcfReady) {
    return false;
  }
  const roLow = roReady && roFiltertime <= 10;
  const pcfLow = pcfReady && pcfFiltertime <= 10;
  return !roLow && !pcfLow;
}
