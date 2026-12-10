const START = Math.PI * 0.8, END = Math.PI * 2.2;
export function valueToAngle(v: number, min: number, max: number): number {
  if (!(max > min) || Number.isNaN(v)) return START;
  const r = Math.max(0, Math.min(1, (v - min) / (max - min)));
  return START + r * (END - START);
}
export function arcPath(cx: number, cy: number, r: number, from: number, to: number): string {
  const x1 = cx + r * Math.cos(from), y1 = cy + r * Math.sin(from);
  const x2 = cx + r * Math.cos(to), y2 = cy + r * Math.sin(to);
  const large = to - from > Math.PI ? 1 : 0;
  const f = (n: number) => n.toFixed(2);
  return `M ${f(x1)} ${f(y1)} A ${r} ${r} 0 ${large} 1 ${f(x2)} ${f(y2)}`;
}
