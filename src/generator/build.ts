import type { HassEntity } from '../core/types';
import { tLang } from '../core/i18n';
import type { CardConfig, EntityEntry, GenInput, LovelaceConfig } from './types';

const RX = {
  grid: /grid|réseau|reseau|\bnet\b|_net_|import|linky/i,
  gridExplicit: /grid|réseau|reseau/i,
  export: /export|inject|feed.?in|return|surplus/i,
  solar: /solar|\bpv\b|_pv_|solaire|production/i,
  home: /home|house|maison|consum|consomm/i,
};

interface Candidate { id: string; st: HassEntity; reg: EntityEntry; area: string | null; device: string | null; innerName?: string }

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

const objectId = (c: Candidate) => c.id.split('.')[1] ?? c.id;
/** Two entities of one device are variants of the same thing (e.g. `living` and `living_slow`). */
const variants = (a: Candidate, b: Candidate) => {
  const oa = objectId(a), ob = objectId(b);
  return oa.startsWith(ob) || ob.startsWith(oa);
};
/** On each device keep one entity per group of variants; unrelated entities of a device all stay. */
function dedupeVariants<T extends Candidate>(list: T[], better: (a: T, b: T) => boolean): T[] {
  const out: T[] = [];
  for (const c of list) {
    const i = out.findIndex((o) => c.device && o.device === c.device && variants(o, c));
    if (i < 0) out.push(c);
    else if (better(c, out[i])) out[i] = c;
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

const shorter = (a: Candidate, b: Candidate) => a.id.length < b.id.length;
const presets = (c: Candidate) => (Array.isArray(c.st.attributes.preset_modes) ? c.st.attributes.preset_modes.length : 0);
const morePresets = (a: Candidate, b: Candidate) => presets(a) > presets(b) || (presets(a) === presets(b) && shorter(a, b));

/** Climates, one per device; a climate that references another one in its attributes (a virtual
 * thermostat driving a real unit) replaces it and inherits its area. */
export function pickClimates(input: GenInput): Candidate[] {
  const list = dedupeVariants(candidates(input, 'climate'), morePresets);
  const wrapped = new Map<string, Candidate>();
  for (const c of list) {
    if (wrapped.has(c.id)) continue; // a wrapped climate cannot wrap back (A↔B keeps one)
    const json = JSON.stringify(c.st.attributes);
    for (const other of list) {
      if (other !== c && json.includes(`"${other.id}"`)) wrapped.set(other.id, c);
    }
  }
  return list
    .filter((c) => !wrapped.has(c.id))
    .map((c) => {
      const inners = list.filter((o) => wrapped.get(o.id) === c);
      // The wrapped unit's own name is usually the room ("Salon"), the wrapper's is technical.
      const innerName = inners.length === 1 ? inners[0].st.attributes.friendly_name : undefined;
      const withName = innerName ? { ...c, innerName } : c;
      if (c.area) return withName;
      const inner = inners.find((o) => o.area);
      return inner ? { ...withName, area: inner.area } : withName;
    });
}

const GATE_CLASSES = ['gate', 'garage', 'door'];
export function pickCovers(input: GenInput): Candidate[] {
  // Template/group covers without a device that are 'unknown' are skipped; real covers without
  // position feedback (e.g. RTS) are 'unknown' all the time and are kept.
  return dedupeVariants(candidates(input, 'cover').filter((c) => c.device || c.st.state !== 'unknown'), shorter);
}

export function pickEnergy(input: GenInput): { grid?: string; solar?: string; home?: string } {
  const power = candidates(input, 'sensor').filter((c) => c.st.attributes.device_class === 'power' || ['W', 'kW'].includes(c.st.attributes.unit_of_measurement));
  const label = (c: Candidate) => `${c.id} ${c.st.attributes.friendly_name ?? ''}`;
  const grid = power.find((c) => RX.grid.test(label(c)) && !RX.export.test(label(c))
    && (RX.gridExplicit.test(label(c)) || !RX.solar.test(label(c))));
  if (!grid) return {};
  // Prefer sensors of the same meter (device) as the grid sensor, then any other.
  const byMeter = (rx: RegExp, skip: Candidate[]) => {
    const ok = power.filter((c) => !skip.includes(c) && rx.test(label(c)) && !RX.export.test(label(c)));
    // Same meter first, then whole-home sensors (no room). Never a room appliance: the energy card
    // computes home power itself when home_power is missing.
    return ok.find((c) => grid.device && c.device === grid.device) ?? ok.find((c) => !c.area);
  };
  const solar = byMeter(RX.solar, [grid]);
  const home = byMeter(RX.home, [grid, ...(solar ? [solar] : [])]);
  return { grid: grid.id, solar: solar?.id, home: home?.id };
}

/** Drop a leading word that most names share ("Volet Salon", "Volet Bureau" → "Salon", "Bureau"). */
function dropCommonFirstWord<T extends { name: string }>(items: T[]): T[] {
  const first = (n: string) => n.split(/\s+/)[0].toLowerCase();
  const counts = new Map<string, number>();
  for (const i of items) if (/\s/.test(i.name.trim())) counts.set(first(i.name), (counts.get(first(i.name)) ?? 0) + 1);
  const [word, n] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
  if (n < 2 || n * 2 < items.length) return items;
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  return items.map((i) => (/\s/.test(i.name.trim()) && first(i.name) === word ? { ...i, name: cap(i.name.trim().split(/\s+/).slice(1).join(' ')) } : i));
}

export function buildDashboard(input: GenInput): LovelaceConfig {
  const L = (k: string) => tLang(input.language, 'gen.' + k);
  const areaName = new Map(input.areas.map((a) => [a.area_id, a.name]));
  const name = (c: Candidate) => (c.area ? areaName.get(c.area) : undefined) ?? c.st.attributes.friendly_name ?? c.id;
  const sections: Array<{ type: 'grid'; column_span?: number; cards: CardConfig[] }> = [];

  const climates = pickClimates(input);
  const uniqueIn = (list: Candidate[], c: Candidate) => !!c.area && list.filter((o) => o.area === c.area).length === 1;
  const label = (list: Candidate[], c: Candidate) => (uniqueIn(list, c) ? name(c) : c.innerName ?? c.st.attributes.friendly_name ?? c.id);
  if (climates.length) {
    // Many thermostats: compact cards, 3 per row, so they fit a tablet next to the other sections.
    const many = climates.length > 4;
    sections.push({ type: 'grid', cards: [
      { type: 'heading', heading: L('climate') },
      ...climates.map((c) => ({
        type: 'custom:cyberdeck-thermostat', entity: c.id, name: label(climates, c),
        ...(many ? { compact: true } : {}), grid_options: { columns: many ? 4 : 6 },
      })),
    ] });
  }

  const covers = pickCovers(input);
  if (covers.length) {
    const gates = covers.filter((c) => GATE_CLASSES.includes(c.st.attributes.device_class));
    const shutters = covers.filter((c) => !gates.includes(c));
    // Covers named by area are clean; those sharing a room fall back to their own names, which
    // usually repeat a word ("Volet …") — drop it within that group, then across the whole card.
    const namesFor = (list: Candidate[]) => {
      const items = list.map((c) => ({ entity: c.id, name: label(list, c), own: !uniqueIn(list, c) }));
      const own = dropCommonFirstWord(items.filter((i) => i.own));
      const merged = items.map((i) => own.find((o) => o.entity === i.entity) ?? i);
      return dropCommonFirstWord(merged).map(({ entity, name }) => ({ entity, name }));
    };
    const cardFor = (title: string, entities: Array<{ entity: string; name: string }>): CardConfig => ({
      type: 'custom:cyberdeck-covers', title, grid_options: { columns: 12 }, entities,
    });
    // Names are computed over all shutters, then very large homes get cards of at most 20.
    const MAX = 20;
    const named = namesFor(shutters);
    const groups: Array<typeof named> = [];
    for (let i = 0; i < named.length; i += MAX) groups.push(named.slice(i, i + MAX));
    const cards = [
      ...groups.map((g, i) => cardFor(groups.length > 1 ? `${L('covers')} ${i + 1}/${groups.length}` : L('covers'), g)),
      ...(gates.length ? [cardFor(L('gates'), namesFor(gates))] : []),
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

  if (!sections.length) sections.push({ type: 'grid', cards: [{ type: 'markdown', content: L('empty') }] });

  return { title: L('title'), views: [{ title: L('home'), path: 'home', icon: 'mdi:rocket-launch', type: 'sections', max_columns: 4, sections }] };
}
