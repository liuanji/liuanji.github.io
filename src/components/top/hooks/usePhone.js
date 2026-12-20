import { useEffect, useState } from 'react';

// Tailwind's sm, where the boxes go from filling a phone's width to their own.
const PHONE = '(max-width: 639px)';
// Around a box's text on a phone: 1rem to the screen's edge on each side, then
// its own border and 1rem of padding.
const PHONE_BOX_EDGES = 2 * (16 + 1 + 16);

// Whether the screen is as narrow as a phone's, known from the first render so
// a box opens in its final layout.
export function usePhone() {
  const [phone, setPhone] = useState(() => window.matchMedia(PHONE).matches);
  useEffect(() => {
    const query = window.matchMedia(PHONE);
    const update = () => setPhone(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return phone;
}

// The text width of a box that is this wide inside on wider screens; on phones,
// what the screen leaves it, if less.
export function useBoxWidth(width) {
  const phone = usePhone();
  const [screen, setScreen] = useState(() => window.innerWidth);
  useEffect(() => {
    const update = () => setScreen(window.innerWidth);
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  return phone ? Math.min(width, screen - PHONE_BOX_EDGES) : width;
}
