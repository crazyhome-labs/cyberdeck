import { LitElement, html, nothing } from 'lit';
import type { HomeAssistant } from '../../core/types';

const SCHEMA = [
  { name: 'entity', required: true, selector: { entity: { domain: 'climate' } } },
  { name: 'name', selector: { text: {} } },
  { name: 'temperature_sensor', selector: { entity: { domain: 'sensor', device_class: 'temperature' } } },
  { name: 'show_modes', selector: { boolean: {} } },
];

export class CyberdeckThermostatEditor extends LitElement {
  static properties = { hass: { attribute: false }, _config: { state: true } };
  hass?: HomeAssistant; private _config?: Record<string, unknown>;
  setConfig(config: Record<string, unknown>) { this._config = config; }
  private _changed(ev: CustomEvent) {
    this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: ev.detail.value }, bubbles: true, composed: true }));
  }
  render() {
    if (!this._config) return nothing;
    return html`<ha-form .hass=${this.hass} .data=${this._config} .schema=${SCHEMA}
      .computeLabel=${(s: { name: string }) => s.name.replace(/_/g, ' ')} @value-changed=${this._changed}></ha-form>`;
  }
}
