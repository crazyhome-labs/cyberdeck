import type { HassEntity, HomeAssistant } from '../../src/core/types';

export const e = (entity_id: string, state: string, attributes: Record<string, any> = {}): HassEntity =>
  ({ entity_id, state, attributes, last_changed: '2026-01-01T00:00:00Z', last_updated: '2026-01-01T00:00:00Z' });

export interface MockHass extends HomeAssistant { calls: Array<[string, string, any]> }

export function mockHass(entities: HassEntity[], language = 'en'): MockHass {
  const calls: Array<[string, string, any]> = [];
  return {
    states: Object.fromEntries(entities.map((x) => [x.entity_id, x])),
    locale: { language },
    calls,
    callService: async (d, s, data) => { calls.push([d, s, data]); },
  };
}

export function withState(h: MockHass, ent: HassEntity): MockHass {
  return { ...h, states: { ...h.states, [ent.entity_id]: ent } };
}

export const climateLiving = (over: Record<string, any> = {}, state = 'heat') => e('climate.living_room', state, {
  current_temperature: 20.5, temperature: 22, min_temp: 7, max_temp: 35,
  hvac_modes: ['off', 'heat', 'cool'], preset_modes: ['comfort', 'eco', 'boost'], preset_mode: 'comfort', friendly_name: 'Living room', ...over,
});

export const covers = () => [
  e('cover.kitchen', 'open', { current_position: 100, supported_features: 15, friendly_name: 'Kitchen' }),
  e('cover.office', 'open', { current_position: 40, supported_features: 15, friendly_name: 'Office' }),
  e('cover.bedroom', 'closed', { current_position: 0, supported_features: 15, friendly_name: 'Bedroom' }),
  e('cover.garage', 'closed', { supported_features: 3, friendly_name: 'Garage' }),
];

export const energy = (solarW = '3000', gridKW = '-1.2', home?: string) => [
  e('sensor.solar_power', solarW, { unit_of_measurement: 'W' }),
  e('sensor.grid_power', gridKW, { unit_of_measurement: 'kW' }),
  ...(home ? [e('sensor.home_power', home, { unit_of_measurement: 'W' })] : []),
  e('sensor.unrelated', '1'),
];

export async function mount<T extends HTMLElement>(tag: string, config: any, hass: HomeAssistant): Promise<T & { updateComplete: Promise<boolean> }> {
  const el = document.createElement(tag) as any;
  el.setConfig(config);
  el.hass = hass;
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
}
export const sr = (el: HTMLElement) => el.shadowRoot!;
