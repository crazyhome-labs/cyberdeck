import type { HassEntity } from './types';
export function tempColor(current: number | null, target: number | null, mode: string): string {
  if (current === null || Number.isNaN(current)) return '#5b6b78';
  if (mode === 'off' || target === null || Number.isNaN(target)) {
    if (current < 17) return '#2f7de1';
    if (current < 19.5) return '#37b6c9';
    if (current < 22) return '#3fbf6b';
    if (current < 24) return '#f2b233';
    return '#e8592f';
  }
  const d = current - target;
  if (d < -1) return '#2f7de1';
  if (d < -0.3) return '#37b6c9';
  if (d <= 1.5) return '#3fbf6b';
  return '#f2b233';
}
export function coverPosition(e: HassEntity): number {
  const p = Number(e.attributes?.current_position);
  if (e.attributes?.current_position !== undefined && e.attributes?.current_position !== null && !Number.isNaN(p)) return Math.max(0, Math.min(100, p));
  return e.state === 'open' ? 100 : 0;
}
export function coverColor(position: number, state: string): string {
  if (state === 'opening' || state === 'closing') return '#ffd27a';
  return position > 0 ? '#f5b54a' : '#5f7a96';
}
