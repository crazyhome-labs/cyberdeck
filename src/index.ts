import { CyberdeckThermostat } from './cards/thermostat/card';
import { CyberdeckThermostatEditor } from './cards/thermostat/editor';

declare global { interface Window { customCards?: Array<Record<string, unknown>> } }

const define = (name: string, cls: CustomElementConstructor) => { if (!customElements.get(name)) customElements.define(name, cls); };
const card = (type: string, name: string, description: string) => {
  window.customCards = window.customCards || [];
  if (!window.customCards.some((c) => c.type === type)) window.customCards.push({ type, name, description, preview: true });
};

window.customCards = window.customCards || [];
define('cyberdeck-thermostat', CyberdeckThermostat);
define('cyberdeck-thermostat-editor', CyberdeckThermostatEditor);
card('cyberdeck-thermostat', 'Cyberdeck Thermostat', 'Neon HUD thermostat with gauge, modes and boost');
