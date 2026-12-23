import { useSyncExternalStore } from 'react';

// The site's themes. Everyone sees Classic until they pick another in the
// navigation bar (ThemePicker), and their choice is kept in their browser. The
// theme in use is <html data-theme>, which the stylesheets (snow.css, newyear.css)
// go by. (An id is what browsers keep, so it stays when a theme's name changes.)
export const THEMES = [
  { id: 'classic', label: 'Classic' },
  { id: 'snow', label: 'Christmas' },
  { id: 'newyear', label: 'New Year' },
];
const DEFAULT = 'classic';
const KEY = 'site-theme';

function stored() {
  try {
    const id = localStorage.getItem(KEY);
    return THEMES.some((theme) => theme.id === id) ? id : DEFAULT;
  } catch {
    return DEFAULT;
  }
}

let current = stored();
document.documentElement.dataset.theme = current;
const listeners = new Set();

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setTheme(id) {
  current = id;
  document.documentElement.dataset.theme = id;
  try {
    localStorage.setItem(KEY, id);
  } catch {
    // Storage is blocked: the choice lasts until the tab closes.
  }
  listeners.forEach((listener) => listener());
}

export function useTheme() {
  return useSyncExternalStore(subscribe, () => current);
}

// How far a pop-up box opens from its button: at Christmas at least far enough
// for the snow on it to stay clear of the button.
export function useBoxGap(gap) {
  return useTheme() === 'snow' ? Math.max(gap, 12) : gap;
}
