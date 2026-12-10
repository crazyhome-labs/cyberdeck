import { CyberdeckThermostat } from './cards/thermostat/card';
import { CyberdeckThermostatEditor } from './cards/thermostat/editor';
import { CyberdeckCovers } from './cards/covers/card';
import { CyberdeckCoversEditor } from './cards/covers/editor';
import { CyberdeckEnergy } from './cards/energy/card';
import { CyberdeckEnergyEditor } from './cards/energy/editor';
import { CyberdeckDashboardStrategy } from './generator/strategy';
import { CyberdeckSetup } from './cards/setup/card';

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
define('cyberdeck-covers', CyberdeckCovers);
define('cyberdeck-covers-editor', CyberdeckCoversEditor);
card('cyberdeck-covers', 'Cyberdeck Covers', 'Neon tubes for your covers with group controls');
define('cyberdeck-energy', CyberdeckEnergy);
define('cyberdeck-energy-editor', CyberdeckEnergyEditor);
card('cyberdeck-energy', 'Cyberdeck Energy', 'Solar / grid / home flows with self-sufficiency');
define('ll-strategy-dashboard-cyberdeck', CyberdeckDashboardStrategy);
define('cyberdeck-setup', CyberdeckSetup);
card('cyberdeck-setup', 'Cyberdeck Setup', 'One click: build a complete Cyberdeck dashboard from your home');
