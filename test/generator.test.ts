import { describe, it, expect } from 'vitest';
import { buildDashboard } from '../src/generator/build';
import { home } from './fixtures/home';
import { e } from './fixtures/hass';

const cards = (cfg: ReturnType<typeof buildDashboard>) => cfg.views.flatMap((v) => (v.sections ?? []).flatMap((s) => s.cards));
const ofType = (cfg: ReturnType<typeof buildDashboard>, t: string) => cards(cfg).filter((c) => c.type === `custom:cyberdeck-${t}`);
const coverIds = (cfg: ReturnType<typeof buildDashboard>) => ofType(cfg, 'covers').flatMap((c) => c.entities.map((x: any) => x.entity ?? x));

describe('buildDashboard', () => {
  it('builds one Home view in sections layout', () => {
    const cfg = buildDashboard(home());
    expect(cfg.views.length).toBe(1);
    expect(cfg.views[0].type).toBe('sections');
    expect(cfg.views[0].path).toBe('home');
  });
  it('a climate that wraps another replaces it and inherits its area', () => {
    const th = ofType(buildDashboard(home()), 'thermostat');
    expect(th.map((c) => c.entity).sort()).toEqual(['climate.bedroom', 'climate.living_virtual']);
    expect(th.find((c) => c.entity === 'climate.bedroom')!.name).toBe('Bedroom');
    expect(th.find((c) => c.entity === 'climate.living_virtual')!.name).toBe('Living room');
  });
  it('two real thermostats in one area are both kept, named by entity', () => {
    const h = home();
    h.states['climate.living_second'] = e('climate.living_second', 'heat', { preset_modes: ['eco'], friendly_name: 'Living second' });
    h.entities.push({ entity_id: 'climate.living_second', device_id: null, area_id: 'living', hidden_by: null, disabled_by: null, entity_category: null });
    const th = ofType(buildDashboard(h), 'thermostat');
    expect(th.map((c) => c.entity).sort()).toEqual(['climate.bedroom', 'climate.living_second', 'climate.living_virtual']);
    expect(th.find((c) => c.entity === 'climate.living_second')!.name).toBe('Living second');
  });
  it('a wrapper sharing its area is named after the unit it drives', () => {
    const h = home();
    h.states['climate.living_unit'].attributes.friendly_name = 'Lounge AC';
    h.states['climate.living_second'] = e('climate.living_second', 'heat', { preset_modes: ['eco'], friendly_name: 'Living second' });
    h.entities.push({ entity_id: 'climate.living_second', device_id: null, area_id: 'living', hidden_by: null, disabled_by: null, entity_category: null });
    const th = ofType(buildDashboard(h), 'thermostat');
    expect(th.find((c) => c.entity === 'climate.living_virtual')!.name).toBe('Lounge AC');
  });
  it('covers sharing a room drop their shared leading word', () => {
    const h = home();
    for (const [id, n] of [['cover.dining', 'Shutter dining'], ['cover.lounge', 'Shutter lounge']]) {
      h.states[id] = e(id, 'closed', { current_position: 0, supported_features: 15, friendly_name: n });
      h.entities.push({ entity_id: id, device_id: null, area_id: 'kitchen', hidden_by: null, disabled_by: null, entity_category: null });
    }
    const names = ofType(buildDashboard(h), 'covers')[0].entities.map((x: any) => x.name);
    expect(names).toContain('Dining');
    expect(names).toContain('Lounge');
    expect(names).toContain('Bedroom');
  });
  it('a home with many shutters gets several cards of at most 20', () => {
    const h = home();
    for (let i = 0; i < 45; i++) {
      const id = `cover.extra_${i}`;
      h.states[id] = e(id, 'closed', { current_position: 0, supported_features: 15, friendly_name: `Extra ${i}` });
      h.entities.push({ entity_id: id, device_id: null, area_id: null, hidden_by: null, disabled_by: null, entity_category: null });
    }
    const cards = ofType(buildDashboard(h), 'covers').filter((c) => c.entities.length && !c.entities.some((x: any) => x.entity === 'cover.gate'));
    expect(cards.length).toBe(3);
    expect(Math.max(...cards.map((c) => c.entities.length))).toBeLessThanOrEqual(20);
    expect(cards.reduce((n, c) => n + c.entities.length, 0)).toBe(48);
  });
  it('one cover per device and no groups, hidden, disabled or unknown covers', () => {
    const ids = coverIds(buildDashboard(home()));
    expect(ids.sort()).toEqual(['cover.bedroom', 'cover.gate', 'cover.kitchen', 'cover.living']);
  });
  it('gates and garage doors get their own card', () => {
    const cv = ofType(buildDashboard(home()), 'covers');
    expect(cv.length).toBe(2);
    expect(cv[1].entities.map((x: any) => x.entity)).toEqual(['cover.gate']);
    expect(cv[1].title).toBe('Gates & garage');
  });
  it('small homes get one covers card with tubes named by area', () => {
    const cv = ofType(buildDashboard(home()), 'covers');
    expect(cv[0].entities).toContainEqual({ entity: 'cover.kitchen', name: 'Kitchen' });
  });
  it('energy card bound to grid, solar and home power sensors', () => {
    const en = ofType(buildDashboard(home()), 'energy');
    expect(en).toEqual([expect.objectContaining({ grid_power: 'sensor.grid_power', solar_power: 'sensor.solar_production', home_power: 'sensor.house_consumption' })]);
  });
  it('no grid-looking power sensor → no energy card', () => {
    const h = home();
    delete h.states['sensor.grid_power'];
    h.entities = h.entities.filter((x) => x.entity_id !== 'sensor.grid_power');
    expect(ofType(buildDashboard(h), 'energy')).toEqual([]);
  });
  it('exclude_entities is honoured', () => {
    const h = home(); h.options = { exclude_entities: ['cover.kitchen', 'climate.bedroom'] };
    const cfg = buildDashboard(h);
    expect(coverIds(cfg)).not.toContain('cover.kitchen');
    expect(ofType(cfg, 'thermostat').map((c) => c.entity)).toEqual(['climate.living_virtual']);
  });
  it('home without any areas still gets cards', () => {
    const h = home(); h.areas = []; h.devices = h.devices.map((d) => ({ ...d, area_id: null })); h.entities = h.entities.map((x) => ({ ...x, area_id: null }));
    const cfg = buildDashboard(h);
    expect(ofType(cfg, 'thermostat').length).toBeGreaterThan(0);
    expect(coverIds(cfg).length).toBe(4);
  });
  it('entities without registry entry are skipped safely', () => {
    const h = home(); h.states['cover.orphan'] = e('cover.orphan', 'open', {});
    expect(() => buildDashboard(h)).not.toThrow();
  });
  it('home power comes from the same meter as the grid, not a room appliance', () => {
    const en = ofType(buildDashboard(home()), 'energy');
    expect(en[0].home_power).toBe('sensor.house_consumption');
  });
  it('french meter naming (puissance consommée) is recognised as home power', () => {
    const h = home();
    delete h.states['sensor.house_consumption'];
    h.entities = h.entities.filter((x) => x.entity_id !== 'sensor.house_consumption');
    h.states['sensor.meter_puissance_consommee'] = e('sensor.meter_puissance_consommee', '1400', { unit_of_measurement: 'W', device_class: 'power', friendly_name: 'Compteur puissance consommée' });
    h.entities.push({ entity_id: 'sensor.meter_puissance_consommee', device_id: 'd_meter', area_id: null, hidden_by: null, disabled_by: null, entity_category: null });
    expect(ofType(buildDashboard(h), 'energy')[0].home_power).toBe('sensor.meter_puissance_consommee');
  });
  it('large homes stay fast and keep every shutter', () => {
    const h = home();
    for (let i = 0; i < 60; i++) {
      const id = `cover.c${i}`; const dev = `dc${i}`; const area = ['living', 'bedroom', 'kitchen'][i % 3];
      h.states[id] = e(id, 'open', { current_position: 50, supported_features: 15 });
      h.devices.push({ id: dev, area_id: area });
      h.entities.push({ entity_id: id, device_id: dev, area_id: null, hidden_by: null, disabled_by: null, entity_category: null });
    }
    for (let i = 0; i < 25; i++) {
      const id = `climate.k${i}`; h.states[id] = e(id, 'heat', { preset_modes: [] });
      h.entities.push({ entity_id: id, device_id: null, area_id: null, hidden_by: null, disabled_by: null, entity_category: null });
    }
    const t0 = performance.now();
    const cfg = buildDashboard(h);
    expect(performance.now() - t0).toBeLessThan(200);
    const cv = ofType(cfg, 'covers').filter((c) => !c.entities.some((x: any) => x.entity === 'cover.gate'));
    expect(cv.reduce((n, c) => n + c.entities.length, 0)).toBe(63);
  });
  it('french titles', () => {
    const h = home(); h.language = 'fr';
    const cv = ofType(buildDashboard(h), 'covers');
    expect(cv[0].title).toBe('Volets');
  });
});

