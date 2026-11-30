export const STAGE_WIDTH = 1600;
export const STAGE_HEIGHT = 900;

export function clampNumber(value, min, max) {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
}
