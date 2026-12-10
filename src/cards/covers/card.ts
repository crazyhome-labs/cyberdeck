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
    return html`<div class="tube ${unavail ? 'unavailable' : ''}" data-entity=${item.entity}>
      <div class="tname">${name}</div>
      <svg viewBox="0 0 40 104" class="glass"
        @pointerdown=${(ev: PointerEvent) => this._down(ev, item.entity)} @pointerup=${(ev: PointerEvent) => this._up(ev, item.entity, !unavail)}
        @pointercancel=${() => this._cancel()} @pointerleave=${() => this._cancel()}
        @contextmenu=${(ev: Event) => ev.preventDefault()}>
        <rect x="6" y="2" width="28" height="100" rx="9" class="shell" />
        <rect class="fill" x="8" y=${100 - h} width="24" height=${h} rx="7" fill=${color} />
      </svg>
      <div class="pct" style=${`color:${color}`}>${unavail ? '—' : `${pos}%`}</div>
      <div class="st">${unavail ? t(this.hass, 'state.unavailable') : this._status(st!, pos)}</div>
      <div class="row">
        <button class="nb" data-action="open" ?disabled=${unavail} @click=${() => this._svc('open_cover', item.entity)}>▲</button>
        ${stop ? html`<button class="nb" data-action="stop" @click=${() => this._svc('stop_cover', item.entity)}>■</button>` : nothing}
        <button class="nb" data-action="close" ?disabled=${unavail} @click=${() => this._svc('close_cover', item.entity)}>▼</button>
      </div>
    </div>`;
  }

  render() {
    const c = this._config; if (!c || !this.hass) return nothing;
    const total = this._items.length;
    const open = this._items.filter((i) => { const s = this.hass!.states[i.entity]; return !isUnavailable(s) && coverPosition(s!) > 0; }).length;
    return html`<ha-card>
      <div class="head">
        <div class="name">${c.title ?? ''}</div>
        <div class="count ${open ? 'on' : ''}">${open ? html`${open} / ${total}` : t(this.hass, 'covers.all_closed')}</div>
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
    .count { font-size: 13px; color: #00e5ff; letter-spacing: 1px; }
    .count.on { color: #ff9f1c; font-size: 18px; font-weight: 500; }
    .group { display: flex; gap: 6px; margin: 8px 0; }
    .group .nb { flex: 1; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(70px, 1fr)); gap: 8px; }
    .tube { display: flex; flex-direction: column; align-items: center; background: rgba(0,229,255,.04);
      border: 1px solid rgba(0,229,255,.12); border-radius: 12px; padding: 6px 4px; }
    .tube.unavailable { opacity: .45; }
    .tname { font-size: 11px; line-height: 1.2; text-align: center; color: #bfeaf5; overflow: hidden; max-width: 100%; min-height: 2.4em;
      display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; word-break: break-word; }
    .glass { width: 34px; height: 88px; cursor: pointer; touch-action: manipulation; }
    .shell { fill: rgba(255,255,255,.04); stroke: rgba(0,229,255,.35); stroke-width: 1.5; }
    .pct { font-size: 15px; font-weight: 500; }
    .st { font-size: 9px; letter-spacing: 1.5px; color: #7fa9b8; margin-bottom: 4px; }
    .row { display: flex; gap: 2px; }
    .row .nb { min-width: 20px; min-height: 26px; padding: 3px 4px; font-size: 11px; }
  `];
}