describe('buildDashboard — real-world setups', () => {
  const reg = (entity_id: string, device_id: string | null, area_id: string | null = null) =>
    ({ entity_id, device_id, area_id, hidden_by: null, disabled_by: null, entity_category: null });

  it('covers without position feedback (state unknown) on a device are kept', () => {
    const h = home();
    h.states['cover.rts_blind'] = e('cover.rts_blind', 'unknown', { supported_features: 11, friendly_name: 'RTS blind' });
    h.devices.push({ id: 'd_rts', area_id: 'bedroom' });
    h.entities.push(reg('cover.rts_blind', 'd_rts'));
    expect(coverIds(buildDashboard(h))).toContain('cover.rts_blind');
  });
  it('two unrelated covers on one multi-channel device are both kept', () => {
    const h = home();
    h.states['cover.left_shutter'] = e('cover.left_shutter', 'open', { current_position: 100, friendly_name: 'Left' });
    h.states['cover.right_shutter'] = e('cover.right_shutter', 'open', { current_position: 100, friendly_name: 'Right' });
    h.devices.push({ id: 'd_dual', area_id: 'kitchen' });
    h.entities.push(reg('cover.left_shutter', 'd_dual'), reg('cover.right_shutter', 'd_dual'));
    const ids = coverIds(buildDashboard(h));
    expect(ids).toContain('cover.left_shutter');
    expect(ids).toContain('cover.right_shutter');
  });
  it('two heating zones on one device are both kept', () => {
    const h = home();
    h.states['climate.zone_1'] = e('climate.zone_1', 'heat', { preset_modes: [] });
    h.states['climate.zone_2'] = e('climate.zone_2', 'heat', { preset_modes: [] });
    h.devices.push({ id: 'd_heatpump', area_id: null });
    h.entities.push(reg('climate.zone_1', 'd_heatpump'), reg('climate.zone_2', 'd_heatpump'));
    const th = ofType(buildDashboard(h), 'thermostat').map((c) => c.entity);
    expect(th).toContain('climate.zone_1');
    expect(th).toContain('climate.zone_2');
  });
  it('a grid export sensor is never chosen as grid', () => {
    const h = home();
    delete h.states['sensor.grid_power'];
    h.entities = h.entities.filter((x) => x.entity_id !== 'sensor.grid_power');
    h.states['sensor.grid_export_power'] = e('sensor.grid_export_power', '500', { unit_of_measurement: 'W', device_class: 'power' });
    h.states['sensor.grid_import_power'] = e('sensor.grid_import_power', '0', { unit_of_measurement: 'W', device_class: 'power' });
    h.entities.push(reg('sensor.grid_export_power', 'd_meter'), reg('sensor.grid_import_power', 'd_meter'));
    expect(ofType(buildDashboard(h), 'energy')[0].grid_power).toBe('sensor.grid_import_power');
  });
  it('grid sensor without device never borrows a room appliance as home power', () => {
    const h = home();
    h.entities = h.entities.map((x) => (x.device_id === 'd_meter' ? { ...x, device_id: null, area_id: 'kitchen' } : x));
    delete h.states['sensor.house_consumption'];
    h.entities = h.entities.filter((x) => x.entity_id !== 'sensor.house_consumption');
    const en = ofType(buildDashboard(h), 'energy')[0];
    expect(en.grid_power).toBe('sensor.grid_power');
    expect(en.home_power).toBeUndefined();
  });
  it('an explicit grid sensor of a solar brand is still recognised as grid', () => {
    const h = home();
    delete h.states['sensor.grid_power'];
    h.entities = h.entities.filter((x) => x.entity_id !== 'sensor.grid_power');
    h.states['sensor.solaredge_grid_power'] = e('sensor.solaredge_grid_power', '300', { unit_of_measurement: 'W', device_class: 'power' });
    h.entities.push(reg('sensor.solaredge_grid_power', 'd_meter'));
    expect(ofType(buildDashboard(h), 'energy')[0].grid_power).toBe('sensor.solaredge_grid_power');
  });
  it('a home with nothing recognisable gets an explanation, not a blank page', () => {
    const cfg = buildDashboard({ areas: [], devices: [], entities: [], states: {}, language: 'en' });
    const all = cfg.views[0].sections!.flatMap((s) => s.cards);
    expect(all.some((c) => c.type === 'markdown' && /No climate, cover or grid power/.test(c.content))).toBe(true);
  });
});

