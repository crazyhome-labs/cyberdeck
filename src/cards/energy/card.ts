import { LitElement, html, svg, css, nothing, type PropertyValues } from 'lit';
import type { HomeAssistant } from '../../core/types';
import { entitiesChanged } from '../../core/changed';
import { toWatts, formatPower } from '../../core/units';
import { t } from '../../core/i18n';
import { isPro } from '../../core/license';
import { cardShell } from '../../core/styles';

export interface EnergyConfig {
  type?: string; title?: string; solar_power?: string; grid_power: string; home_power?: string;
  grid_export_negative?: boolean; animate?: boolean;
  battery_power?: string; battery_soc?: string; ev_power?: string; tariff_entity?: string;
}
const PRO_KEYS: Array<keyof EnergyConfig> = ['battery_power', 'battery_soc', 'ev_power', 'tariff_entity'];
const C = { solar: '#fbbf24', grid: '#60a5fa', export: '#6ee7a8', home: '#a5b4fc' };

export function computeFlows(solarW: number | null, gridRaw: number | null, homeW: number | null, exportNegative: boolean) {
  const grid = gridRaw === null ? null : exportNegative ? gridRaw : -gridRaw;
  const solar = solarW ?? 0;
  const home = homeW ?? Math.max(0, solar + (grid ?? 0));
  const self = grid === null ? null : home > 0 ? Math.max(0, Math.min(100, ((home - Math.max(grid ?? 0, 0)) / home) * 100)) : 0;
  const dir = grid === null || Math.abs(grid) < 1 ? 'none' : grid > 0 ? 'import' : 'export';
  return { grid, solar, home, self, dir };
}

/** Animation period of a flow: more power, faster dots (0.6 s to 2.4 s). */
const dur = (w: number) => Math.max(0.6, Math.min(2.4, 2.4 - Math.log10(Math.max(w, 1)) * 0.5)).toFixed(2);

export class CyberdeckEnergy extends LitElement {
  static properties = { hass: { attribute: false }, _config: { state: true } };
  hass?: HomeAssistant;
  private _config?: EnergyConfig;

  static getStubConfig(hass: HomeAssistant) {
    const power = Object.entries(hass.states).filter(([, s]) => ['W', 'kW'].includes(s.attributes?.unit_of_measurement)).map(([k]) => k);
    return { grid_power: power.find((k) => /grid|reseau|linky/i.test(k)) ?? power[0] ?? 'sensor.grid_power', solar_power: power.find((k) => /solar|pv|solaire/i.test(k)) };
  }
  static getConfigElement() { return document.createElement('cyberdeck-energy-editor'); }

  setConfig(config: EnergyConfig) {
    if (!config?.grid_power) throw new Error('cyberdeck-energy: "grid_power" is required');
    this._config = { grid_export_negative: true, animate: true, ...config };
  }
  getCardSize() { return 4; }

  private _ids(): string[] {
    const c = this._config!;
    return [c.solar_power, c.grid_power, c.home_power].filter((x): x is string => !!x);
  }
  protected shouldUpdate(changed: PropertyValues): boolean {
    if (!changed.has('hass')) return changed.size > 0;
    if (changed.size > 1) return true;
    return !!this.hass && entitiesChanged(changed.get('hass') as HomeAssistant | undefined, this.hass, this._ids());
  }

  private _more(id?: string) {
    if (id) this.dispatchEvent(new CustomEvent('hass-more-info', { detail: { entityId: id }, bubbles: true, composed: true }));
  }

  private _node(cls: string, x: number, y: number, label: string, value: string, color: string, id?: string, ring?: number) {
    const r = 34, circ = 2 * Math.PI * r;
    return svg`<g class="node ${cls}" transform="translate(${x} ${y})" @click=${() => this._more(id)}>
      <circle r=${r} class="disc" stroke=${color} />
      ${ring !== undefined ? svg`<circle r=${r} class="ring" stroke=${C.export}
        stroke-dasharray=${`${((ring / 100) * circ).toFixed(1)} ${circ.toFixed(1)}`} transform="rotate(-90)" />` : nothing}
      <text class="lbl" y="-6" text-anchor="middle">${label}</text>
      <text class="val" y="12" text-anchor="middle" fill=${color}>${value}</text>
    </g>`;
  }

