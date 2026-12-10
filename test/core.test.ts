import { describe, it, expect } from 'vitest';
import { entitiesChanged } from '../src/core/changed';
import { tempColor, coverColor, coverPosition } from '../src/core/colors';
import { toWatts, formatPower } from '../src/core/units';
import { valueToAngle, arcPath } from '../src/core/geometry';
import { t } from '../src/core/i18n';
import { isPro } from '../src/core/license';

const ent = (state: string, attributes: Record<string, unknown> = {}) => ({ entity_id: 'x.y', state, attributes, last_changed: '', last_updated: '' });

describe('tempColor', () => {
  it('green when at target in heat', () => expect(tempColor(22.2, 22, 'heat')).toBe('#3fbf6b'));
  it('blue when well below target', () => expect(tempColor(19, 22, 'heat')).toBe('#2f7de1'));
  it('cyan when slightly below target', () => expect(tempColor(21.5, 22, 'heat')).toBe('#37b6c9'));
  it('amber when above target, never red', () => expect(tempColor(23.7, 22, 'heat')).toBe('#f2b233'));
  it('absolute scale when off', () => expect(tempColor(20, null, 'off')).toBe('#3fbf6b'));
  it('absolute scale ignores target when off', () => expect(tempColor(25, 18, 'off')).toBe('#e8592f'));
});

describe('covers', () => {
  it('position falls back to open=100', () => expect(coverPosition(ent('open'))).toBe(100));
  it('position falls back to closed=0', () => expect(coverPosition(ent('closed'))).toBe(0));
  it('uses current_position', () => expect(coverPosition(ent('open', { current_position: 45 }))).toBe(45));
  it('moving is a light warm tone', () => expect(coverColor(50, 'opening')).toBe('#ffd27a'));
  it('open is soft amber', () => expect(coverColor(10, 'open')).toBe('#f5b54a'));
  it('closed is a quiet slate, not cyan', () => expect(coverColor(0, 'closed')).toBe('#5f7a96'));
});

describe('units', () => {
  it('kW to W', () => expect(toWatts(ent('1.5', { unit_of_measurement: 'kW' }))).toBe(1500));
  it('W stays W', () => expect(toWatts(ent('850', { unit_of_measurement: 'W' }))).toBe(850));
  it('MW to W', () => expect(toWatts(ent('0.002', { unit_of_measurement: 'MW' }))).toBe(2000));
  it('unavailable is null', () => expect(toWatts(ent('unavailable', { unit_of_measurement: 'W' }))).toBeNull());
  it('missing entity is null', () => expect(toWatts(undefined)).toBeNull());
  it('formats negative kW', () => expect(formatPower(-1512)).toBe('-1.5 kW'));
  it('formats W', () => expect(formatPower(850.4)).toBe('850 W'));
});

describe('geometry', () => {
  it('min maps to start angle', () => expect(valueToAngle(10, 10, 30)).toBeCloseTo(Math.PI * 0.8));
  it('max maps to end angle', () => expect(valueToAngle(30, 10, 30)).toBeCloseTo(Math.PI * 2.2));
  it('clamps above max', () => expect(valueToAngle(99, 10, 30)).toBeCloseTo(Math.PI * 2.2));
  it('arc path has no NaN', () => expect(arcPath(70, 66, 52, valueToAngle(45, 45, 90), valueToAngle(70, 45, 90))).not.toMatch(/NaN/));
});

describe('entitiesChanged', () => {
  const a = ent('1'); const b = ent('2');
  const h1 = { states: { 'climate.a': a, 'sensor.u': b } } as any;
  it('false when only unrelated entity changed', () => {
    const h2 = { states: { 'climate.a': a, 'sensor.u': ent('3') } } as any;
    expect(entitiesChanged(h1, h2, ['climate.a'])).toBe(false);
  });
  it('true when watched entity object changed', () => {
    const h2 = { states: { 'climate.a': ent('9'), 'sensor.u': b } } as any;
    expect(entitiesChanged(h1, h2, ['climate.a'])).toBe(true);
  });
  it('true on first hass', () => expect(entitiesChanged(undefined, h1, ['climate.a'])).toBe(true));
});

describe('i18n & license', () => {
  it('french when locale fr', () => expect(t({ locale: { language: 'fr' } } as any, 'state.heating')).toBe('CHAUFFE'));
  it('english default', () => expect(t({ locale: { language: 'de' } } as any, 'state.heating')).toBe('HEATING'));
  it('unknown key returns key', () => expect(t({} as any, 'nope.key')).toBe('nope.key'));
  it('pro is off in P1', () => expect(isPro()).toBe(false));
});
