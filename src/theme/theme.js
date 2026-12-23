import { useSyncExternalStore } from 'react';

// The site's themes. Everyone sees Classic until they pick another in the
// navigation bar (ThemePicker), and their choice is kept in their browser. The
// theme in use is <html data-theme>, which the stylesheets (snow.css, newyear.css)
// go by. (An id is what browsers keep, so it stays when a theme's name changes.)
export const THEMES = [
  { id: 'classic', label: 'Classic' },
  { id: 'snow', label: 'Christmas', moves: true },
  { id: 'newyear', label: 'New Year', moves: true },
];
const DEFAULT = 'classic';
const KEY = 'site-theme';
const MOTION_KEY = 'site-theme-motion';

function read(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

const listeners = new Set();
const tell = () => listeners.forEach((listener) => listener());

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function choose(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage is blocked: the choice lasts until the tab closes.
  }
  tell();
}

let current = THEMES.some((theme) => theme.id === read(KEY)) ? read(KEY) : DEFAULT;
document.documentElement.dataset.theme = current;

export function setTheme(id) {
  current = id;
  document.documentElement.dataset.theme = id;
  choose(KEY, id);
}

export function useTheme() {
  return useSyncExternalStore(subscribe, () => current);
}

// Whether a theme's moving parts show: falling snow, the flock, drifting mist.
// They do unless the viewer's device asks for less motion, until the viewer says
// otherwise with the switch in the picker ('on' or 'off').
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
calm.addEventListener?.('change', tell);
let motion = read(MOTION_KEY);

export function setMotion(on) {
  motion = on ? 'on' : 'off';
  choose(MOTION_KEY, motion);
}

export function useMotion() {
  return useSyncExternalStore(subscribe, () => motion === 'on' || (motion !== 'off' && !calm.matches));
}

// How moving parts come and go (for framer-motion).
export const FADE = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: { duration: 0.5 },
};

// How far a pop-up box opens from its button: at Christmas at least far enough
// for the snow on it to stay clear of the button.
export function useBoxGap(gap) {
  return useTheme() === 'snow' ? Math.max(gap, 12) : gap;
}
