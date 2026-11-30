import { removeStorage } from '@ray-js/ray';

/** 到期前至少这么多天开始提醒。阈值按各滤芯 maxDays 换算，不是全系统一百分比。 */
export const FILTER_REMINDER_ADVANCE_DAYS = 15;

/**
 * 剩余寿命百分比 ≤ 该值时，每次打开首页都提醒。
 * ro_filtertime / cbpa_filtertime 在首页按 0–100 的百分比展示（圆环按 /100 绘制，文案带 %）。
 * 剩余天数是另一组 DP（ro_filtertime_day / cbpa_filtertime_day），不参与这次判断。
 */
export const FILTER_REMINDER_URGENT_PERCENT = 1;

/** 提前提醒窗口内（尚未进入 ≤1%）的冷却：1 天。沿用原先「间隔大于冷却才再弹」的比较。 */
export const FILTER_REMINDER_COOLDOWN_MS = 1000 * 3600 * 24;

export type FilterReminderMode = 'none' | 'daily' | 'every-open';

/** 首页弹窗文案：≤1% 用到期稿，仅处于 15 天窗口用临期稿。两者不同时展示。 */
export type FilterReminderCopyKind = 'due' | 'reminder';

export function getFilterReminderStorageKey(deviceId: string) {
  return `popFilterDate_${deviceId}`;
}

export function clearFilterReminderCooldown(deviceId?: string) {
  if (!deviceId) {
    return;
  }
  removeStorage({ key: getFilterReminderStorageKey(deviceId) });
}

/**
 * 开始提醒的剩余寿命整数百分比（含该值）。
 * Math.ceil(15 / maxDays * 100)，使该百分比对应的剩余天数 ≥ 15。
 * 360→5，720→3，730→3，1080→2。再低 1 个百分点都会短于 15 天。
 */
export function getFilterReminderStartPercent(maxDays?: number): number | null {
  if (typeof maxDays !== 'number' || !Number.isFinite(maxDays) || maxDays <= 0) {
    return null;
  }
  return Math.ceil((FILTER_REMINDER_ADVANCE_DAYS / maxDays) * 100);
}

function asRemainingPercent(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  return undefined;
}

/** 剩余寿命是否已经进入该滤芯自己的提前提醒窗口（含 ≤1%）。 */
export function isFilterInReminderWindow(remaining: unknown, maxDays?: number): boolean {
  const percent = asRemainingPercent(remaining);
  if (percent === undefined) {
    return false;
  }
  if (percent <= FILTER_REMINDER_URGENT_PERCENT) {
    return true;
  }
  const start = getFilterReminderStartPercent(maxDays);
  return start !== null && percent <= start;
}

export function isFilterReminderUrgent(remaining: unknown): boolean {
  const percent = asRemainingPercent(remaining);
  return percent !== undefined && percent <= FILTER_REMINDER_URGENT_PERCENT;
}

/**
 * 任一滤芯进入自己的提前提醒窗口就开始提醒。
 * ≤1%（含已到期 0）每次打开首页都弹；窗口内其余百分比每天一次。
 */
export function resolveFilterReminderMode(
  roRemaining: unknown,
  pcfRemaining: unknown,
  roMaxDays?: number,
  pcfMaxDays?: number
): FilterReminderMode {
  const roInWindow = isFilterInReminderWindow(roRemaining, roMaxDays);
  const pcfInWindow = isFilterInReminderWindow(pcfRemaining, pcfMaxDays);
  if (!roInWindow && !pcfInWindow) {
    return 'none';
  }
  if (isFilterReminderUrgent(roRemaining) || isFilterReminderUrgent(pcfRemaining)) {
    return 'every-open';
  }
  return 'daily';
}

/**
 * every-open（任一滤芯剩余 ≤1%，含 0，以及一支到期、另一支只是临期）用到期文案。
 * daily（只在 15 天窗口内）用临期文案。不拼接两段正文。
 */
export function filterReminderCopyKind(mode: FilterReminderMode): FilterReminderCopyKind | null {
  if (mode === 'every-open') {
    return 'due';
  }
  if (mode === 'daily') {
    return 'reminder';
  }
  return null;
}

/**
 * 每天一次的窗口是否已到。无记录或时间无效视为可以弹。
 * 与原先 7 天冷却相同，间隔必须大于冷却时间（刚好满 1 天仍算未到）。
 */
export function shouldOpenFilterReminder(
  mode: FilterReminderMode,
  lastShownAtMs: number | null,
  nowMs: number
): boolean {
  if (mode === 'every-open') {
    return true;
  }
  if (mode !== 'daily') {
    return false;
  }
  if (lastShownAtMs === null || Number.isNaN(lastShownAtMs)) {
    return true;
  }
  return nowMs - lastShownAtMs > FILTER_REMINDER_COOLDOWN_MS;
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

/** 当前两支已知滤芯都不在各自的提前提醒窗口（通常是复位后寿命回升），应清掉冷却以便下次重新计 */
export function shouldClearFilterReminderCooldown(
  roFiltertime?: number,
  pcfFiltertime?: number,
  roMaxDays?: number,
  pcfMaxDays?: number
) {
  const roReady = typeof roFiltertime === 'number' && Number.isFinite(roFiltertime);
  const pcfReady = typeof pcfFiltertime === 'number' && Number.isFinite(pcfFiltertime);
  if (!roReady && !pcfReady) {
    return false;
  }
  const roLow = roReady && isFilterInReminderWindow(roFiltertime, roMaxDays);
  const pcfLow = pcfReady && isFilterInReminderWindow(pcfFiltertime, pcfMaxDays);
  return !roLow && !pcfLow;
}
