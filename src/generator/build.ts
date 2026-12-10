import type { HassEntity } from '../core/types';
import { tLang } from '../core/i18n';
import type { CardConfig, EntityEntry, GenInput, LovelaceConfig } from './types';

const COVERS_PER_CARD = 9;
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

export function pickClimates(input: GenInput): Candidate[] {
  const perDevice = onePer(candidates(input, 'climate'), (c) => c.device, morePresets);
  return onePer(perDevice, (c) => c.area, morePresets);
}

export function pickCovers(input: GenInput): Candidate[] {
  return onePer(candidates(input, 'cover'), (c) => c.device, shorter);
}

export function pickEnergy(input: GenInput): { grid?: string; solar?: string; home?: string } {
  const power = candidates(input, 'sensor').filter((c) => c.st.attributes.device_class === 'power' || ['W', 'kW'].includes(c.st.attributes.unit_of_measurement));
  const label = (c: Candidate) => `${c.id} ${c.st.attributes.friendly_name ?? ''}`;
  const grid = power.find((c) => RX.grid.test(label(c)) && !RX.solar.test(label(c)));
  if (!grid) return {};
  const solar = power.find((c) => c !== grid && RX.solar.test(label(c)));
  const home = power.find((c) => c !== grid && c !== solar && RX.home.test(label(c)));
  return { grid: grid.id, solar: solar?.id, home: home?.id };
}

export function buildDashboard(input: GenInput): LovelaceConfig {
  const L = (k: string) => tLang(input.language, 'gen.' + k);
  const areaName = new Map(input.areas.map((a) => [a.area_id, a.name]));
  const name = (c: Candidate) => (c.area ? areaName.get(c.area) : undefined) ?? c.st.attributes.friendly_name ?? c.id;
  const sections: Array<{ type: 'grid'; cards: CardConfig[] }> = [];

  const climates = pickClimates(input);
  if (climates.length) {
    sections.push({ type: 'grid', cards: [
      { type: 'heading', heading: L('climate') },
      ...climates.map((c) => ({ type: 'custom:cyberdeck-thermostat', entity: c.id, name: name(c), grid_options: { columns: 6 } })),
    ] });
  }

  const covers = pickCovers(input);
  if (covers.length) {
    const perArea = new Map<string | null, Candidate[]>();
    for (const c of covers) perArea.set(c.area, [...(perArea.get(c.area) ?? []), c]);
    const item = (c: Candidate, group: Candidate[]) => {
      const unique = group.filter((g) => g.area === c.area).length === 1;
      return { entity: c.id, name: unique ? name(c) : c.st.attributes.friendly_name ?? c.id };
    };
    const cards: CardConfig[] = covers.length > COVERS_PER_CARD
      ? [...perArea.entries()].map(([area, list]) => ({ type: 'custom:cyberdeck-covers', title: area ? areaName.get(area) ?? L('other') : L('other'), entities: list.map((c) => ({ entity: c.id, name: c.st.attributes.friendly_name ?? c.id })) }))
      : [{ type: 'custom:cyberdeck-covers', title: L('covers'), entities: covers.map((c) => item(c, covers)) }];
    sections.push({ type: 'grid', cards: [{ type: 'heading', heading: L('covers') }, ...cards.map((c) => ({ ...c, grid_options: { columns: 12 } }))] });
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
