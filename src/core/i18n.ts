import en from '../i18n/en.json';
import fr from '../i18n/fr.json';
import type { HomeAssistant } from './types';
const LANGS: Record<string, any> = { en, fr };
const lookup = (obj: any, key: string): string | undefined => {
  const v = key.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), obj);
  return typeof v === 'string' ? v : undefined;
};
export function t(hass: HomeAssistant | undefined, key: string): string {
  const lang = (hass?.locale?.language || hass?.language || 'en').split('-')[0];
  return lookup(LANGS[lang], key) ?? lookup(en, key) ?? key;
}
