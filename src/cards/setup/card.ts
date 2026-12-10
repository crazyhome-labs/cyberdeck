import { LitElement, html, css, nothing } from 'lit';
import { t } from '../../core/i18n';
import { cardShell, neonButton } from '../../core/styles';

export const DASHBOARD_PATH = 'cyberdeck-home';

export class CyberdeckSetup extends LitElement {
  static properties = { hass: { attribute: false }, _msg: { state: true }, _busy: { state: true } };
  hass?: any;
  private _msg = '';
  private _busy = false;

  static getStubConfig() { return {}; }
  setConfig(_config: Record<string, unknown>) { /* no options */ }
  getCardSize() { return 3; }

  private async _create() {
    if (!this.hass) return;
    if (!this.hass.user?.is_admin) { this._msg = t(this.hass, 'setup.need_admin'); return; }
    this._busy = true; this._msg = '';
    try {
      const list: Array<{ url_path: string }> = await this.hass.callWS({ type: 'lovelace/dashboards/list' });
      const save = () => this.hass.callWS({ type: 'lovelace/config/save', url_path: DASHBOARD_PATH, config: { strategy: { type: 'custom:cyberdeck' } } });
      if (!list.some((d) => d.url_path === DASHBOARD_PATH)) {
        await this.hass.callWS({ type: 'lovelace/dashboards/create', url_path: DASHBOARD_PATH, title: 'Cyberdeck', icon: 'mdi:rocket-launch', show_in_sidebar: true, require_admin: false, mode: 'storage' });
        await save();
      } else {
        // Repair a setup interrupted between create and save; never overwrite an existing config.
        try { await this.hass.callWS({ type: 'lovelace/config', url_path: DASHBOARD_PATH }); }
        catch (e: any) { if (e?.code === 'config_not_found') await save(); else throw e; }
      }
      await this._panelReady();
      history.pushState(null, '', `/${DASHBOARD_PATH}/home`);
      window.dispatchEvent(new CustomEvent('location-changed', { detail: { replace: false } }));
    } catch (err: any) {
      this._msg = `${t(this.hass, 'setup.error')} ${err?.message ?? err}`;
    } finally {
      this._busy = false;
    }
  }

  /** The sidebar panel of a new dashboard appears a moment after creation; wait for it (max 3 s). */
  private async _panelReady() {
    for (let i = 0; i < 30; i++) {
      const panels = this.hass?.panels;
      if (!panels || panels[DASHBOARD_PATH]) return;
      await new Promise((r) => setTimeout(r, 100));
    }
  }

  render() {
    return html`<ha-card>
      <div class="name">Cyberdeck</div>
      <p>${t(this.hass, 'setup.text')}</p>
      <button class="nb go" ?disabled=${this._busy} @click=${() => this._create()}>🚀 ${t(this.hass, 'setup.button')}</button>
      ${this._msg ? html`<div class="msg">${this._msg}</div>` : nothing}
    </ha-card>`;
  }

  static styles = [cardShell, neonButton, css`
    p { font-size: 13px; color: #bfeaf5; margin: 8px 0 12px; }
    .go { width: 100%; font-size: 14px; padding: 10px; }
    .msg { margin-top: 10px; font-size: 12px; color: #ff9f1c; }
  `];
}
