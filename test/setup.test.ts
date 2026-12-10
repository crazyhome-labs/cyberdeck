import { describe, it, expect, afterEach } from 'vitest';
import '../src/index';
import { mount, sr } from './fixtures/hass';

afterEach(() => { document.body.innerHTML = ''; });

function hass(opts: { admin?: boolean; existing?: boolean; fail?: boolean; emptyConfig?: boolean } = {}) {
  const calls: any[] = [];
  return {
    calls,
    h: {
      states: {}, locale: { language: 'en' }, user: { is_admin: opts.admin ?? true },
      callService: async () => {},
      callWS: async (m: any) => {
        calls.push(m);
        if (opts.fail) throw new Error('nope');
        if (m.type === 'lovelace/dashboards/list') return opts.existing ? [{ url_path: 'cyberdeck-home' }] : [{ url_path: 'other' }];
        if (m.type === 'lovelace/config') { if (opts.emptyConfig) { const e: any = new Error('No config found.'); e.code = 'config_not_found'; throw e; } return { strategy: { type: 'custom:cyberdeck' } }; }
        return {};
      },
    } as any,
  };
}
const click = async (el: any) => { (sr(el).querySelector('button') as HTMLElement).click(); await new Promise((r) => setTimeout(r, 0)); await el.updateComplete; };
const msg = (el: any) => sr(el).querySelector('.msg')?.textContent ?? '';

describe('cyberdeck-setup', () => {
  it('registered with a stub config', () => {
    const C: any = customElements.get('cyberdeck-setup');
    expect(C.getStubConfig()).toEqual({});
  });
  it('non-admin gets a message and no WS call', async () => {
    const { h, calls } = hass({ admin: false });
    const el = await mount('cyberdeck-setup', {}, h);
    await click(el);
    expect(calls).toEqual([]);
    expect(msg(el)).toContain('administrator');
  });
  it('creates the dashboard and saves the strategy config', async () => {
    const { h, calls } = hass();
    const el = await mount('cyberdeck-setup', {}, h);
    let nav = '';
    window.addEventListener('location-changed', () => { nav = window.location.pathname; }, { once: true });
    await click(el);
    expect(calls.map((c) => c.type)).toEqual(['lovelace/dashboards/list', 'lovelace/dashboards/create', 'lovelace/config/save']);
    expect(calls[1]).toEqual({ type: 'lovelace/dashboards/create', url_path: 'cyberdeck-home', title: 'Cyberdeck', icon: 'mdi:rocket-launch', show_in_sidebar: true, require_admin: false, mode: 'storage' });
    expect(calls[2]).toEqual({ type: 'lovelace/config/save', url_path: 'cyberdeck-home', config: { strategy: { type: 'custom:cyberdeck' } } });
    expect(nav).toBe('/cyberdeck-home/home');
  });
  it('existing dashboard is never overwritten', async () => {
    const { h, calls } = hass({ existing: true });
    const el = await mount('cyberdeck-setup', {}, h);
    await click(el);
    expect(calls.map((c) => c.type)).toEqual(['lovelace/dashboards/list', 'lovelace/config']);
  });
  it('a dashboard created but never configured (interrupted setup) gets its config', async () => {
    const { h, calls } = hass({ existing: true, emptyConfig: true });
    const el = await mount('cyberdeck-setup', {}, h);
    await click(el);
    expect(calls.map((c) => c.type)).toEqual(['lovelace/dashboards/list', 'lovelace/config', 'lovelace/config/save']);
  });
  it('waits for the new panel before navigating', async () => {
    const { h } = hass();
    h.panels = {};
    const el = await mount('cyberdeck-setup', {}, h);
    let nav = '';
    window.addEventListener('location-changed', () => { nav = 'done'; }, { once: true });
    (sr(el).querySelector('button') as HTMLElement).click();
    await new Promise((r) => setTimeout(r, 50));
    expect(nav).toBe('');
    h.panels = { 'cyberdeck-home': {} };
    await new Promise((r) => setTimeout(r, 300));
    expect(nav).toBe('done');
  });
  it('WS error shows a message on the card', async () => {
    const { h } = hass({ fail: true });
    const el = await mount('cyberdeck-setup', {}, h);
    await click(el);
    expect(msg(el)).toContain('nope');
  });
});
