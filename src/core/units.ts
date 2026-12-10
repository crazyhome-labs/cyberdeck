import type { HassEntity } from './types';
const FACTOR: Record<string, number> = { W: 1, kW: 1000, MW: 1_000_000 };
export function toWatts(e: HassEntity | undefined): number | null {
  if (!e) return null;
  const v = parseFloat(e.state);
  if (Number.isNaN(v)) return null;
  const f = FACTOR[e.attributes?.unit_of_measurement] ?? 1;
  return v * f;
}
export function formatPower(w: number): string {
  if (Math.abs(w) >= 1000) return `${(w / 1000).toFixed(1)} kW`;
  return `${Math.round(w)} W`;
}
