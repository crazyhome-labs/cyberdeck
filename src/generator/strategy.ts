import { buildDashboard } from './build';
import type { AreaEntry, DeviceEntry, EntityEntry, LovelaceConfig } from './types';

export interface StrategyConfig { type: string; exclude_entities?: string[] }

/** Dashboard strategy `custom:cyberdeck`: HA calls generate() each time the dashboard loads. */
export class CyberdeckDashboardStrategy extends HTMLElement {
  static async generate(config: StrategyConfig, hass: any): Promise<LovelaceConfig | { title: string; views: any[] }> {
    try {
      if (hass.entities && hass.devices && hass.areas) {
        // Frontend registries: available to every user, no admin rights needed.
        const areas: AreaEntry[] = Object.values(hass.areas as Record<string, any>).map((a) => ({ area_id: a.area_id, name: a.name }));
        const devices: DeviceEntry[] = Object.values(hass.devices as Record<string, any>).map((d) => ({ id: d.id, area_id: d.area_id ?? null }));
        const entities: EntityEntry[] = Object.values(hass.entities as Record<string, any>).map((e) => ({
          entity_id: e.entity_id, device_id: e.device_id ?? null, area_id: e.area_id ?? null,
          hidden_by: e.hidden ? 'user' : null, disabled_by: null, entity_category: e.entity_category ?? null,
        }));
        return buildDashboard({ areas, devices, entities, states: hass.states, language: hass.locale?.language ?? 'en', options: { exclude_entities: config.exclude_entities } });
      }
      const [areas, devices, entities] = await Promise.all([
        hass.callWS({ type: 'config/area_registry/list' }) as Promise<AreaEntry[]>,
        hass.callWS({ type: 'config/device_registry/list' }) as Promise<DeviceEntry[]>,
        hass.callWS({ type: 'config/entity_registry/list' }) as Promise<EntityEntry[]>,
      ]);
      return buildDashboard({
        areas, devices, entities, states: hass.states,
        language: hass.locale?.language ?? hass.language ?? 'en',
        options: { exclude_entities: config.exclude_entities },
      });
    } catch (err: any) {
      return { title: 'Cyberdeck', views: [{ title: 'Cyberdeck', path: 'home', cards: [{
        type: 'markdown',
        content: `## Cyberdeck\nThe dashboard could not be generated: \`${err?.message ?? err}\`.\n\nReading the area, device and entity registries needs an administrator account.`,
      }] }] };
    }
  }
}
