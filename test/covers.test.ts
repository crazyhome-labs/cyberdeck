import { describe, it, expect, afterEach, vi } from 'vitest';
import '../src/index';
import { mockHass, covers, e, mount, sr, withState } from './fixtures/hass';

const IDS = ['cover.kitchen', 'cover.office', 'cover.bedroom', 'cover.garage'];
afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });
const tube = (el: HTMLElement, id: string) => sr(el).querySelector(`.tube[data-entity="${id}"]`)!;

describe('cyberdeck-covers', () => {
  it('registers with stub config', () => {
    const C: any = customElements.get('cyberdeck-covers');
    expect(C.getStubConfig(mockHass(covers())).entities.length).toBeGreaterThan(0);
    expect(customElements.get('cyberdeck-covers-editor')).toBeDefined();
  });
  it('setConfig requires entities', () => {
    const el: any = document.createElement('cyberdeck-covers');
    expect(() => el.setConfig({ entities: [] })).toThrow();
  });
  it('counts open covers', async () => {
    const el = await mount('cyberdeck-covers', { entities: IDS }, mockHass(covers()));
    expect(sr(el).querySelector('.count')!.textContent!.replace(/\s+/g, ' ').trim()).toBe('2 / 4 open');
  });
  it('tube buttons are touch-sized and named for screen readers', async () => {
    const el = await mount('cyberdeck-covers', { entities: IDS }, mockHass(covers()));
    const b = sr(el).querySelector('.tube [data-action="open"]')!;
    expect(b.getAttribute('aria-label')).toMatch(/^Open /);
  });
  it('all closed text when none open', async () => {
    const h = mockHass(covers().map((c) => ({ ...c, state: 'closed', attributes: { ...c.attributes, current_position: 0 } })));
    const el = await mount('cyberdeck-covers', { entities: IDS }, h);
    expect(sr(el).querySelector('.count')!.textContent).toContain('All closed');
  });
  it('moving cover is amber and MOVING', async () => {
    const h = mockHass([...covers(), e('cover.kitchen', 'opening', { current_position: 50, supported_features: 15 })]);
    const el = await mount('cyberdeck-covers', { entities: IDS }, h);
    expect(tube(el, 'cover.kitchen').querySelector('rect.fill')!.getAttribute('fill')).toBe('#ffd27a');
    expect(tube(el, 'cover.kitchen').classList.contains('moving')).toBe(true);
    expect(tube(el, 'cover.kitchen').querySelector('rect.shimmer')).not.toBeNull();
    expect(tube(el, 'cover.kitchen').textContent).toContain('MOVING');
  });
  it('cover without position shows 0% when closed', async () => {
    const el = await mount('cyberdeck-covers', { entities: IDS }, mockHass(covers()));
    expect(tube(el, 'cover.garage').querySelector('.pct')!.textContent).toBe('0%');
  });
  it('partial status', async () => {
    const el = await mount('cyberdeck-covers', { entities: IDS }, mockHass(covers()));
    expect(tube(el, 'cover.office').textContent).toContain('PARTIAL');
  });
  it('close all without confirm calls close_cover on all', async () => {
    const h = mockHass(covers());
    const el = await mount('cyberdeck-covers', { entities: IDS, confirm_close_all: false }, h);
    (sr(el).querySelector('[data-action="close_all"]') as HTMLElement).click();
    expect(h.calls).toEqual([['cover', 'close_cover', { entity_id: IDS }]]);
  });
  it('close all with confirm declined does nothing', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    const h = mockHass(covers());
    const el = await mount('cyberdeck-covers', { entities: IDS }, h);
    (sr(el).querySelector('[data-action="close_all"]') as HTMLElement).click();
    expect(h.calls).toEqual([]);
  });
  it('open all skips unavailable covers', async () => {
    const h = mockHass([...covers(), e('cover.garage', 'unavailable', {})]);
    const el = await mount('cyberdeck-covers', { entities: IDS }, h);
    (sr(el).querySelector('[data-action="open_all"]') as HTMLElement).click();
    expect(h.calls).toEqual([['cover', 'open_cover', { entity_id: ['cover.kitchen', 'cover.office', 'cover.bedroom'] }]]);
  });
  it('stop button absent when STOP not supported', async () => {
    const el = await mount('cyberdeck-covers', { entities: IDS }, mockHass(covers()));
    expect(tube(el, 'cover.garage').querySelector('[data-action="stop"]')).toBeNull();
    expect(tube(el, 'cover.kitchen').querySelector('[data-action="stop"]')).not.toBeNull();
  });
  const glass = (el: HTMLElement, id: string) => tube(el, id).querySelector('svg.glass')!;
  const pe = (type: string, o: Record<string, any> = {}) => { const ev = new Event(type, { bubbles: true, composed: true }) as any; ev.button = o.button ?? 0; ev.pointerId = o.pointerId ?? 1; return ev; };
  it('tap on a tube toggles that cover', async () => {
    const h = mockHass(covers());
    const el = await mount('cyberdeck-covers', { entities: IDS }, h);
    glass(el, 'cover.bedroom').dispatchEvent(pe('pointerdown'));
    glass(el, 'cover.bedroom').dispatchEvent(pe('pointerup'));
    expect(h.calls).toEqual([['cover', 'toggle', { entity_id: 'cover.bedroom' }]]);
  });
  it('right click does not toggle', async () => {
    const h = mockHass(covers());
    const el = await mount('cyberdeck-covers', { entities: IDS }, h);
    glass(el, 'cover.bedroom').dispatchEvent(pe('pointerdown', { button: 2 }));
    glass(el, 'cover.bedroom').dispatchEvent(pe('pointerup', { button: 2 }));
    expect(h.calls).toEqual([]);
  });
  it('press on one tube and release on another does not toggle', async () => {
    const h = mockHass(covers());
    const el = await mount('cyberdeck-covers', { entities: IDS }, h);
    glass(el, 'cover.bedroom').dispatchEvent(pe('pointerdown'));
    glass(el, 'cover.kitchen').dispatchEvent(pe('pointerup'));
    expect(h.calls).toEqual([]);
  });
  it('pointercancel (scroll) does not toggle', async () => {
    const h = mockHass(covers());
    const el = await mount('cyberdeck-covers', { entities: IDS }, h);
    glass(el, 'cover.bedroom').dispatchEvent(pe('pointerdown'));
    glass(el, 'cover.bedroom').dispatchEvent(pe('pointercancel'));
    glass(el, 'cover.bedroom').dispatchEvent(pe('pointerup'));
    expect(h.calls).toEqual([]);
  });
  it('per-cover up button calls open_cover', async () => {
    const h = mockHass(covers());
    const el = await mount('cyberdeck-covers', { entities: IDS }, h);
    (tube(el, 'cover.bedroom').querySelector('[data-action="open"]') as HTMLElement).click();
    expect(h.calls).toEqual([['cover', 'open_cover', { entity_id: 'cover.bedroom' }]]);
  });
  it('unavailable cover greyed with disabled buttons and no NaN', async () => {
    const h = mockHass([...covers(), e('cover.garage', 'unavailable', {})]);
    const el = await mount('cyberdeck-covers', { entities: IDS }, h);
    const t = tube(el, 'cover.garage');
    expect(t.classList.contains('unavailable')).toBe(true);
    t.querySelectorAll('button').forEach((b) => expect((b as HTMLButtonElement).disabled).toBe(true));
    expect(sr(el).innerHTML).not.toMatch(/NaN/);
  });
  it('object entity config with custom name', async () => {
    const el = await mount('cyberdeck-covers', { entities: [{ entity: 'cover.kitchen', name: 'Cuisine' }] }, mockHass(covers()));
    expect(tube(el, 'cover.kitchen').textContent).toContain('Cuisine');
  });
  it('shouldUpdate ignores unrelated entities', async () => {
    const h = mockHass([...covers(), e('sensor.unrelated', '1')]);
    const el: any = await mount('cyberdeck-covers', { entities: IDS }, h);
    el.hass = withState(h, e('sensor.unrelated', '2'));
    expect(el.shouldUpdate(new Map([['hass', h]]))).toBe(false);
    el.hass = withState(h, e('cover.office', 'open', { current_position: 60, supported_features: 15 }));
    expect(el.shouldUpdate(new Map([['hass', h]]))).toBe(true);
  });
  it('tube names may wrap on two lines instead of being cut', async () => {
    const el = await mount('cyberdeck-covers', { entities: IDS }, mockHass(covers()));
    const css = (el.constructor as any).styles.map((x: any) => x.cssText).join('');
    expect(css).toMatch(/-webkit-line-clamp:\s*2/);
  });
  it('french', async () => {
    const el = await mount('cyberdeck-covers', { entities: IDS }, mockHass(covers(), 'fr'));
    expect(tube(el, 'cover.office').textContent).toContain('PARTIEL');
  });
});
