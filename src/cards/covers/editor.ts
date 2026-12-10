import { LitElement, html, nothing } from 'lit';
import type { HomeAssistant } from '../../core/types';

const SCHEMA = [
  { name: 'title', selector: { text: {} } },
  { name: 'entities', required: true, selector: { entity: { domain: 'cover', multiple: true } } },
  { name: 'show_group_buttons', selector: { boolean: {} } },
  { name: 'confirm_close_all', selector: { boolean: {} } },
];

export class CyberdeckCoversEditor extends LitElement {
  static properties = { hass: { attribute: false }, _config: { state: true } };
  hass?: HomeAssistant; private _config?: Record<string, any>;
  setConfig(config: Record<string, any>) { this._config = config; }
  private _data() {
    const ents = (this._config?.entities ?? []).map((x: any) => (typeof x === 'string' ? x : x.entity));
    return { ...this._config, entities: ents };
  }
  private _changed(ev: CustomEvent) {
    const v = { ...ev.detail.value };
    const named = new Map((this._config?.entities ?? []).filter((x: any) => typeof x !== 'string').map((x: any) => [x.entity, x]));
    v.entities = (v.entities ?? []).map((id: string) => named.get(id) ?? id);
    this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: v }, bubbles: true, composed: true }));
  }
  render() {
    if (!this._config) return nothing;
    return html`<ha-form .hass=${this.hass} .data=${this._data()} .schema=${SCHEMA}
      .computeLabel=${(s: { name: string }) => s.name.replace(/_/g, ' ')} @value-changed=${this._changed}></ha-form>`;
  }
}
