import type { HassEntity } from '../core/types';

export interface AreaEntry { area_id: string; name: string }
export interface DeviceEntry { id: string; area_id: string | null }
export interface EntityEntry {
  entity_id: string; device_id: string | null; area_id: string | null;
  hidden_by: string | null; disabled_by: string | null; entity_category: string | null;
}
export interface GenInput {
  areas: AreaEntry[]; devices: DeviceEntry[]; entities: EntityEntry[];
  states: Record<string, HassEntity>; language: string;
  options?: { exclude_entities?: string[] };
}
export type CardConfig = Record<string, any> & { type: string };
export interface LovelaceView { title: string; path: string; icon?: string; type?: string; max_columns?: number; sections?: Array<{ type: 'grid'; column_span?: number; cards: CardConfig[] }> }
export interface LovelaceConfig { title: string; views: LovelaceView[] }
