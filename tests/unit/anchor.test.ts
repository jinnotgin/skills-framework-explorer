// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { anchorTo } from '../../src/lib/anchor';

const size = { width: window.innerWidth, height: window.innerHeight };
afterEach(() => Object.assign(window, { innerWidth: size.width, innerHeight: size.height }));

function control(left: number, top: number, width = 103, height = 32) {
  const el = document.createElement('button');
  el.getBoundingClientRect = () => ({ left, top, width, height, right: left + width, bottom: top + height }) as DOMRect;
  return el;
}

it('keeps a panel inside a phone screen, whichever side it opens from', () => {
  for (const [innerWidth, innerHeight] of [[320, 640], [390, 844], [844, 390]]) {
    Object.assign(window, { innerWidth, innerHeight });
    for (const align of ['left', 'right'] as const) {
      for (const width of [210, 274, 360]) {
        for (let x = 0; x <= innerWidth - 103; x += 20) {
          for (const y of [20, innerHeight / 2, innerHeight - 60]) {
            const place = anchorTo(control(x, y), width, { align })!;
            const left = parseFloat(place.left);
            expect(left).toBeGreaterThanOrEqual(10);
            expect(left + parseFloat(place.width)).toBeLessThanOrEqual(innerWidth - 10);
            expect(parseFloat(place.maxHeight)).toBeGreaterThan(130);
          }
        }
      }
    }
  }
});

it('lines up with the wanted side when there is room, and closes once the control is gone', () => {
  Object.assign(window, { innerWidth: 1280, innerHeight: 800 });
  expect(anchorTo(control(600, 100), 274, { align: 'right' })!.left).toBe('429px');
  expect(anchorTo(control(600, 100), 274)!.left).toBe('600px');
  expect(anchorTo(control(600, -50), 274)).toBeNull();
});