describe('buildDashboard — layout and names', () => {
  const reg = (entity_id: string, device_id: string | null, area_id: string | null = null) =>
    ({ entity_id, device_id, area_id, hidden_by: null, disabled_by: null, entity_category: null });

  it('a leading word shared by most cover names is dropped ("Volet Salon" → "Salon")', () => {
    const h = home();
    for (const [id, fn] of [['cover.v1', 'Volet Salon'], ['cover.v2', 'Volet salle à manger'], ['cover.v3', 'Volet Bureau']]) {
      h.states[id] = e(id, 'open', { current_position: 100, friendly_name: fn });
      h.entities.push(reg(id, null, null));
    }
    for (const id of ['cover.living', 'cover.bedroom', 'cover.kitchen']) h.states[id].attributes.friendly_name = 'Volet ' + id.split('.')[1];
    const names = ofType(buildDashboard(h), 'covers')[0].entities.map((x: any) => x.name);
    expect(names).toContain('Salon');
    expect(names).toContain('Salle à manger');
    expect(names.some((n: string) => /^Volet /.test(n))).toBe(false);
  });
  it('many thermostats: compact cards, 3 per row, in a normal-width section', () => {
    const h = home();
    for (let i = 0; i < 6; i++) { const id = `climate.z${i}`; h.states[id] = e(id, 'heat', { preset_modes: [] }); h.entities.push(reg(id, null, null)); }
    const sec = buildDashboard(h).views[0].sections!.find((s) => s.cards.some((c) => c.type === 'custom:cyberdeck-thermostat'))!;
    expect(sec.column_span).toBeUndefined();
    const th = sec.cards.filter((c) => c.type === 'custom:cyberdeck-thermostat');
    expect(th.every((c) => c.compact === true && c.grid_options.columns === 4)).toBe(true);
  });
  it('few thermostats keep the normal size', () => {
    const sec = buildDashboard(home()).views[0].sections!.find((s) => s.cards.some((c) => c.type === 'custom:cyberdeck-thermostat'))!;
    expect(sec.column_span).toBeUndefined();
    expect(sec.cards.filter((c) => c.type === 'custom:cyberdeck-thermostat').every((c) => !c.compact)).toBe(true);
  });
});
