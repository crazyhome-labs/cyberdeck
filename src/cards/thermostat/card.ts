import { LitElement, html, svg, css, nothing, type PropertyValues } from 'lit';
import type { HomeAssistant, HassEntity } from '../../core/types';
import { isUnavailable } from '../../core/types';
import { entitiesChanged } from '../../core/changed';
import { tempColor } from '../../core/colors';
import { valueToAngle, arcPath } from '../../core/geometry';
import { t } from '../../core/i18n';
import { cardShell, neonButton } from '../../core/styles';
import { mdiFire, mdiSnowflake, mdiPower, mdiRocketLaunch, mdiMinus, mdiPlus } from '@mdi/js';

export interface ThermostatConfig {
  type?: string; entity: string; name?: string; temperature_sensor?: string;
  show_modes?: boolean; boost_return_preset?: string; compact?: boolean;
}

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const fmt = (n: number) => (Math.round(n * 10) / 10).toString();
const MODE_ICONS: Record<string, string> = { heat: mdiFire, cool: mdiSnowflake, off: mdiPower };
const icon = (d: string) => svg`<svg viewBox="0 0 24 24" class="ic"><path d=${d} /></svg>`;

export class CyberdeckThermostat extends LitElement {
  static properties = { hass: { attribute: false }, _config: { state: true }, _pending: { state: true } };
  hass?: HomeAssistant;
  private _config?: ThermostatConfig;
  /** Target shown while taps are being collected; sent once the user pauses. */
  private _pending: number | null = null;
  private _timer?: ReturnType<typeof setTimeout>;

  static getStubConfig(hass: HomeAssistant) {
    const id = Object.keys(hass.states).find((k) => k.startsWith('climate.'));
    return { entity: id ?? 'climate.example' };
  }
  static getConfigElement() { return document.createElement('cyberdeck-thermostat-editor'); }

  setConfig(config: ThermostatConfig) {
    if (!config?.entity || !config.entity.startsWith('climate.')) throw new Error('cyberdeck-thermostat: "entity" must be a climate entity');
    this._config = { show_modes: true, boost_return_preset: 'comfort', ...config };
  }
  getCardSize() { return 4; }

  private _ids(): string[] {
    const c = this._config; if (!c) return [];
    return c.temperature_sensor ? [c.entity, c.temperature_sensor] : [c.entity];
  }

  protected shouldUpdate(changed: PropertyValues): boolean {
    if (!changed.has('hass')) return changed.size > 0;
    if (changed.size > 1) return true;
    return !!this.hass && entitiesChanged(changed.get('hass') as HomeAssistant | undefined, this.hass, this._ids());
  }

  private _call(service: string, data: Record<string, unknown>) {
    this.hass?.callService('climate', service, { entity_id: this._config!.entity, ...data });
  }

  /** One tap = one step; a burst of taps is sent as a single set_temperature after 700 ms. */
  private _step(dir: 1 | -1, base: number, step: number, min: number, max: number) {
    const from = this._pending ?? base;
    const next = Math.min(max, Math.max(min, Math.round((from + dir * step) / step) * step));
    this._pending = Math.round(next * 10) / 10;
    clearTimeout(this._timer);
    this._timer = setTimeout(() => {
      const v = this._pending; this._pending = null;
      if (v !== null) this._call('set_temperature', { temperature: v });
    }, 700);
  }

  disconnectedCallback() { super.disconnectedCallback(); clearTimeout(this._timer); }

  private _label(st: HassEntity, current: number | null, target: number | null): string {
    const mode = st.state;
    const tgt = target !== null ? ` ${fmt(target)}°` : '';
    if (mode === 'off') return t(this.hass, 'state.off');
    const action = st.attributes.hvac_action;
    if (typeof action === 'string' && action !== '') {
      // The integration knows best: trust hvac_action when it reports one.
      // ...unless it contradicts the room by 1° or more (some units report "heating" whenever mode is heat).
      const plausible = (sign: number) => current === null || target === null || sign * (target - current) > -1;
      if (action === 'heating' && plausible(1)) return t(this.hass, 'state.heating') + tgt;
      if (action === 'cooling' && plausible(-1)) return t(this.hass, 'state.cooling') + tgt;
    } else {
      // Fallback guess for integrations without hvac_action.
      if (mode === 'heat' && current !== null && target !== null && current < target) return t(this.hass, 'state.heating') + tgt;
      if (mode === 'cool' && current !== null && target !== null && current > target) return t(this.hass, 'state.cooling') + tgt;
    }
    const preset = st.attributes.preset_mode;
    if (preset && preset !== 'none') return String(preset).toUpperCase() + tgt;
    return t(this.hass, 'state.idle') + tgt;
  }

