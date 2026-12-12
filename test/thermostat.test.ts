import { describe, it, expect, afterEach } from 'vitest';
import '../src/index';
import { mockHass, climateLiving, e, mount, sr, withState } from './fixtures/hass';

const label = (el: HTMLElement) => sr(el).querySelector('.label')!.textContent!.replace(/\s+/g, ' ').trim();
afterEach(() => { document.body.innerHTML = ''; });

describe('cyberdeck-thermostat', () => {
  it('is registered with a stub config', () => {
    const C: any = customElements.get('cyberdeck-thermostat');
    expect(C).toBeDefined();
    expect(C.getStubConfig(mockHass([climateLiving()]))).toEqual({ entity: 'climate.living_room' });
    expect((window as any).customCards.some((c: any) => c.type === 'cyberdeck-thermostat')).toBe(true);
  });
  it('shows HEATING with target when below target in heat', async () => {
    const el = await mount('cyberdeck-thermostat', { entity: 'climate.living_room' }, mockHass([climateLiving()]));
    expect(label(el)).toBe('HEATING 22°');
  });
  it('shows preset when at/above target', async () => {
    const el = await mount('cyberdeck-thermostat', { entity: 'climate.living_room' }, mockHass([climateLiving({ current_temperature: 22.4 })]));
    expect(label(el)).toBe('COMFORT 22°');
  });
  it('shows COOLING when above target in cool', async () => {
    const el = await mount('cyberdeck-thermostat', { entity: 'climate.living_room' }, mockHass([climateLiving({ current_temperature: 25, temperature: 24, preset_mode: undefined }, 'cool')]));
    expect(label(el)).toBe('COOLING 24°');
  });
  it('hvac_action idle wins over the below-target guess', async () => {
    const el = await mount('cyberdeck-thermostat', { entity: 'climate.living_room' }, mockHass([climateLiving({ hvac_action: 'idle' })]));
    expect(label(el)).toBe('COMFORT 22°');
  });
  it('hvac_action heating shown even slightly above target', async () => {
    const el = await mount('cyberdeck-thermostat', { entity: 'climate.living_room' }, mockHass([climateLiving({ hvac_action: 'heating', current_temperature: 22.1 })]));
    expect(label(el)).toBe('HEATING 22°');
  });
  it('implausible hvac_action heating (1° or more above target) shows the preset', async () => {
    const el = await mount('cyberdeck-thermostat', { entity: 'climate.living_room' }, mockHass([climateLiving({ hvac_action: 'heating', current_temperature: 21.6, temperature: 18.5, preset_mode: 'eco' })]));
    expect(label(el)).toBe('ECO 18.5°');
  });
  it('implausible hvac_action cooling (1° or more below target) shows the preset', async () => {
    const el = await mount('cyberdeck-thermostat', { entity: 'climate.living_room' }, mockHass([climateLiving({ hvac_action: 'cooling', current_temperature: 22, temperature: 24, preset_mode: 'comfort' }, 'cool')]));
    expect(label(el)).toBe('COMFORT 24°');
  });
  it('hvac_action cooling shown', async () => {
    const el = await mount('cyberdeck-thermostat', { entity: 'climate.living_room' }, mockHass([climateLiving({ hvac_action: 'cooling', current_temperature: 23.9, temperature: 24, preset_mode: undefined }, 'cool')]));
    expect(label(el)).toBe('COOLING 24°');
  });
  it('uses temperature_sensor when numeric', async () => {
    const h = mockHass([climateLiving(), e('sensor.living_room_temp', '19.3', { unit_of_measurement: '°C' })]);
    const el = await mount('cyberdeck-thermostat', { entity: 'climate.living_room', temperature_sensor: 'sensor.living_room_temp' }, h);
    expect(sr(el).querySelector('.temp')!.textContent).toContain('19.3');
  });
  it('hides boost when preset_modes lacks boost', async () => {
    const el = await mount('cyberdeck-thermostat', { entity: 'climate.living_room' }, mockHass([climateLiving({ preset_modes: ['comfort', 'eco'] })]));
    expect(sr(el).querySelector('[data-action="boost"]')).toBeNull();
  });
  it('boost toggles to boost then back to return preset', async () => {
    const h = mockHass([climateLiving()]);
    const el = await mount('cyberdeck-thermostat', { entity: 'climate.living_room' }, h);
    (sr(el).querySelector('[data-action="boost"]') as HTMLElement).click();
    expect(h.calls.at(-1)).toEqual(['climate', 'set_preset_mode', { entity_id: 'climate.living_room', preset_mode: 'boost' }]);
    (el as any).hass = withState(h, climateLiving({ preset_mode: 'boost' }));
    await (el as any).updateComplete;
    (sr(el).querySelector('[data-action="boost"]') as HTMLElement).click();
    expect(h.calls.at(-1)).toEqual(['climate', 'set_preset_mode', { entity_id: 'climate.living_room', preset_mode: 'comfort' }]);
  });
  it('boost returns to first non-boost preset when the configured one does not exist', async () => {
    const h = mockHass([climateLiving({ preset_modes: ['none', 'eco', 'boost'], preset_mode: 'boost' })]);
    const el = await mount('cyberdeck-thermostat', { entity: 'climate.living_room' }, h);
    (sr(el).querySelector('[data-action="boost"]') as HTMLElement).click();
    expect(h.calls.at(-1)).toEqual(['climate', 'set_preset_mode', { entity_id: 'climate.living_room', preset_mode: 'none' }]);
  });
  it('mode and boost buttons use drawn icons, not font glyphs', async () => {
    const el = await mount('cyberdeck-thermostat', { entity: 'climate.living_room' }, mockHass([climateLiving()]));
    for (const a of ['heat', 'cool', 'off', 'boost']) {
      const b = sr(el).querySelector(`[data-action="${a}"]`)!;
      expect(b.querySelector('svg path')).not.toBeNull();
      expect(b.textContent!.trim()).toBe('');
    }
  });
  it('compact option shrinks the gauge', async () => {
    const el = await mount('cyberdeck-thermostat', { entity: 'climate.living_room', compact: true }, mockHass([climateLiving()]));
    expect(sr(el).querySelector('ha-card')!.classList.contains('compact')).toBe(true);
  });
  it('heat button calls set_hvac_mode', async () => {
    const h = mockHass([climateLiving({}, 'off')]);
    const el = await mount('cyberdeck-thermostat', { entity: 'climate.living_room' }, h);
    (sr(el).querySelector('[data-action="heat"]') as HTMLElement).click();
    expect(h.calls[0]).toEqual(['climate', 'set_hvac_mode', { entity_id: 'climate.living_room', hvac_mode: 'heat' }]);
  });
  it('only shows mode buttons present in hvac_modes', async () => {
    const el = await mount('cyberdeck-thermostat', { entity: 'climate.living_room' }, mockHass([climateLiving({ hvac_modes: ['off', 'heat'] })]));
    expect(sr(el).querySelector('[data-action="cool"]')).toBeNull();
  });
  it('unavailable entity shows unavailable and no buttons', async () => {
    const el = await mount('cyberdeck-thermostat', { entity: 'climate.living_room' }, mockHass([e('climate.living_room', 'unavailable', { friendly_name: 'Living room' })]));
    expect(sr(el).textContent).toContain('unavailable');
    expect(sr(el).querySelectorAll('button').length).toBe(0);
    expect(sr(el).innerHTML).not.toMatch(/NaN/);
  });
  it('missing entity does not throw', async () => {
    const el = await mount('cyberdeck-thermostat', { entity: 'climate.nope' }, mockHass([]));
    expect(sr(el).textContent).toContain('unavailable');
  });
  it('fahrenheit range renders without NaN', async () => {
    const el = await mount('cyberdeck-thermostat', { entity: 'climate.living_room' }, mockHass([climateLiving({ min_temp: 45, max_temp: 90, current_temperature: 70, temperature: 72 })]));
    const d = sr(el).querySelector('path.value')!.getAttribute('d')!;
    expect(d).not.toMatch(/NaN/);
    expect(sr(el).innerHTML).not.toMatch(/NaN/);
  });
  it('missing current_temperature shows a dash', async () => {
    const el = await mount('cyberdeck-thermostat', { entity: 'climate.living_room' }, mockHass([climateLiving({ current_temperature: undefined })]));
    expect(sr(el).querySelector('.temp')!.textContent).toContain('—');
    expect(sr(el).innerHTML).not.toMatch(/NaN/);
  });
  it('shouldUpdate false when only unrelated entity changes', async () => {
    const h = mockHass([climateLiving(), e('sensor.unrelated', '1')]);
    const el: any = await mount('cyberdeck-thermostat', { entity: 'climate.living_room' }, h);
    el.hass = withState(h, e('sensor.unrelated', '2'));
    expect(el.shouldUpdate(new Map([['hass', h]]))).toBe(false);
  });
  it('shouldUpdate true when own entity changes', async () => {
    const h = mockHass([climateLiving(), e('sensor.unrelated', '1')]);
    const el: any = await mount('cyberdeck-thermostat', { entity: 'climate.living_room' }, h);
    el.hass = withState(h, climateLiving({ current_temperature: 21 }));
    expect(el.shouldUpdate(new Map([['hass', h]]))).toBe(true);
  });
  it('french labels', async () => {
    const el = await mount('cyberdeck-thermostat', { entity: 'climate.living_room' }, mockHass([climateLiving()], 'fr'));
    expect(label(el)).toBe('CHAUFFE 22°');
  });
  it('setConfig rejects non-climate entity', () => {
    const el: any = document.createElement('cyberdeck-thermostat');
    expect(() => el.setConfig({ entity: 'light.x' })).toThrow();
  });
  it('editor element registered', () => {
    expect(customElements.get('cyberdeck-thermostat-editor')).toBeDefined();
  });
  it('heating card gets the heating class (breathing glow) and a halo arc', async () => {
    const el = await mount('cyberdeck-thermostat', { entity: 'climate.living_room' }, mockHass([climateLiving({ hvac_action: 'heating', current_temperature: 20 })]));
    expect(sr(el).querySelector('ha-card')!.classList.contains('heating')).toBe(true);
    expect(sr(el).querySelector('path.halo')).not.toBeNull();
  });
  it('idle card is calm (no heating class)', async () => {
    const el = await mount('cyberdeck-thermostat', { entity: 'climate.living_room' }, mockHass([climateLiving({ hvac_action: 'idle', current_temperature: 23 })]));
    expect(sr(el).querySelector('ha-card')!.classList.contains('heating')).toBe(false);
  });
  it('+ and − change the target in one call after a pause, clamped and stepped', async () => {
    const h = mockHass([climateLiving({ temperature: 22, target_temp_step: 0.5, max_temp: 23 })]);
    const el = await mount('cyberdeck-thermostat', { entity: 'climate.living_room' }, h);
    const up = sr(el).querySelector('[data-action="temp_up"]') as HTMLButtonElement;
    expect(up.getAttribute('aria-label')).toBe('Raise target temperature');
    up.click(); up.click(); up.click();
    await (el as any).updateComplete;
    expect(label(el)).toContain('23°');
    expect(h.calls).toEqual([]);
    await new Promise((r) => setTimeout(r, 750));
    expect(h.calls).toEqual([['climate', 'set_temperature', { entity_id: 'climate.living_room', temperature: 23 }]]);
  });
  it('no setpoint buttons when off or without a target', async () => {
    const off = await mount('cyberdeck-thermostat', { entity: 'climate.living_room' }, mockHass([climateLiving({}, 'off')]));
    expect(sr(off).querySelector('[data-action="temp_up"]')).toBeNull();
    const none = await mount('cyberdeck-thermostat', { entity: 'climate.living_room' }, mockHass([climateLiving({ temperature: undefined })]));
    expect(sr(none).querySelector('[data-action="temp_down"]')).toBeNull();
  });
});
