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
  it('one thermostat per area, preferring the climate with more presets, named by area', () => {
    const th = ofType(buildDashboard(home()), 'thermostat');
    expect(th.map((c) => c.entity).sort()).toEqual(['climate.bedroom', 'climate.living_virtual']);
    expect(th.find((c) => c.entity === 'climate.bedroom')!.name).toBe('Bedroom');
  });
  it('one cover per device and no groups, hidden or disabled covers', () => {
    const ids = coverIds(buildDashboard(home()));
    expect(ids.sort()).toEqual(['cover.bedroom', 'cover.kitchen', 'cover.living']);
  });
  it('small homes get one covers card with tubes named by area', () => {
    const cv = ofType(buildDashboard(home()), 'covers');
    expect(cv.length).toBe(1);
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
    expect(coverIds(cfg).length).toBe(3);
  });
  it('entities without registry entry are skipped safely', () => {
    const h = home(); h.states['cover.orphan'] = e('cover.orphan', 'open', {});
    expect(() => buildDashboard(h)).not.toThrow();
  });
  it('large homes split covers per area and stay fast', () => {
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
    expect(cv.length).toBe(3);
    expect(cv.map((c) => c.title).sort()).toEqual(['Bedroom', 'Kitchen', 'Living room']);
  });
  it('french titles', () => {
    const h = home(); h.language = 'fr';
    const cv = ofType(buildDashboard(h), 'covers');
    expect(cv[0].title).toBe('Volets');
  });
});
