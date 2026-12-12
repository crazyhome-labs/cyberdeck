import { describe, it, expect, afterEach } from 'vitest';
import '../src/index';
import { mockHass, energy, e, mount, sr, withState } from './fixtures/hass';

const CONF = { solar_power: 'sensor.solar_power', grid_power: 'sensor.grid_power' };
const txt = (el: HTMLElement, sel: string) => sr(el).querySelector(sel)!.textContent!.replace(/\s+/g, ' ').trim();
afterEach(() => { document.body.innerHTML = ''; });

describe('cyberdeck-energy', () => {
  it('registers with editor', () => {
    expect(customElements.get('cyberdeck-energy')).toBeDefined();
    expect(customElements.get('cyberdeck-energy-editor')).toBeDefined();
  });
  it('requires grid_power', () => {
    const el: any = document.createElement('cyberdeck-energy');
    expect(() => el.setConfig({ solar_power: 'sensor.x' })).toThrow();
  });
  it('export shows home→grid flow, an Export label and a positive value', async () => {
    const el = await mount('cyberdeck-energy', CONF, mockHass(energy('3000', '-1.2')));
    expect(txt(el, '.node.grid .val')).toBe('1.2 kW');
    expect(txt(el, '.node.grid .lbl')).toBe('Export');
    expect(sr(el).querySelector('.flow.grid')!.getAttribute('data-dir')).toBe('export');
  });
  it('import shows grid→home flow', async () => {
    const el = await mount('cyberdeck-energy', CONF, mockHass(energy('0', '0.8')));
    expect(sr(el).querySelector('.flow.grid')!.getAttribute('data-dir')).toBe('import');
  });
  it('home computed when missing', async () => {
    const el = await mount('cyberdeck-energy', CONF, mockHass(energy('3000', '-1.2')));
    expect(txt(el, '.node.home .val')).toBe('1.8 kW');
  });
  it('home sensor used when configured', async () => {
    const el = await mount('cyberdeck-energy', { ...CONF, home_power: 'sensor.home_power' }, mockHass(energy('3000', '-1.2', '950')));
    expect(txt(el, '.node.home .val')).toBe('950 W');
  });
  it('grid_export_negative false inverts the sign', async () => {
    const el = await mount('cyberdeck-energy', { ...CONF, grid_export_negative: false }, mockHass(energy('3000', '1.2')));
    expect(sr(el).querySelector('.flow.grid')!.getAttribute('data-dir')).toBe('export');
    expect(txt(el, '.node.grid .val')).toBe('1.2 kW');
  });
  it('solar unavailable shows dash and counts as 0', async () => {
    const h = mockHass([...energy('3000', '0.5'), e('sensor.solar_power', 'unavailable', { unit_of_measurement: 'W' })]);
    const el = await mount('cyberdeck-energy', CONF, h);
    expect(txt(el, '.node.solar .val')).toBe('—');
    expect(txt(el, '.node.home .val')).toBe('500 W');
    expect(sr(el).innerHTML).not.toMatch(/NaN/);
  });
  it('grid unavailable shows dash without NaN', async () => {
    const h = mockHass([...energy(), e('sensor.grid_power', 'unknown', { unit_of_measurement: 'kW' })]);
    const el = await mount('cyberdeck-energy', CONF, h);
    expect(txt(el, '.node.grid .val')).toBe('—');
    expect(sr(el).innerHTML).not.toMatch(/NaN/);
  });
  it('self-sufficiency never negative and 100 when exporting', async () => {
    const el = await mount('cyberdeck-energy', CONF, mockHass(energy('3000', '-1.2')));
    expect(txt(el, '.self')).toContain('100%');
    const el2 = await mount('cyberdeck-energy', { ...CONF, home_power: 'sensor.home_power' }, mockHass(energy('0', '2', '500')));
    expect(txt(el2, '.self')).toContain('0%');
  });
  it('grid unavailable hides self-sufficiency instead of claiming 100%', async () => {
    const h = mockHass([...energy('0', '0', '500'), e('sensor.grid_power', 'unavailable', { unit_of_measurement: 'kW' })]);
    const el = await mount('cyberdeck-energy', { ...CONF, home_power: 'sensor.home_power' }, h);
    expect(txt(el, '.self')).toContain('—');
    expect(txt(el, '.self')).not.toContain('100%');
    expect(sr(el).querySelector('.node.home .ring')).toBeNull();
  });
  it('pro keys render a Pro chip and no battery node', async () => {
    const el = await mount('cyberdeck-energy', { ...CONF, battery_power: 'sensor.bat' }, mockHass(energy()));
    expect(sr(el).querySelector('.pro-chip')).not.toBeNull();
    expect(sr(el).querySelector('.node.battery')).toBeNull();
  });
  it('flows are animated by default, animate: false turns it off', async () => {
    const el = await mount('cyberdeck-energy', CONF, mockHass(energy()));
    expect(sr(el).querySelector('svg.animate')).not.toBeNull();
    const el2 = await mount('cyberdeck-energy', { ...CONF, animate: false }, mockHass(energy()));
    expect(sr(el2).querySelector('svg.animate')).toBeNull();
  });
  it('flow speed follows the power (faster when bigger)', async () => {
    const el = await mount('cyberdeck-energy', CONF, mockHass(energy('3000', '2.5')));
    const d = (sr(el).querySelector('.flow.grid') as SVGElement).style.getPropertyValue('--dur');
    const el2 = await mount('cyberdeck-energy', CONF, mockHass(energy('3000', '0.2')));
    const d2 = (sr(el2).querySelector('.flow.grid') as SVGElement).style.getPropertyValue('--dur');
    expect(parseFloat(d)).toBeLessThan(parseFloat(d2));
  });
  it('shouldUpdate ignores unrelated entities', async () => {
    const h = mockHass(energy());
    const el: any = await mount('cyberdeck-energy', CONF, h);
    el.hass = withState(h, e('sensor.unrelated', '2'));
    expect(el.shouldUpdate(new Map([['hass', h]]))).toBe(false);
    el.hass = withState(h, e('sensor.grid_power', '0.3', { unit_of_measurement: 'kW' }));
    expect(el.shouldUpdate(new Map([['hass', h]]))).toBe(true);
  });
  it('french labels', async () => {
    const el = await mount('cyberdeck-energy', CONF, mockHass(energy(), 'fr'));
    expect(txt(el, '.node.solar .lbl')).toBe('Solaire');
  });
});
