import { describe, it, expect } from 'vitest';
import '../src/index';
import { home } from './fixtures/home';

const S: any = () => customElements.get('ll-strategy-dashboard-cyberdeck');

function hassFor(fail = false) {
  const h = home();
  const calls: string[] = [];
  return {
    calls,
    hass: {
      states: h.states, locale: { language: 'fr' },
      callWS: async (msg: any) => {
        calls.push(msg.type);
        if (fail) throw new Error('boom');
        if (msg.type === 'config/area_registry/list') return h.areas;
        if (msg.type === 'config/device_registry/list') return h.devices;
        if (msg.type === 'config/entity_registry/list') return h.entities;
        throw new Error('unexpected ' + msg.type);
      },
    },
  };
}

describe('dashboard strategy custom:cyberdeck', () => {
  it('is registered as ll-strategy-dashboard-cyberdeck', () => expect(S()).toBeDefined());
  it('generates views from the registries', async () => {
    const { hass, calls } = hassFor();
    const cfg = await S().generate({ type: 'custom:cyberdeck' }, hass);
    expect(calls.sort()).toEqual(['config/area_registry/list', 'config/device_registry/list', 'config/entity_registry/list']);
    expect(cfg.views[0].sections.length).toBe(3);
    expect(cfg.views[0].title).toBe('Maison');
  });
  it('passes exclude_entities through', async () => {
    const { hass } = hassFor();
    const cfg = await S().generate({ type: 'custom:cyberdeck', exclude_entities: ['cover.kitchen'] }, hass);
    expect(JSON.stringify(cfg)).not.toContain('cover.kitchen');
  });
  it('uses the frontend registries (available to non-admin users) without any WS call', async () => {
    const h = home();
    const calls: string[] = [];
    const hass = {
      states: h.states, locale: { language: 'en' },
      areas: Object.fromEntries(h.areas.map((a) => [a.area_id, a])),
      devices: Object.fromEntries(h.devices.map((d) => [d.id, d])),
      entities: Object.fromEntries(h.entities.filter((x) => !x.disabled_by).map((x) => [x.entity_id, { entity_id: x.entity_id, device_id: x.device_id, area_id: x.area_id, hidden: !!x.hidden_by, entity_category: x.entity_category }])),
      callWS: async (m: any) => { calls.push(m.type); throw new Error('not admin'); },
    };
    const cfg = await S().generate({ type: 'custom:cyberdeck' }, hass);
    expect(calls).toEqual([]);
    expect(cfg.views[0].sections.length).toBe(3);
    expect(JSON.stringify(cfg)).not.toContain('cover.hidden_one');
  });
  it('registry failure → explanatory markdown, no throw', async () => {
    const { hass } = hassFor(true);
    const cfg = await S().generate({ type: 'custom:cyberdeck' }, hass);
    const card = cfg.views[0].cards[0];
    expect(card.type).toBe('markdown');
    expect(card.content).toContain('boom');
  });
  it('registry failure message follows the user language', async () => {
    const { hass } = hassFor(true);
    const cfg = await S().generate({ type: 'custom:cyberdeck' }, hass);
    expect(cfg.views[0].cards[0].content).toContain('administrateur');
  });
  it('both branches use the same language fallback (hass.language when locale is missing)', async () => {
    const h = home();
    const hass = {
      states: h.states, language: 'fr',
      areas: Object.fromEntries(h.areas.map((a) => [a.area_id, a])),
      devices: Object.fromEntries(h.devices.map((d) => [d.id, d])),
      entities: Object.fromEntries(h.entities.filter((x) => !x.disabled_by).map((x) => [x.entity_id, { entity_id: x.entity_id, device_id: x.device_id, area_id: x.area_id, hidden: !!x.hidden_by, entity_category: x.entity_category }])),
      callWS: async () => { throw new Error('no'); },
    };
    const cfg = await S().generate({ type: 'custom:cyberdeck' }, hass);
    expect(cfg.views[0].title).toBe('Maison');
  });
});
