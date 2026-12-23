const EDGE = 10;
const GAP = 6;

/**
 * Styles for a floating panel in the top layer, next to the control that opened it.
 * It lines up with one side of the control and always stays inside the window.
 * Null when the control has scrolled out of sight.
 */
export function anchorTo(control: HTMLElement, width: number, { height = 440, align = 'left' as 'left' | 'right' } = {}): Record<string, string> | null {
  const box = control.getBoundingClientRect();
  if (box.bottom < 0 || box.top > window.innerHeight) return null;
  const size = Math.min(width, window.innerWidth - EDGE * 2);
  const last = window.innerWidth - EDGE - size;
  // Try the wanted side, then the other one, then slide along until it fits.
  const sides = align === 'left' ? [box.left, box.right - size] : [box.right - size, box.left];
  const left = sides.find((x) => x >= EDGE && x <= last) ?? Math.max(EDGE, Math.min(last, sides[0]));
  const below = window.innerHeight - box.bottom - EDGE - GAP;
  const above = box.top - EDGE - GAP;
  const up = below < 260 && above > below;
  return {
    width: size + 'px',
    left: left + 'px',
    maxHeight: Math.min(height, up ? above : below) + 'px',
    ...(up ? { bottom: window.innerHeight - box.top + GAP + 'px' } : { top: box.bottom + GAP + 'px' }),
  };
}
