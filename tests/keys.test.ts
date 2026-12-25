import { describe, expect, it } from 'vitest';
import { bindable, hintKey, hintSteer, keyName, normalizeKeys, withKey } from '../src/core/keys';
import { tapped, ultLayout, dashLayout } from '../src/core/touch';
import { settleIn } from '../src/meta/captains';
import { defaultSave, defaultSettings, migrate } from '../src/meta/save';

describe("a captain's own keys", () => {
  it('do one thing each, and move over when they are given another', () => {
    const keys = withKey(withKey({}, 'dash', 'KeyV'), 'up', 'KeyI');
    expect(keys).toEqual({ up: 'KeyI', dash: 'KeyV' });
    expect(withKey(keys, 'ult', 'KeyV')).toEqual({ up: 'KeyI', ult: 'KeyV' });
    expect(withKey(keys, 'dash', null)).toEqual({ up: 'KeyI' });
    expect(keys).toEqual({ up: 'KeyI', dash: 'KeyV' });
  });

  it('leave pause and what belongs to the browser alone', () => {
    for (const code of ['Escape', 'KeyP', 'Tab', 'F5', 'F11', 'ControlLeft', 'MetaRight', 'AltLeft', 'Backspace', '']) expect(bindable(code), code).toBe(false);
    for (const code of ['KeyW', 'Space', 'ShiftLeft', 'Numpad5', 'Digit3', 'Enter', 'ArrowUp', 'Semicolon', 'KeyF']) expect(bindable(code), code).toBe(true);
    expect(withKey({}, 'dash', 'Escape')).toEqual({});
  });

  it('survive a save from anywhere', () => {
    expect(normalizeKeys({ up: 'KeyI', down: 7, dash: 'KeyI', ult: '<b>', fire: 'KeyZ' })).toEqual({ dash: 'KeyI' });
    for (const raw of [null, 'KeyW', 3, []]) expect(normalizeKeys(raw)).toEqual({});
    const save = migrate({ ...defaultSave(), settings: { ...defaultSettings(), lefty: 'yes', keys: { ult: 'KeyV' } } });
    expect(save.settings).toMatchObject({ lefty: false, keys: { ult: 'KeyV' } });
  });

  it('have names people know them by', () => {
    expect(['KeyQ', 'Digit4', 'Numpad8', 'Space', 'ArrowLeft', 'Slash', 'NumpadAdd', 'ShiftRight'].map(keyName)).toEqual(['Q', '4', 'NUM 8', 'SPACE', '←', '/', 'NUM +', 'R-SHIFT']);
  });

  it('are what the hints name, and a hint never names a key that does something else by now', () => {
    expect([hintKey({}, 'dash'), hintKey({}, 'ult'), hintSteer({})]).toEqual(['SPACE', 'Q', ['WASD', 'arrows']]);
    expect([hintKey({ dash: 'KeyQ' }, 'dash'), hintKey({ dash: 'KeyQ' }, 'ult')]).toEqual(['Q', 'E']);
    expect([hintKey({ ult: 'Space' }, 'dash'), hintKey({ ult: 'Space' }, 'ult')]).toEqual(['L-SHIFT', 'SPACE']);
    expect(hintSteer({ dash: 'KeyW' })).toEqual(['arrows']);
    expect(hintSteer({ up: 'KeyI', left: 'KeyJ', down: 'KeyK', right: 'KeyL' })).toEqual(['I J K L', 'WASD', 'arrows']);
    expect(hintSteer({ dash: 'KeyW', ult: 'ArrowUp' })).toHaveLength(1);
  });

  it('come along with the captain, and the volume stays', () => {
    const own = { ...defaultSettings(), lefty: true, keys: { dash: 'KeyV' }, master: 0.1 };
    expect(settleIn(own, { ...defaultSettings(), master: 0.6 })).toMatchObject({ lefty: true, keys: { dash: 'KeyV' }, master: 0.6 });
  });
});

describe('one thumb', () => {
  it('dashes with a tap, or the way it flicks, and only when it is gone again at once', () => {
    expect(tapped(3, -4, 90, 52)).toEqual({ mx: 0, my: 0 });
    const flick = tapped(-60, 0, 140, 52)!;
    expect(flick.mx).toBe(-1);
    expect(flick.my).toBeCloseTo(0);
    const slant = tapped(30, 40, 200, 52)!;
    expect(Math.hypot(slant.mx, slant.my)).toBeCloseTo(1);
    // Steering, however short the way was.
    expect(tapped(60, 0, 400, 52)).toBeNull();
    expect(tapped(0, 0, 400, 52)).toBeNull();
  });

  it('finds the buttons on the side it is on, clear of the notch and of each other', () => {
    for (const lefty of [false, true]) {
      const dash = dashLayout(800, 360, 2, 44, 20, lefty), ult = ultLayout(dash, lefty);
      const edge = lefty ? dash.x - dash.r : 1600 - (dash.x + dash.r);
      expect(edge).toBeGreaterThanOrEqual(44 * 2);
      // The ring is further in, and its reach (a quarter more than its size) ends before DASH.
      expect(lefty ? ult.x > dash.x : ult.x < dash.x).toBe(true);
      expect(Math.hypot(ult.x - dash.x, ult.y - dash.y)).toBeGreaterThan((dash.r + ult.r) * 1.25);
    }
  });
});
