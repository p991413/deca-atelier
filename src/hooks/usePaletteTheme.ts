import { useEffect } from 'react';
import type { Palette } from '../palettes/data';

/**
 * While a palette room is open, the chrome itself takes on that room's
 * colours: page ground, type, hairlines, sticky nav and the tab strip.
 * Everything is written to :root and removed again on the way out, so the
 * gallery shell returns to black-and-white.
 */
export function usePaletteTheme(p: Palette) {
  useEffect(() => {
    const root = document.documentElement;
    const style = root.style;

    const vars: Record<string, string> = {
      '--ink-0': p.base,
      '--text': p.text,
      '--text-2': p.text2,
      '--text-3': p.text3,
      '--line': `color-mix(in srgb, ${p.text} 13%, transparent)`,
      '--line-strong': `color-mix(in srgb, ${p.text} 27%, transparent)`,
      '--nav-bg': `color-mix(in srgb, ${p.base} 78%, transparent)`,
    };

    Object.entries(vars).forEach(([k, v]) => style.setProperty(k, v));
    style.setProperty('color-scheme', p.mode === 'light' ? 'light' : 'dark');
    root.dataset.palMode = p.mode;

    // mobile browser chrome should tint with the room too
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const previous = meta?.content;
    if (meta) meta.content = p.base;

    return () => {
      Object.keys(vars).forEach((k) => style.removeProperty(k));
      style.removeProperty('color-scheme');
      delete root.dataset.palMode;
      if (meta && previous) meta.content = previous;
    };
  }, [p]);
}