  render() {
    const c = this._config; if (!c || !this.hass) return nothing;
    const s = this.hass.states;
    const solarW = c.solar_power ? toWatts(s[c.solar_power]) : null;
    const gridW = toWatts(s[c.grid_power]);
    const homeW = c.home_power ? toWatts(s[c.home_power]) : null;
    const f = computeFlows(solarW, gridW, homeW, c.grid_export_negative !== false);
    const proAsked = PRO_KEYS.some((k) => !!c[k]);
    const gridColor = f.dir === 'export' ? C.export : C.grid;
    const solarOn = f.solar > 1;
    return html`<ha-card>
      <div class="head"><div class="name">${c.title ?? ''}</div>
        ${proAsked && !isPro() ? html`<span class="pro-chip" title="Battery / EV / tariff need Cyberdeck Pro">${t(this.hass, 'energy.pro')}</span>` : nothing}
      </div>
      <svg viewBox="0 0 400 260" class=${c.animate !== false ? 'animate' : ''}>
        ${c.solar_power ? svg`<path class="flow solar ${solarOn ? 'on' : ''}" d="M 200 84 L 316 166" stroke=${C.solar} style=${`--dur:${dur(f.solar)}s`} />` : nothing}
        <path class="flow grid ${f.dir !== 'none' ? 'on' : ''}" data-dir=${f.dir}
          d=${f.dir === 'export' ? 'M 306 190 L 94 190' : 'M 94 190 L 306 190'} stroke=${gridColor} style=${`--dur:${dur(Math.abs(f.grid ?? 0))}s`} />
        ${c.solar_power ? this._node('solar', 200, 50, t(this.hass, 'energy.solar'), solarW === null ? '—' : formatPower(solarW), C.solar, c.solar_power) : nothing}
        ${this._node('grid', 60, 190, t(this.hass, f.dir === 'export' ? 'energy.export' : 'energy.grid'), f.grid === null ? '—' : formatPower(f.dir === 'export' ? Math.abs(f.grid) : f.grid), gridColor, c.grid_power)}
        ${this._node('home', 340, 190, t(this.hass, 'energy.home'), formatPower(f.home), C.home, c.home_power, f.self ?? undefined)}
      </svg>
      <div class="self">${f.self === null ? '—' : `${Math.round(f.self)}%`} ${t(this.hass, 'energy.self')}</div>
    </ha-card>`;
  }

  static styles = [cardShell, css`
    .head { display: flex; justify-content: space-between; align-items: center; min-height: 14px; }
    svg { width: 100%; display: block; }
    .disc { fill: rgba(12,17,28,.95); stroke-width: 1.5; }
    .ring { fill: none; stroke-width: 3; stroke-linecap: round; transition: stroke-dasharray .8s; }
    .lbl { fill: #8d9bb3; font-size: 12px; letter-spacing: 1.2px; }
    .val { font-size: 15px; font-weight: 300; }
    .node { cursor: pointer; }
    .flow { fill: none; stroke-width: 2; opacity: .12; stroke-linecap: round; }
    .flow.on { opacity: .9; stroke-dasharray: 0.1 12; stroke-width: 4; }
    svg.animate .flow.on { animation: dash var(--dur, 1.6s) linear infinite; }
    @keyframes dash { to { stroke-dashoffset: -24.2; } }
    .self { text-align: center; font-size: 12px; letter-spacing: 1px; color: #6ee7a8; margin-top: -4px; }
    .pro-chip { font-size: 10px; padding: 2px 6px; border-radius: 6px; border: 1px solid #c084fc; color: #d8b4fe; }
  `];
}
