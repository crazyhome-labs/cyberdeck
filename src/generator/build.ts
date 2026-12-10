import type { HassEntity } from '../core/types';
import { tLang } from '../core/i18n';
import type { CardConfig, EntityEntry, GenInput, LovelaceConfig } from './types';

const RX = {
  grid: /grid|réseau|reseau|\bnet\b|_net_|import|linky/i,
  solar: /solar|\bpv\b|_pv_|solaire|production/i,
  home: /home|house|maison|consumption|consommation/i,
};

interface Candidate { id: string; st: HassEntity; reg: EntityEntry; area: string | null; device: string | null }

function candidates(input: GenInput, domain: string): Candidate[] {
  const excluded = new Set(input.options?.exclude_entities ?? []);
  const deviceArea = new Map(input.devices.map((d) => [d.id, d.area_id]));
  const out: Candidate[] = [];
  for (const reg of input.entities) {
    const id = reg.entity_id;
    if (!id.startsWith(domain + '.') || excluded.has(id)) continue;
    if (reg.hidden_by || reg.disabled_by || reg.entity_category) continue;
    const st = input.states[id];
    if (!st || Array.isArray(st.attributes?.entity_id)) continue;
    const area = reg.area_id ?? (reg.device_id ? deviceArea.get(reg.device_id) ?? null : null);
    out.push({ id, st, reg, area, device: reg.device_id });
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

/** Keep one entity per device, chosen by `better` (true when a should replace b). */
function onePer<T extends Candidate>(list: T[], key: (c: T) => string | null, better: (a: T, b: T) => boolean): T[] {
  const kept = new Map<string, T>();
  const free: T[] = [];
  for (const c of list) {
    const k = key(c);
    if (k === null) { free.push(c); continue; }
    const cur = kept.get(k);
    if (!cur || better(c, cur)) kept.set(k, c);
  }
  return [...kept.values(), ...free].sort((a, b) => a.id.localeCompare(b.id));
}
const shorter = (a: Candidate, b: Candidate) => a.id.length < b.id.length;
const presets = (c: Candidate) => (Array.isArray(c.st.attributes.preset_modes) ? c.st.attributes.preset_modes.length : 0);
const morePresets = (a: Candidate, b: Candidate) => presets(a) > presets(b) || (presets(a) === presets(b) && shorter(a, b));

/** Climates, one per device; a climate that references another one in its attributes (a virtual
 * thermostat driving a real unit) replaces it and inherits its area. */
export function pickClimates(input: GenInput): Candidate[] {
  const list = onePer(candidates(input, 'climate'), (c) => c.device, morePresets);
  const ids = new Set(list.map((c) => c.id));
  const wrapped = new Map<string, Candidate>();
  for (const c of list) {
    const json = JSON.stringify(c.st.attributes);
    for (const other of list) {
      if (other !== c && ids.has(other.id) && json.includes(`"${other.id}"`)) wrapped.set(other.id, c);
    }
  }
  return list
    .filter((c) => !wrapped.has(c.id))
    .map((c) => {
      if (c.area) return c;
      const inner = list.find((o) => wrapped.get(o.id) === c && o.area);
      return inner ? { ...c, area: inner.area } : c;
    });
}

const GATE_CLASSES = ['gate', 'garage', 'door'];
export function pickCovers(input: GenInput): Candidate[] {
  return onePer(candidates(input, 'cover').filter((c) => c.st.state !== 'unknown'), (c) => c.device, shorter);
}

export function pickEnergy(input: GenInput): { grid?: string; solar?: string; home?: string } {
  const power = candidates(input, 'sensor').filter((c) => c.st.attributes.device_class === 'power' || ['W', 'kW'].includes(c.st.attributes.unit_of_measurement));
  const label = (c: Candidate) => `${c.id} ${c.st.attributes.friendly_name ?? ''}`;
  const grid = power.find((c) => RX.grid.test(label(c)) && !RX.solar.test(label(c)));
  if (!grid) return {};
  // Prefer sensors of the same meter (device) as the grid sensor, then any other.
  const byMeter = (rx: RegExp, skip: Candidate[]) => {
    const ok = power.filter((c) => !skip.includes(c) && rx.test(label(c)));
    return ok.find((c) => grid.device && c.device === grid.device) ?? ok.find((c) => !c.area) ?? ok[0];
  };
  const solar = byMeter(RX.solar, [grid]);
  const home = byMeter(RX.home, [grid, ...(solar ? [solar] : [])]);
  return { grid: grid.id, solar: solar?.id, home: home?.id };
}

export function buildDashboard(input: GenInput): LovelaceConfig {
  const L = (k: string) => tLang(input.language, 'gen.' + k);
  const areaName = new Map(input.areas.map((a) => [a.area_id, a.name]));
  const name = (c: Candidate) => (c.area ? areaName.get(c.area) : undefined) ?? c.st.attributes.friendly_name ?? c.id;
  const sections: Array<{ type: 'grid'; cards: CardConfig[] }> = [];

  const climates = pickClimates(input);
  const uniqueIn = (list: Candidate[], c: Candidate) => !!c.area && list.filter((o) => o.area === c.area).length === 1;
  const label = (list: Candidate[], c: Candidate) => (uniqueIn(list, c) ? name(c) : c.st.attributes.friendly_name ?? c.id);
  if (climates.length) {
    sections.push({ type: 'grid', cards: [
      { type: 'heading', heading: L('climate') },
      ...climates.map((c) => ({ type: 'custom:cyberdeck-thermostat', entity: c.id, name: label(climates, c), grid_options: { columns: 6 } })),
    ] });
  }

  const covers = pickCovers(input);
  if (covers.length) {
    const gates = covers.filter((c) => GATE_CLASSES.includes(c.st.attributes.device_class));
    const shutters = covers.filter((c) => !gates.includes(c));
    const cardFor = (title: string, list: Candidate[]): CardConfig => ({
      type: 'custom:cyberdeck-covers', title, grid_options: { columns: 12 },
      entities: list.map((c) => ({ entity: c.id, name: label(list, c) })),
    });
    const cards = [
      ...(shutters.length ? [cardFor(L('covers'), shutters)] : []),
      ...(gates.length ? [cardFor(L('gates'), gates)] : []),
    ];
    sections.push({ type: 'grid', cards: [{ type: 'heading', heading: L('covers') }, ...cards] });
  }

  const en = pickEnergy(input);
  if (en.grid) {
    const card: CardConfig = { type: 'custom:cyberdeck-energy', title: L('energy'), grid_power: en.grid, grid_options: { columns: 12 } };
    if (en.solar) card.solar_power = en.solar;
    if (en.home) card.home_power = en.home;
    sections.push({ type: 'grid', cards: [{ type: 'heading', heading: L('energy') }, card] });
  }

  return { title: L('title'), views: [{ title: L('home'), path: 'home', icon: 'mdi:rocket-launch', type: 'sections', max_columns: 4, sections }] };
}
