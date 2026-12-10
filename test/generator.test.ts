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
  it('large homes stay fast with one shutters card', () => {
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
    const cv = ofType(cfg, 'covers');
    expect(cv[0].entities.length).toBe(63);
  });
  it('french titles', () => {
    const h = home(); h.language = 'fr';
    const cv = ofType(buildDashboard(h), 'covers');
    expect(cv[0].title).toBe('Volets');
  });
});
