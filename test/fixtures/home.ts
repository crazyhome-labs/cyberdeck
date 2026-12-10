import type { GenInput, EntityEntry } from '../../src/generator/types';
import { e } from './hass';

const ent = (entity_id: string, device_id: string | null, area_id: string | null = null, extra: Partial<EntityEntry> = {}): EntityEntry =>
  ({ entity_id, device_id, area_id, hidden_by: null, disabled_by: null, entity_category: null, ...extra });

/** A fictional home: 3 areas, duplicates, groups, hidden and diagnostic entities. */
export function home(): GenInput {
  const climate = (id: string, presets: string[]) => e(id, 'heat', { current_temperature: 20, temperature: 21, hvac_modes: ['off', 'heat'], preset_modes: presets, friendly_name: id });
  const cover = (id: string, extra: Record<string, any> = {}) => e(id, 'closed', { current_position: 0, supported_features: 15, friendly_name: id, ...extra });
  const states = [
    climate('climate.living_unit', ['eco']),
    { ...climate('climate.living_virtual', ['eco', 'comfort', 'boost', 'frost']), attributes: { ...climate('x', ['eco', 'comfort', 'boost', 'frost']).attributes, friendly_name: 'Living virtual', wrapper: { underlying_entities: ['climate.living_unit'] } } },
    climate('climate.bedroom', ['eco', 'comfort']),
    cover('cover.living'), cover('cover.living_slow'),
    cover('cover.bedroom'), cover('cover.kitchen'),
    cover('cover.all_covers', { entity_id: ['cover.living', 'cover.bedroom'] }),
    cover('cover.hidden_one'), cover('cover.disabled_one'),
    cover('cover.gate', { device_class: 'gate' }), e('cover.template_all', 'unknown', { device_class: 'shutter' }),
    e('sensor.bedroom_heater_consumption', '900', { unit_of_measurement: 'W', device_class: 'power', friendly_name: 'Bedroom heater consumption' }),
    e('sensor.grid_power', '1.2', { unit_of_measurement: 'kW', device_class: 'power', friendly_name: 'Grid power' }),
    e('sensor.solar_production', '300', { unit_of_measurement: 'W', device_class: 'power', friendly_name: 'Solar production' }),
    e('sensor.house_consumption', '1500', { unit_of_measurement: 'W', device_class: 'power', friendly_name: 'House consumption' }),
    e('sensor.fridge_power', '80', { unit_of_measurement: 'W', device_class: 'power', friendly_name: 'Fridge' }),
    e('sensor.wifi_signal', '-60', { unit_of_measurement: 'dBm', friendly_name: 'Wifi' }),
  ];
  return {
    language: 'en',
    areas: [{ area_id: 'living', name: 'Living room' }, { area_id: 'bedroom', name: 'Bedroom' }, { area_id: 'kitchen', name: 'Kitchen' }],
    devices: [
      { id: 'd_living_unit', area_id: 'living' }, { id: 'd_living_virtual', area_id: null }, { id: 'd_bedroom_clim', area_id: 'bedroom' },
      { id: 'd_living_cover', area_id: 'living' }, { id: 'd_bedroom_cover', area_id: 'bedroom' }, { id: 'd_kitchen_cover', area_id: 'kitchen' },
      { id: 'd_meter', area_id: null },
    ],
    entities: [
      ent('climate.living_unit', 'd_living_unit'),
      ent('climate.living_virtual', 'd_living_virtual', 'living'),
      ent('climate.bedroom', 'd_bedroom_clim'),
      ent('cover.living', 'd_living_cover'), ent('cover.living_slow', 'd_living_cover'),
      ent('cover.bedroom', 'd_bedroom_cover'), ent('cover.kitchen', 'd_kitchen_cover'),
      ent('cover.all_covers', null),
      ent('cover.hidden_one', null, 'kitchen', { hidden_by: 'user' }),
      ent('cover.disabled_one', null, 'kitchen', { disabled_by: 'user' }),
      ent('sensor.grid_power', 'd_meter'), ent('sensor.solar_production', 'd_meter'), ent('sensor.house_consumption', 'd_meter'),
      ent('sensor.fridge_power', null, 'kitchen'),
      ent('cover.gate', null, null), ent('cover.template_all', null, null),
      ent('sensor.bedroom_heater_consumption', null, 'bedroom'),
      ent('sensor.wifi_signal', 'd_meter', null, { entity_category: 'diagnostic' }),
    ],
    states: Object.fromEntries(states.map((s) => [s.entity_id, s])),
  };
}