  render() {
    const c = this._config; if (!c || !this.hass) return nothing;
    const st = this.hass.states[c.entity];
    const name = c.name ?? st?.attributes.friendly_name ?? c.entity;
    if (isUnavailable(st)) {
      return html`<ha-card><div class="name">${name}</div><div class="unavail muted">${t(this.hass, 'state.unavailable')}</div></ha-card>`;
    }
    const a = st!.attributes;
    const sensor = c.temperature_sensor ? num(this.hass.states[c.temperature_sensor]?.state) : null;
    const current = sensor ?? num(a.current_temperature);
    const realTarget = num(a.temperature);
    const target = this._pending ?? realTarget;
    const step = num(a.target_temp_step) ?? 0.5;
    let min = num(a.min_temp) ?? 7, max = num(a.max_temp) ?? 35;
    if (!(max > min)) { min = 7; max = 35; }
    const color = tempColor(current, target, st!.state);
    const a0 = valueToAngle(min, min, max), a1 = valueToAngle(max, min, max);
    const av = current !== null ? valueToAngle(current, min, max) : a0;
    const at = target !== null ? valueToAngle(target, min, max) : null;
    const cx = 70, cy = 66, r = 52;
    const modes: string[] = (Array.isArray(a.hvac_modes) ? a.hvac_modes : []).filter((m: string) => ['heat', 'cool', 'off'].includes(m));
    const presets: string[] = Array.isArray(a.preset_modes) ? a.preset_modes : [];
    const boost = presets.includes('boost');
    const inBoost = a.preset_mode === 'boost';

    const label = this._label(st!, current, target);
    const heating = label.startsWith(t(this.hass, 'state.heating'));
    const cooling = label.startsWith(t(this.hass, 'state.cooling'));
    const cls = [c.compact ? 'compact' : '', heating ? 'heating' : '', cooling ? 'cooling' : ''].filter(Boolean).join(' ');
    return html`<ha-card class=${cls} style=${`--cd-accent:${color}`}>
      <div class="name">${name}</div>
      <div class="body">
        <svg viewBox="0 0 140 120" class="gauge">
          <path class="track" d=${arcPath(cx, cy, r, a0, a1)} />
          ${current !== null ? svg`<path class="halo" d=${arcPath(cx, cy, r, a0, Math.max(av, a0 + 0.001))} stroke=${color} />
            <path class="value" pathLength="1" d=${arcPath(cx, cy, r, a0, Math.max(av, a0 + 0.001))} stroke=${color} />` : svg`<path class="value" d="" />`}
          ${at !== null ? svg`<circle class="tick" cx=${(cx + r * Math.cos(at)).toFixed(2)} cy=${(cy + r * Math.sin(at)).toFixed(2)} r="4" />` : nothing}
          <text class="temp" x="70" y="72" text-anchor="middle" fill=${color}>${current !== null ? fmt(current) : '—'}<tspan class="unit">°</tspan></text>
        </svg>
        <div class="setrow">
          ${realTarget !== null && st!.state !== 'off' ? html`<button class="nb adj" data-action="temp_down" aria-label=${t(this.hass, 'action.temp_down')} title=${t(this.hass, 'action.temp_down')}
              ?disabled=${target! <= min} @click=${() => this._step(-1, realTarget, step, min, max)}>${icon(mdiMinus)}</button>` : nothing}
          <div class="label ${this._pending !== null ? 'pending' : ''}" style="color:${color}">${label}</div>
          ${realTarget !== null && st!.state !== 'off' ? html`<button class="nb adj" data-action="temp_up" aria-label=${t(this.hass, 'action.temp_up')} title=${t(this.hass, 'action.temp_up')}
              ?disabled=${target! >= max} @click=${() => this._step(1, realTarget, step, min, max)}>${icon(mdiPlus)}</button>` : nothing}
        </div>
      </div>
      ${c.show_modes !== false || boost ? html`<div class="btns">
        ${c.show_modes !== false ? modes.map((m) => html`<button class="nb" data-action=${m} ?active=${st!.state === m}
            aria-label=${t(this.hass, 'action.' + m)} title=${t(this.hass, 'action.' + m)} @click=${() => this._call('set_hvac_mode', { hvac_mode: m })}>${icon(MODE_ICONS[m])}</button>`) : nothing}
        ${boost ? html`<button class="nb boost" data-action="boost" ?active=${inBoost} aria-label=${t(this.hass, 'action.boost')} title=${t(this.hass, 'action.boost')}
            @click=${() => this._call('set_preset_mode', { preset_mode: inBoost ? (presets.includes(c.boost_return_preset!) ? c.boost_return_preset : presets.find((p) => p !== 'boost')) : 'boost' })}>${icon(mdiRocketLaunch)}</button>` : nothing}
      </div>` : nothing}
    </ha-card>`;
  }

  static styles = [cardShell, neonButton, css`
    .body { display: flex; flex-direction: column; align-items: center; }
    .gauge { width: 100%; max-width: 190px; }
    .track { fill: none; stroke: rgba(255,255,255,.06); stroke-width: 7; stroke-linecap: round; }
    .value { fill: none; stroke-width: 7; stroke-linecap: round; stroke-dasharray: 1 1; animation: draw 1s cubic-bezier(.2,.8,.2,1) both; }
    .halo { fill: none; stroke-width: 16; stroke-linecap: round; opacity: .12; }
    .heating .halo, .cooling .halo { animation: breathe 2.6s ease-in-out infinite; }
    @keyframes draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
    @keyframes breathe { 0%, 100% { opacity: .08; } 50% { opacity: .38; } }
    .tick { fill: #fff; stroke: #0c111c; stroke-width: 2.5; }
    .temp { font-size: 32px; font-weight: 200; letter-spacing: -0.5px; }
    .unit { font-size: 15px; font-weight: 300; }
    .setrow { display: flex; align-items: center; justify-content: center; gap: 10px; margin-top: -6px; }
    .label { font-size: 12px; letter-spacing: 1.8px; font-weight: 500; opacity: .9; min-width: 7em; text-align: center; }
    .label.pending { opacity: 1; text-shadow: 0 0 10px currentColor; }
    .nb.adj { border-radius: 50%; min-width: 40px; min-height: 40px; padding: 0; }
    .btns { display: flex; justify-content: center; gap: 6px; margin-top: 10px; }
    .boost[active] { --cd-accent: #c084fc; }
    .ic { width: 18px; height: 18px; fill: currentColor; display: block; margin: auto; }
    .boost .ic { fill: #c9a4ff; }
    .compact .gauge { max-width: 128px; }
    .compact .btns { margin-top: 6px; gap: 4px; }
    .compact .nb { min-width: 40px; min-height: 40px; padding: 4px 6px; }
    .unavail { padding: 24px 0; text-align: center; }
  `];
}
