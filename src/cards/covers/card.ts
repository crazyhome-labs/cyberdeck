import { LitElement, html, svg, css, nothing, type PropertyValues } from 'lit';
import type { HomeAssistant, HassEntity } from '../../core/types';
import { isUnavailable } from '../../core/types';
import { entitiesChanged } from '../../core/changed';
import { coverColor, coverPosition } from '../../core/colors';
import { t } from '../../core/i18n';
import { cardShell, neonButton } from '../../core/styles';

type EntityConf = string | { entity: string; name?: string };
export interface CoversConfig {
  type?: string; title?: string; entities: EntityConf[];
  show_group_buttons?: boolean; confirm_close_all?: boolean;
}
const STOP = 8;

export class CyberdeckCovers extends LitElement {
  static properties = { hass: { attribute: false }, _config: { state: true } };
  hass?: HomeAssistant;
  private _config?: CoversConfig;
  private _items: Array<{ entity: string; name?: string }> = [];

  static getStubConfig(hass: HomeAssistant) {
    return { entities: Object.keys(hass.states).filter((k) => k.startsWith('cover.')).slice(0, 6) };
  }
  static getConfigElement() { return document.createElement('cyberdeck-covers-editor'); }

  setConfig(config: CoversConfig) {
    if (!Array.isArray(config?.entities) || config.entities.length === 0) throw new Error('cyberdeck-covers: "entities" must list at least one cover');
    this._items = config.entities.map((x) => (typeof x === 'string' ? { entity: x } : x));
    if (this._items.some((i) => !i?.entity?.startsWith('cover.'))) throw new Error('cyberdeck-covers: every entity must be a cover');
    this._config = { show_group_buttons: true, confirm_close_all: true, ...config };
  }
  getCardSize() { return 4; }

  protected shouldUpdate(changed: PropertyValues): boolean {
    if (!changed.has('hass')) return changed.size > 0;
    if (changed.size > 1) return true;
    return !!this.hass && entitiesChanged(changed.get('hass') as HomeAssistant | undefined, this.hass, this._items.map((i) => i.entity));
  }

  private _svc(service: string, entity_id: string | string[]) { this.hass?.callService('cover', service, { entity_id }); }

  private _all(service: 'open_cover' | 'close_cover') {
    const ids = this._items.map((i) => i.entity).filter((id) => !isUnavailable(this.hass?.states[id]));
    if (!ids.length) return;
    if (service === 'close_cover' && this._config!.confirm_close_all && !window.confirm(t(this.hass, 'action.confirm_close_all'))) return;
    this._svc(service, ids);
  }

  private _press?: { id: string; pointerId: number; timer: number; long: boolean };

  private _down(ev: PointerEvent, id: string) {
    if (ev.button !== 0) return;
    this._cancel();
    const press = { id, pointerId: ev.pointerId, long: false, timer: 0 };
    press.timer = window.setTimeout(() => {
      press.long = true;
      this.dispatchEvent(new CustomEvent('hass-more-info', { detail: { entityId: id }, bubbles: true, composed: true }));
    }, 500);
    this._press = press;
  }
  private _up(ev: PointerEvent, id: string, avail: boolean) {
    const p = this._press;
    this._cancel();
    if (!p || ev.button !== 0 || p.id !== id || p.pointerId !== ev.pointerId || p.long) return;
    if (avail) this._svc('toggle', id);
  }
  private _cancel() {
    if (this._press) clearTimeout(this._press.timer);
    this._press = undefined;
  }

  private _status(st: HassEntity, pos: number): string {
    if (st.state === 'opening' || st.state === 'closing') return t(this.hass, 'state.moving');
    if (pos >= 100) return t(this.hass, 'state.open');
    if (pos <= 0) return t(this.hass, 'state.closed');
    return t(this.hass, 'state.partial');
  }

