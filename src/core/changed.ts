import type { HomeAssistant } from './types';
export function entitiesChanged(oldHass: HomeAssistant | undefined, newHass: HomeAssistant, ids: string[]): boolean {
  if (!oldHass) return true;
  return ids.some((id) => oldHass.states[id] !== newHass.states[id]);
}
