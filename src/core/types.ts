export interface HassEntity {
  entity_id: string;
  state: string;
  attributes: Record<string, any>;
  last_changed: string;
  last_updated: string;
}
export interface HomeAssistant {
  states: Record<string, HassEntity>;
  locale?: { language?: string };
  language?: string;
  callService: (domain: string, service: string, data?: Record<string, unknown>) => Promise<unknown>;
}
export const UNAVAILABLE = ['unavailable', 'unknown'];
export const isUnavailable = (e?: HassEntity) => !e || UNAVAILABLE.includes(e.state);