  private _tube(item: { entity: string; name?: string }) {
    const st = this.hass!.states[item.entity];
    const name = item.name ?? st?.attributes.friendly_name ?? item.entity;
    const unavail = isUnavailable(st);
    const pos = unavail ? 0 : coverPosition(st!);
    const color = unavail ? '#5b6b78' : coverColor(pos, st!.state);
    const h = Math.round((pos / 100) * 96);
    const stop = !unavail && ((Number(st!.attributes.supported_features) || 0) & STOP) !== 0;
    const moving = !unavail && (st!.state === 'opening' || st!.state === 'closing');
    return html`<div class="tube ${unavail ? 'unavailable' : ''} ${moving ? 'moving' : ''}" data-entity=${item.entity} style=${`--cd-accent:${color}`}>
      <div class="tname">${name}</div>
      <div class="mid">
      <svg viewBox="0 0 40 104" class="glass"
        @pointerdown=${(ev: PointerEvent) => this._down(ev, item.entity)} @pointerup=${(ev: PointerEvent) => this._up(ev, item.entity, !unavail)}
        @pointercancel=${() => this._cancel()} @pointerleave=${() => this._cancel()}
        @contextmenu=${(ev: Event) => ev.preventDefault()}>
        <rect x="6" y="2" width="28" height="100" rx="9" class="shell" />
        <rect class="fill" x="8" y=${100 - h} width="24" height=${h} rx="7" fill=${color} style=${`y:${100 - h}px;height:${h}px`} />
        ${moving ? svg`<rect class="shimmer" x="10" y="4" width="20" height="8" rx="4" />` : nothing}
      </svg>
      <div class="row">
        <button class="nb" data-action="open" aria-label=${`${t(this.hass, 'action.open')} ${name}`} ?disabled=${unavail} @click=${() => this._svc('open_cover', item.entity)}>▲</button>
        ${stop ? html`<button class="nb" data-action="stop" aria-label=${`${t(this.hass, 'action.stop')} ${name}`} @click=${() => this._svc('stop_cover', item.entity)}>■</button>` : nothing}
        <button class="nb" data-action="close" aria-label=${`${t(this.hass, 'action.close')} ${name}`} ?disabled=${unavail} @click=${() => this._svc('close_cover', item.entity)}>▼</button>
      </div>
      </div>
      <div class="pct" style=${`color:${color}`}>${unavail ? '—' : `${pos}%`}</div>
      <div class="st">${unavail ? t(this.hass, 'state.unavailable') : this._status(st!, pos)}</div>
    </div>`;
  }

  render() {
    const c = this._config; if (!c || !this.hass) return nothing;
    const total = this._items.length;
    const open = this._items.filter((i) => { const s = this.hass!.states[i.entity]; return !isUnavailable(s) && coverPosition(s!) > 0; }).length;
    return html`<ha-card>
      <div class="head">
        <div class="name">${c.title ?? ''}</div>
        <div class="count ${open ? 'on' : ''}">${open ? html`${open} / ${total} <span class="unit">${t(this.hass, 'covers.open')}</span>` : t(this.hass, 'covers.all_closed')}</div>
      </div>
      ${c.show_group_buttons !== false ? html`<div class="group">
        <button class="nb" data-action="open_all" @click=${() => this._all('open_cover')}>▲ ${t(this.hass, 'action.open_all')}</button>
        <button class="nb" data-action="close_all" @click=${() => this._all('close_cover')}>▼ ${t(this.hass, 'action.close_all')}</button>
      </div>` : nothing}
      <div class="grid">${this._items.map((i) => this._tube(i))}</div>
    </ha-card>`;
  }

  static styles = [cardShell, neonButton, css`
    .head { display: flex; justify-content: space-between; align-items: baseline; }
    .count { font-size: 12px; color: #8d9bb3; letter-spacing: 1px; }
    .count.on { color: #f5b54a; font-size: 18px; font-weight: 300; }
    .count .unit { font-size: 12px; letter-spacing: 1px; color: #c9a56a; }
    .group { display: flex; gap: 6px; margin: 8px 0; }
    .group .nb { flex: 1; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(84px, 1fr)); gap: 8px; }
    .tube { display: flex; flex-direction: column; align-items: center; background: rgba(255,255,255,.025);
      border: 1px solid rgba(255,255,255,.06); border-radius: 14px; padding: 8px 4px 6px; transition: border-color .3s; }
    .tube.moving { border-color: color-mix(in srgb, var(--cd-accent) 45%, transparent); }
    .tube.unavailable { opacity: .45; }
    .tname { font-size: 12px; line-height: 1.2; text-align: center; color: #c9d4e5; overflow: hidden; max-width: 100%; min-height: 2.4em;
      display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; word-break: break-word; }
    .glass { width: 34px; height: 104px; cursor: pointer; touch-action: manipulation; }
    .shell { fill: rgba(255,255,255,.03); stroke: rgba(255,255,255,.10); stroke-width: 1; }
    .fill { transition: y .8s cubic-bezier(.2,.8,.2,1), height .8s cubic-bezier(.2,.8,.2,1), fill .4s; filter: drop-shadow(0 0 4px color-mix(in srgb, var(--cd-accent) 55%, transparent)); }
    .shimmer { fill: rgba(255,255,255,.22); animation: shimmer 1.4s ease-in-out infinite; }
    @keyframes shimmer { 0% { transform: translateY(0); opacity: 0; } 30% { opacity: .9; } 100% { transform: translateY(86px); opacity: 0; } }
    .pct { font-size: 15px; font-weight: 300; }
    .st { font-size: 11px; letter-spacing: 1.5px; color: #7d8aa0; margin-bottom: 4px; }
    .mid { display: flex; align-items: center; gap: 6px; }
    .row { display: flex; flex-direction: column; gap: 4px; }
    .row .nb { min-width: 42px; min-height: 32px; height: 32px; padding: 0; font-size: 12px; }
    .row .nb:first-child:nth-last-child(2), .row .nb:first-child:nth-last-child(2) ~ .nb { height: 50px; }
  `];
}
