import { useId } from 'react';
import { HANDS_UP, PAW_DOWN } from './BakeryCat';

// Mochi's New Year (31 December to 7 January, by the viewer's own date): the
// things she has with her for it, and what she does with them. She writes the
// year in the air with a sparkler, watches its first sunrise, tears the old
// year off the calendar, sits as the top of a kagami mochi, and stamps her
// resolutions. RoamingCat.jsx has her do one now and then while it lasts.
export function isNewYear(date = new Date()) {
  const [month, day] = [date.getMonth() + 1, date.getDate()];
  return (month === 12 && day === 31) || (month === 1 && day <= 7);
}
// The year she greets: on its eve, the one about to come in.
export function yearGreeted(date = new Date()) {
  return date.getFullYear() + (date.getMonth() === 11 && date.getDate() === 31 ? 1 : 0);
}

const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
const mix = (a, b, k) => a + (b - a) * k;
// Always the same scatter for the same numbers, 0 to 1.
const scatter = (a, b = 0) => {
  const value = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return value - Math.floor(value);
};
// An id for a clip of its own (a scrapbook page may show the same thing).
const useClip = () => `cat-${useId().replace(/:/g, '')}`;

// --- The year in light ------------------------------------------------------

// Each digit as one stroke of a pen, in a box 11 wide and 20 high with its
// foot at y = 0: where it starts, then cubic curves (two handles and an end).
const DIGITS = {
  0: [[5.6, -19.4], [2.2, -19.4, 0.8, -15, 0.8, -10], [0.8, -5, 2.2, -0.6, 5.6, -0.6], [9, -0.6, 10.4, -5, 10.4, -10], [10.4, -15, 9, -19.4, 5.6, -19.4]],
  1: [[2.6, -15.4], [4.4, -16, 6, -17.6, 6.6, -19.4], [6.6, -13, 6.6, -7, 6.6, -0.6]],
  2: [[1.2, -14.8], [1.4, -17.6, 3.2, -19.4, 5.6, -19.4], [8.4, -19.4, 10.2, -17.4, 10.2, -14.6], [10.2, -10.4, 5, -6.4, 0.9, -0.8], [4, -0.8, 7.4, -0.8, 10.6, -0.8]],
  3: [[1.4, -16.6], [2.4, -18.4, 3.8, -19.4, 5.6, -19.4], [8, -19.4, 9.6, -17.6, 9.6, -15.2], [9.6, -12.4, 7.6, -10.8, 4.8, -10.8], [8.2, -10.8, 10.2, -8.8, 10.2, -5.8], [10.2, -2.6, 8.2, -0.6, 5.4, -0.6], [3.4, -0.6, 1.8, -1.6, 0.8, -3.8]],
  4: [[7.8, -0.6], [7.8, -7, 7.8, -13, 7.8, -19.2], [5.4, -14.8, 3, -10.4, 0.6, -6.4], [4, -6.4, 7.4, -6.4, 10.6, -6.4]],
  5: [[9.4, -19.2], [7, -19.2, 4.8, -19.2, 2.6, -19.2], [2.3, -16.6, 2.1, -13.8, 1.9, -11.2], [3, -12.4, 4.2, -12.8, 5.6, -12.8], [8.4, -12.8, 10.2, -10.4, 10.2, -6.8], [10.2, -3, 8.2, -0.6, 5.2, -0.6], [3.4, -0.6, 1.8, -1.6, 0.9, -3.2]],
  6: [[8.8, -19], [4.2, -17, 1, -12.6, 1, -6.8], [1, -2.8, 2.9, -0.6, 5.6, -0.6], [8.3, -0.6, 10.1, -2.8, 10.1, -6], [10.1, -9.2, 8.3, -11.4, 5.8, -11.4], [3.4, -11.4, 1.5, -9.6, 1, -6.8]],
  7: [[0.8, -19.2], [4, -19.2, 7.2, -19.2, 10.4, -19.2], [7.4, -13.4, 5, -7.2, 4.2, -0.6]],
  8: [[5.6, -10.4], [3, -11.2, 1.7, -12.8, 1.7, -15], [1.7, -17.6, 3.4, -19.4, 5.6, -19.4], [7.8, -19.4, 9.5, -17.6, 9.5, -15], [9.5, -12.8, 8.2, -11.2, 5.6, -10.4], [2.4, -9.2, 0.8, -7.6, 0.8, -5.2], [0.8, -2.4, 2.8, -0.6, 5.6, -0.6], [8.4, -0.6, 10.4, -2.4, 10.4, -5.2], [10.4, -7.6, 8.8, -9.2, 5.6, -10.4]],
  9: [[9.8, -13.2], [9.2, -10.4, 7.7, -8.6, 5.3, -8.6], [2.7, -8.6, 0.9, -10.8, 0.9, -13.8], [0.9, -17.2, 2.9, -19.4, 5.5, -19.4], [8.4, -19.4, 10.1, -16.8, 10.1, -13], [10.1, -7, 7.2, -2.4, 2.8, -0.6]],
};
// How big she writes them, how far apart (px), how long one takes, and how long
// she is off with the pen to the next, hopping along (ms).
const WRITE = { scale: 1.1, step: 16.5, ms: 640, hop: 300 };
const writingMs = (year) => String(year).length * (WRITE.ms + WRITE.hop) - WRITE.hop;

// A digit's stroke as points an even way apart.
const strokes = {};
function strokeOf(digit) {
  if (strokes[digit]) return strokes[digit];
  const [start, ...curves] = DIGITS[digit].map((points) => points.map((value) => value * WRITE.scale));
  const fine = [start];
  let from = start;
  for (const [ax, ay, bx, by, x, y] of curves) {
    for (let step = 1; step <= 24; step += 1) {
      const k = step / 24;
      const [u, a, b, c] = [(1 - k) ** 3, 3 * k * (1 - k) ** 2, 3 * k * k * (1 - k), k ** 3];
      fine.push([u * from[0] + a * ax + b * bx + c * x, u * from[1] + a * ay + b * by + c * y]);
    }
    from = [x, y];
  }
  const lengths = [0];
  for (let i = 1; i < fine.length; i += 1) {
    lengths.push(lengths[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  }
  const all = lengths[lengths.length - 1];
  const count = Math.ceil(all / 0.8);
  let at = 0;
  strokes[digit] = Array.from({ length: count + 1 }, (_, index) => {
    const along = (index / count) * all;
    while (at < fine.length - 2 && lengths[at + 1] < along) at += 1;
    const k = clamp((along - lengths[at]) / (lengths[at + 1] - lengths[at] || 1));
    return [mix(fine[at][0], fine[at + 1][0], k), mix(fine[at][1], fine[at + 1][1], k)];
  });
  return strokes[digit];
}
// How far a digit's stroke has got: slower into it and out of it.
const drawnBy = (k) => mix(k, ease(k), 0.6);
// Where the pen is, ms into writing the year, from the first digit's foot;
// between digits it swings over to where the next one starts.
function penAt(year, ms) {
  const digits = String(year);
  const index = clamp(Math.floor(ms / (WRITE.ms + WRITE.hop)), 0, digits.length - 1);
  const into = clamp(ms - index * (WRITE.ms + WRITE.hop), 0, WRITE.ms + WRITE.hop);
  const points = strokeOf(digits[index]);
  const x = index * WRITE.step;
  if (into <= WRITE.ms || index === digits.length - 1) {
    const along = drawnBy(clamp(into / WRITE.ms)) * (points.length - 1);
    const at = Math.min(points.length - 2, Math.floor(along));
    return [x + mix(points[at][0], points[at + 1][0], along - at), mix(points[at][1], points[at + 1][1], along - at)];
  }
  const last = points[points.length - 1];
  const next = strokeOf(digits[index + 1])[0];
  const k = ease((into - WRITE.ms) / WRITE.hop);
  return [x + mix(last[0], next[0] + WRITE.step, k), mix(last[1], next[1], k) - 5 * Math.sin(Math.PI * k)];
}
// The line drawn by then, a path for each digit.
function trailOf(year, ms) {
  return [...String(year)].map((digit, index) => {
    const k = clamp((ms - index * (WRITE.ms + WRITE.hop)) / WRITE.ms);
    if (k <= 0) return null;
    const points = strokeOf(digit);
    const count = Math.max(2, Math.round(drawnBy(k) * (points.length - 1)) + 1);
    return points
      .slice(0, count)
      .map(([x, y], i) => `${i ? 'L' : 'M'}${(x + index * WRITE.step).toFixed(1)} ${y.toFixed(1)}`)
      .join('');
  });
}

const GOLD = ['#E3B655', '#EBC26C', '#E8A65A'];
const twinkle = (x, y, r) =>
  `M${x} ${y - r}Q${x + r * 0.16} ${y - r * 0.16} ${x + r} ${y}Q${x + r * 0.16} ${y + r * 0.16} ${x} ${y + r}Q${x - r * 0.16} ${y + r * 0.16} ${x - r} ${y}Q${x - r * 0.16} ${y - r * 0.16} ${x} ${y - r}z`;

// A sparkler, from her paw to its tip (its places from the first digit's foot,
// at (0, 0)), and what it has written: the year (text), t ms after she began
// (null: not yet). Its tip sparks as strongly as it is lit (0 to 1), flickering
// by the clock (count, ms); in the end the writing comes apart into falling
// sparks (gone, 0 to 1).
function Sparkler({ text = '2027', t = null, count = 0, paw = [0, 0], tip, lit = 0, gone = 0 }) {
  const [px, py] = tip ?? penAt(text, t ?? 0);
  const [hx, hy] = paw;
  const trail = t == null || gone >= 1 ? [] : trailOf(text, t);
  const beat = Math.floor(count / 70);
  const left = clamp(1 - gone * 2.2);
  const written = t != null && t >= writingMs(text);
  const on = (k) => `${mix(hx, px, k).toFixed(2)} ${mix(hy, py, k).toFixed(2)}`;
  return (
    <g>
      {trail.map(
        (d, index) =>
          d && (
            <g key={index} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={left}>
              <path d={d} stroke="white" strokeWidth="6.8" opacity="0.75" />
              <path d={d} stroke="#F8DFA4" strokeWidth="4.8" opacity="0.55" />
              <path d={d} stroke="#DDA945" strokeWidth="2.4" />
              <path d={d} stroke="#FFF3D2" strokeWidth="0.8" />
            </g>
          ),
      )}
      {gone > 0 &&
        gone < 1 &&
        [...text].flatMap((digit, index) =>
          strokeOf(digit)
            .filter((_, n) => n % 5 === 0)
            .map(([x, y], n) => {
              const [a, b] = [scatter(index + 1, n), scatter(n, index + 7)];
              const fall = clamp(gone * 1.25 - 0.25 * a);
              return (
                <circle
                  key={`${index}-${n}`}
                  cx={x + index * WRITE.step + (a - 0.5) * 15 * fall}
                  cy={y - 5 * fall * b + 34 * fall * fall * (0.6 + 0.6 * b)}
                  r={1.25 - 0.7 * fall}
                  fill={GOLD[n % 3]}
                  opacity={(1 - fall) * clamp(gone * 6)}
                />
              );
            }),
        )}
      {/* The bare wire, held a little way up, and its coating. */}
      <path d={`M${on(-0.12)}L${on(1)}`} stroke="#B5A48F" strokeWidth="1.1" strokeLinecap="round" />
      <path d={`M${on(0.42)}L${on(1)}`} stroke="#8E8174" strokeWidth="2" strokeLinecap="round" />
      {lit > 0 && (
        <g>
          <circle cx={px} cy={py} r={10 * lit} fill="#FFE7AE" opacity="0.35" />
          <circle cx={px} cy={py} r={5.5 * lit} fill="#FFE9B8" opacity="0.6" />
          {Array.from({ length: 11 }, (_, index) => {
            const angle = ((index + scatter(beat, index)) / 11) * 2 * Math.PI;
            const long = (4 + 7 * scatter(index, beat)) * lit;
            const [ex, ey] = [px + Math.cos(angle) * long, py + Math.sin(angle) * long];
            return (
              <g key={index} stroke={GOLD[(index + beat) % 3]} strokeWidth="0.8" strokeLinecap="round">
                <path d={`M${px + Math.cos(angle) * 1.4} ${py + Math.sin(angle) * 1.4}L${ex} ${ey}`} />
                {index % 3 === 0 && <path d={twinkle(ex, ey, 1.7)} fill={GOLD[index % 3]} stroke="none" />}
              </g>
            );
          })}
          <circle cx={px} cy={py} r={1.8 * lit} fill="#FFF8E4" />
          {/* Sparks shed along the way, falling. */}
          {Array.from({ length: 13 }, (_, n) => {
            const born = beat - n;
            const age = (count - born * 70) / 1000;
            const [ox, oy] = t != null && !written ? penAt(text, t - age * 1000) : [px, py];
            const angle = -Math.PI * (0.1 + 0.8 * scatter(born, 3));
            const pace = 14 + 26 * scatter(born, 5);
            return (
              <circle
                key={born}
                cx={ox + Math.cos(angle) * pace * age}
                cy={oy + Math.sin(angle) * pace * age + 48 * age * age}
                r={1.1 - 0.6 * age}
                fill={GOLD[((born % 3) + 3) % 3]}
                opacity={clamp(1 - age / 0.9) * lit}
              />
            );
          })}
        </g>
      )}
      {/* The year finished, it glints here and there. */}
      {written &&
        left > 0 &&
        [
          [-3, -18, 0],
          [30, -26, 1.9],
          [50, 3, 3.4],
          [66, -16, 5],
        ].map(([x, y, phase]) => (
          <path
            key={phase}
            d={twinkle(x, y, 3.6 * Math.max(0, Math.sin(count / 210 + phase)))}
            fill="#E3B655"
            opacity={left}
          />
        ))}
    </g>
  );
}

// --- The first sunrise ------------------------------------------------------

// A little view that comes up along the edge, its middle at (0, 0): the sun
// rising (t, 0 to 1) from behind far hills, mist drifting over them (count,
// ms), and two birds crossing. It fades out at either end.
const VIEW = { half: 84, high: 90 };
function Sunrise({ t = 0, count = 0 }) {
  const cy = 21 - 45 * t;
  const day = clamp(t * 1.5);
  const drift = (count / 1000) * 2.4;
  const mist = (x, y, w, h, opacity) => (
    <rect x={x} y={y} width={w} height={h} rx={h / 2} fill="url(#cat-mist)" opacity={opacity} />
  );
  const wing = 1.7 + 1.1 * Math.sin(count / 130);
  return (
    <g>
      <defs>
        <radialGradient id="cat-dawn" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="82" gradientTransform="scale(1 0.8)">
          <stop offset="0" stopColor="#FBD3A2" stopOpacity="0.95" />
          <stop offset="0.38" stopColor="#FBDDC4" stopOpacity="0.72" />
          <stop offset="0.72" stopColor="#F7E8E4" stopOpacity="0.4" />
          <stop offset="1" stopColor="#F4EEF2" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="cat-sunrise" cx="0.42" cy="0.36" r="0.75">
          <stop offset="0" stopColor="#FFF3CF" />
          <stop offset="1" stopColor="#F8C67C" />
        </radialGradient>
        <linearGradient id="cat-mist">
          <stop offset="0" stopColor="white" stopOpacity="0" />
          <stop offset="0.35" stopColor="white" />
          <stop offset="0.65" stopColor="white" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="cat-view-ends">
          <stop offset="0" stopColor="white" stopOpacity="0" />
          <stop offset="0.24" stopColor="white" />
          <stop offset="0.76" stopColor="white" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <mask id="cat-view" maskUnits="userSpaceOnUse" x={-VIEW.half} y={-VIEW.high} width={2 * VIEW.half} height={VIEW.high}>
          <rect x={-VIEW.half} y={-VIEW.high} width={2 * VIEW.half} height={VIEW.high} fill="url(#cat-view-ends)" />
        </mask>
      </defs>
      <g mask="url(#cat-view)">
        <rect
          x={-VIEW.half}
          y={-VIEW.high}
          width={2 * VIEW.half}
          height={VIEW.high}
          fill="url(#cat-dawn)"
          opacity={0.3 + 0.7 * day}
        />
        {/* Its light, in soft rays, once it is well up. */}
        <g stroke="#F6CF93" strokeWidth="1.8" strokeLinecap="round" opacity={clamp(t * 2.4 - 1.2) * 0.85}>
          {Array.from({ length: 14 }, (_, index) => {
            const angle = (index / 14) * 2 * Math.PI + count / 9000;
            const long = index % 2 ? 4 : 7;
            return (
              <path
                key={index}
                d={`M${Math.cos(angle) * 23} ${cy + Math.sin(angle) * 23}l${Math.cos(angle) * long} ${Math.sin(angle) * long}`}
              />
            );
          })}
        </g>
        <circle cx="0" cy={cy} r="18" fill="url(#cat-sunrise)" stroke="#EDB571" strokeWidth="1.1" />
        <path d="M-84 0V-7C-66-17-52-15-38-9-24-4-14-6-2-9 14-13 28-19 44-15 58-11 70-8 84-9V0z" fill="#CDD5E1" />
        {mist(-66 + drift, -10.4, 58, 5, 0.85)}
        {mist(2 - drift, -8.2, 66, 4.6, 0.8)}
        <path d="M-84 0V-3C-64-9-44-8-26-4-8-1 8-3 24-6 44-9 64-6 84-2V0z" fill="#B9C8C6" />
        {mist(-44 - drift * 0.6, -4.4, 74, 4, 0.7)}
        {/* Birds. */}
        {t > 0.3 &&
          [
            [0, 0, 1],
            [9, 5, 0.8],
          ].map(([dx, dy, size]) => (
            <path
              key={dx}
              d={`M-4-${wing}Q-1.6-${wing * 0.7} 0 0Q1.6-${wing * 0.7} 4-${wing}`}
              transform={`translate(${mix(-72, 62, clamp((t - 0.3) / 0.7)) - dx} ${-56 + dy + 3 * Math.sin(count / 600 + dx)}) scale(${size})`}
              fill="none"
              stroke="#8D93A6"
              strokeWidth="1.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
      </g>
    </g>
  );
}

// --- The calendar -----------------------------------------------------------

const PAPER = { fill: '#FFFDF9', edge: '#CDBDA6' };
const words = (x, y, text, size, fill, extra = {}) => (
  <text
    x={x}
    y={y}
    textAnchor="middle"
    fontFamily="JetBrains Mono, monospace"
    fontSize={size}
    fontWeight="700"
    fill={fill}
    {...extra}
  >
    {text}
  </text>
);

// A tear-off calendar standing at (0, 0), the new year (text) on its block;
// the old one is on the leaf over it (Leaf, its middle LEAF.up above this).
function Calendar({ text = '2027' }) {
  return (
    <g>
      <path d="M-15 0h30l-3-4.6h-24z" fill="#E2C091" stroke="#C49A62" strokeWidth="1" strokeLinejoin="round" />
      <rect x="-17.4" y="-41" width="34.8" height="37" rx="2.6" fill="#F3E9DB" stroke={PAPER.edge} strokeWidth="1" />
      <rect x="-17.4" y="-42" width="34.8" height="36.6" rx="2.6" fill={PAPER.fill} stroke={PAPER.edge} strokeWidth="1" />
      {words(0, -14.6, text, 12, '#CF7A66')}
      <path d={twinkle(-10.6, -26.6, 2.2)} fill="#E8C98A" />
      <path d={twinkle(11, -9.6, 1.8)} fill="#E8C98A" />
      <path
        d="M-17.4 -31.6v-7.8a2.6 2.6 0 0 1 2.6-2.6h29.6a2.6 2.6 0 0 1 2.6 2.6v7.8z"
        fill="#DF9A90"
        stroke="#C67F75"
        strokeWidth="1"
        strokeLinejoin="round"
      />
      {[-9, 9].map((x) => (
        <g key={x}>
          <circle cx={x} cy="-37.4" r="1.8" fill="#FBF1EC" />
          <path d={`M${x} -37.6v-6.2`} stroke="#9AA6B4" strokeWidth="1.7" strokeLinecap="round" />
        </g>
      ))}
    </g>
  );
}

// The old year's leaf (text), its middle at (0, 0): on the calendar, its lower
// corner to one side (side, -1 or 1) lifting as she paws at it (fold, 0 to 1);
// then torn off along its top (torn, 0 to 1), bowing one way and the other as
// it flutters down (t, -1 to 1); then hung over her head (drape, 0 to 1).
const LEAF = { half: 16, high: 12.5, up: 18.6 };
// Folded over along a line from up its side to along its foot, the corner
// lands mirrored over that line: the line's two ends, and the corner.
function foldOf(side, fold) {
  const { half, high } = LEAF;
  const [up, along] = [high - 17 * fold, side * (half - 21 * fold)];
  const [nx, ny] = [high - up, side * half - along];
  const f = (2 * (high - up) * ny) / (nx * nx + ny * ny || 1);
  return [
    [side * half, up],
    [along, high],
    // (Mirrored over the line through the two of them.)
    [side * half - side * Math.abs(f * nx), high - Math.abs(f * ny)],
  ];
}
function Leaf({ text = '2026', side = 1, fold = 0, torn = 1, t = 0, drape = 0 }) {
  const clip = useClip();
  const { half, high } = LEAF;
  // Where a spot on the flat leaf is now, bowed and draped.
  const at = ([x, y]) => {
    const [u, v] = [x / half, y / high];
    return `${(x * (1 + 0.1 * drape) + 2.6 * t * (1 - v * v)).toFixed(2)} ${(y * (1 - 0.24 * drape) + 2.6 * t * (1 - u * u) + 7 * drape * u * u).toFixed(2)}`;
  };
  const line = (from, to, count, jag = 0) =>
    Array.from({ length: count }, (_, index) => [
      mix(from[0], to[0], index / count),
      mix(from[1], to[1], index / count) + (index % 2 ? jag : 0),
    ]);
  const [a, b, corner] = foldOf(side, fold);
  const foot = [
    [half, high],
    [-half, high],
  ];
  // Round it from its top left, the folded corner's place cut across.
  const round = [
    ...line([-half, -high], [half, -high], 12, 1.5 * torn),
    ...(side > 0
      ? [...line([half, -high], a, 6), ...line(a, b, 5), ...line(b, foot[1], 6), ...line(foot[1], [-half, -high], 6)]
      : [...line([half, -high], foot[0], 6), ...line(foot[0], b, 6), ...line(b, a, 5), ...line(a, [-half, -high], 6)]),
  ];
  const d = `M${round.map(at).join('L')}z`;
  return (
    <g>
      <clipPath id={clip}>
        <path d={d} />
      </clipPath>
      <path d={d} fill="#FBF6EE" stroke={PAPER.edge} strokeWidth="0.9" strokeLinejoin="round" />
      <g clipPath={`url(#${clip})`}>{words(0.8 * t, 4 + 1.6 * t - 0.8 * drape, text, 12, '#A69A90')}</g>
      {fold > 0.02 && (
        <path
          d={`M${[...line(a, b, 5), ...line(b, corner, 5), ...line(corner, a, 5)].map(at).join('L')}z`}
          fill="#EADFCE"
          stroke={PAPER.edge}
          strokeWidth="0.9"
          strokeLinejoin="round"
        />
      )}
    </g>
  );
}

// --- Kagami mochi -----------------------------------------------------------

// What a kagami mochi is built of, each its bottom middle at (0, 0): the
// little wooden stand it is offered on, a white paper edged in red over its
// front; the big rice cake and the smaller one that goes on it, squashed flat
// or springing up tall (t, 1 to -1); and the bitter orange on top.
const CAKES = { big: { half: 33, high: 16 }, small: { half: 27, high: 14 } };
const STAND_HIGH = 11;
// How high the top of a cake is, squashed by t.
const cakeHigh = (variant, t = 0) => CAKES[variant].high * (1 - 0.24 * t);
function Kagami({ variant = 'big', t = 0 }) {
  if (variant === 'stand') {
    return (
      <g strokeLinejoin="round">
        <path d="M-21 0l1.6-8.6h38.8L21 0z" fill="#EBD3A9" stroke="#C9A56E" strokeWidth="1.1" />
        <rect x="-31" y={-STAND_HIGH} width="62" height="3.2" rx="1.2" fill="#F3E0BC" stroke="#C9A56E" strokeWidth="1.1" />
        <path d="M-17-10.6h34L0-0.8z" fill="#FFFDF9" stroke="#DF9A90" strokeWidth="1.5" />
      </g>
    );
  }
  const w = CAKES[variant].half * (1 + 0.12 * t);
  const h = cakeHigh(variant, t);
  return (
    <g>
      <path
        d={`M${-w} ${-h * 0.42}C${-w} ${-h * 0.92} ${-w * 0.56} ${-h} 0 ${-h}S${w} ${-h * 0.92} ${w} ${-h * 0.42}C${w} ${-h * 0.06} ${w * 0.7} 0 0 0S${-w} ${-h * 0.06} ${-w} ${-h * 0.42}z`}
        fill="#FDF9F5"
        stroke="#D9C9BD"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d={`M${-w * 0.84} ${-h * 0.2}Q0 ${h * 0.02} ${w * 0.84} ${-h * 0.2}`}
        fill="none"
        stroke="#EFE4DB"
        strokeWidth={h * 0.17}
        strokeLinecap="round"
      />
      <path
        d={`M${-w * 0.74} ${-h * 0.66}Q${-w * 0.5} ${-h * 0.86} ${-w * 0.24} ${-h * 0.87}`}
        fill="none"
        stroke="white"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </g>
  );
}
function Mikan() {
  return (
    <g strokeLinejoin="round">
      <circle cx="0" cy="-6.4" r="6.6" fill="#F0A95A" stroke="#D08A3E" strokeWidth="1.1" />
      <path d="M-3.8-9.2q1.4-2 3.6-2.2" fill="none" stroke="#FAD39C" strokeWidth="1.3" strokeLinecap="round" />
      <path d="M0-12.4v-2.4" stroke="#8A7A4E" strokeWidth="1.3" strokeLinecap="round" />
      <path d="M0.2-14.2q3.6-4 8-2.2-2.6 4.2-8 2.2z" fill="#A5C48C" stroke="#7FA468" strokeWidth="0.9" />
      <path d="M1.4-14.6q3-1.4 5.4-1.4" fill="none" stroke="#7FA468" strokeWidth="0.6" strokeLinecap="round" />
    </g>
  );
}

// --- Resolutions ------------------------------------------------------------

// Two of these a time, and always the last one, which she keeps in her sleep.
const RESOLUTIONS = ['bigger batches', 'lower loss', 'more layers', 'longer proofs', 'warm starts', 'fewer crumbs'];
const LAST_ONE = 'early stopping';
// The list's near edge is at x = 0, its foot at y = 0; each line's box is here.
const LIST = { width: 104, top: -66, foot: -5, box: 10, rows: [-41, -28, -15] };
const pawPrint = (x, y, size, turn = 0) => (
  <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${size})`} fill="#DD8F84">
    <path d="M0 0.2c1.9 0 3.6 1.8 3.4 3.3-.2 1.3-1.9 1.2-3.4 1.2s-3.2.1-3.4-1.2C-3.6 2-1.9.2 0 .2z" />
    <ellipse cx="-3.9" cy="-0.6" rx="1.1" ry="1.5" transform="rotate(-24 -3.9 -0.6)" />
    <ellipse cx="-1.5" cy="-2.4" rx="1.1" ry="1.6" transform="rotate(-8 -1.5 -2.4)" />
    <ellipse cx="1.5" cy="-2.4" rx="1.1" ry="1.6" transform="rotate(8 1.5 -2.4)" />
    <ellipse cx="3.9" cy="-0.6" rx="1.1" ry="1.5" transform="rotate(24 3.9 -0.6)" />
  </g>
);
// The year's resolutions (lines) on a sheet of paper on a little easel, let
// down from its top (t, 0 to 1): a box by each, stamped with a paw print once
// it is seen to (count: how many; a part of one as it is pressed on).
function Resolutions({ text = '2027', lines = [...RESOLUTIONS.slice(0, 2), LAST_ONE], t = 1, count = 0 }) {
  const clip = useClip();
  const { width, top, foot, box, rows } = LIST;
  const high = mix(6, foot - top, t);
  return (
    <g>
      <path d={`M18 0l5-10M${width - 18} 0l-5-10`} stroke="#C49A62" strokeWidth="2.2" strokeLinecap="round" />
      <path
        d={`M24-6V${top + 3}M${width - 24}-6V${top + 3}`}
        stroke="#D9B98A"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <rect x="13" y="-7.4" width={width - 26} height="3" rx="1.4" fill="#E2C091" stroke="#C49A62" strokeWidth="0.9" />
      <clipPath id={clip}>
        <rect x="-2" y={top} width={width + 4} height={high} />
      </clipPath>
      <rect x="0" y={top} width={width} height={high} rx="2.4" fill={PAPER.fill} stroke={PAPER.edge} strokeWidth="1" />
      <g clipPath={`url(#${clip})`}>
        {words(width / 2, top + 11.6, `${text} goals`, 8.6, '#CF7A66')}
        <path d={`M14 ${top + 15.4}H${width - 14}`} stroke="#EFD9CF" strokeWidth="0.9" strokeLinecap="round" />
        {lines.map((line, index) => {
          const y = rows[index];
          const stamped = clamp(count - index);
          return (
            <g key={line}>
              <rect x={box - 4.4} y={y - 4.4} width="8.8" height="8.8" rx="2" fill="white" stroke="#C9BBA8" strokeWidth="1" />
              {stamped > 0 && pawPrint(box, y - 0.6, 1.85 - 0.65 * stamped, index % 2 ? 9 : -10)}
              {words(box + 9, y + 3, line, 8.6, stamped >= 1 ? '#A69A90' : '#6B5F58', {
                textAnchor: 'start',
                fontWeight: 500,
              })}
            </g>
          );
        })}
      </g>
      {/* Its foot, rolled up till it is all let down. */}
      <rect
        x="-1.4"
        y={top + high - 3.4}
        width={width + 2.8}
        height={5.6 - 2.4 * t}
        rx="2.4"
        fill="#F3E9DB"
        stroke={PAPER.edge}
        strokeWidth="1"
      />
    </g>
  );
}

// For CatThings: each thing, how far it reaches round its base, and how far
// above its base what rolls turns about.
export const NEW_YEAR_THINGS = {
  sparkler: Sparkler,
  sunrise: Sunrise,
  calendar: Calendar,
  leaf: Leaf,
  kagami: Kagami,
  mikan: Mikan,
  resolutions: Resolutions,
};
export const NEW_YEAR_REACH = {
  sparkler: 82,
  sunrise: 90,
  calendar: 46,
  leaf: 22,
  kagami: 40,
  mikan: 20,
  resolutions: 108,
};
export const NEW_YEAR_MIDDLE = { mikan: 6.4 };

// --- What she does ----------------------------------------------------------

// The room each needs along a panel's edge, px.
export const NEW_YEAR_ROOM = { sparkler: 180, sunrise: 200, calendar: 190, kagami: 240, resolutions: 260 };
// Her paws behind her back as she gets up (or sits down again), and by her side
// up on her hind legs; as BothArms (BakeryCat.jsx) has them.
const BEHIND = [[54, 74], [66, 74], 0];
const HIP = [34, 74];
const mixArms = (from, to, k) => [
  [0, 1].map((axis) => mix(from[0][axis], to[0][axis], k)),
  [0, 1].map((axis) => mix(from[1][axis], to[1][axis], k)),
  mix(from[2], to[2], k),
];
// Dying away after a knock: a cake's wobble, s seconds after it was landed on.
const spring = (s) => Math.exp(-4.5 * s) * Math.cos(2 * Math.PI * 2.3 * s);
// Going through places in turn ([ms, value], a value a number or [x, y]), ms in.
function through(keys, ms) {
  const next = keys.findIndex(([at]) => at > ms);
  if (next === 0) return keys[0][1];
  if (next < 0) return keys[keys.length - 1][1];
  const [[from, a], [to, b]] = [keys[next - 1], keys[next]];
  const k = ease((ms - from) / (to - from));
  return Array.isArray(a) ? a.map((value, axis) => mix(value, b[axis], k)) : mix(a, b, k);
}

// Each a run of steps, as RoamingCat.jsx's own doings are (its script), with
// what they need of it: how things stand (state), her sayings and things, and
// her edge. unit: px to one of her drawing's.
export function newYearDoings({ state, say, putThing, onEdge, edgeNow, roomy, hop, tiltHead, unit }) {
  const greet = () => say('happy new year!');
  // Where she has a paw, for a spot on the page: its place in her drawing.
  const pawTo = (x, y) => [
    60 - (state.facing * (x - state.x)) / unit,
    88 + (y - state.y + state.lift) / unit,
  ];
  // And the other way about.
  const spotOf = ([x, y]) => [state.x - state.facing * (x - 60) * unit, state.y - state.lift - (88 - y) * unit];
  const walkTo = (to) => (Math.abs(to - state.x) > 8 ? [{ to }] : []);
  // Up on her hind legs with both paws in the air, two hops for joy; and down.
  const hooray = (start) => [
    {
      pose: 'arms',
      mood: 'purring',
      ms: 260,
      t: (step, time, k) => mixArms(BEHIND, HANDS_UP, ease(k)),
    },
    {
      pose: 'arms',
      mood: 'purring',
      ms: 1500,
      t: HANDS_UP,
      start,
      frame: (step, time, k) => (state.lift = k < 0.56 ? 12 * Math.abs(Math.sin((2 * Math.PI * k) / 0.56)) : 0),
    },
    {
      pose: 'arms',
      mood: 'purring',
      ms: 280,
      t: (step, time, k) => mixArms(HANDS_UP, BEHIND, ease(k)),
    },
  ];

  return {
    // Up on her hind legs, a sparkler from behind her back: it fizzes alight,
    // and she writes the new year in the air with it, hopping along a step for
    // each digit, her eyes on its tip. She looks up at it, glinting over her;
    // then hooray, as it falls apart into sparks.
    sparkler: () => {
      const text = String(yearGreeted());
      const far = (text.length - 1) * WRITE.step;
      const edge = edgeNow();
      const start = clamp(state.x - far / 2, edge.left + 50, Math.max(edge.left + 50, edge.right - 56 - far));
      // Its first digit's foot. It ends up over her.
      const at = [start + 24, state.y - 59];
      const long = 38;
      // Her paw, for its tip there: she turns her wrist more than she moves her arm.
      const held = ([x, y], index) => {
        const lean = ((12 + 1.4 * (x - index * WRITE.step - 6)) * Math.PI) / 180;
        return [x - long * Math.sin(lean), y + long * Math.cos(lean)];
      };
      const first = held(penAt(text, 0), 0);
      const last = penAt(text, writingMs(text));
      let began = 0;
      // The sparkler, held in her right paw at a place in her drawing, leaning
      // so far (degrees).
      const inPaw = (place, lean, extra) => {
        const [x, y] = spotOf(place);
        const paw = [x - at[0], y - at[1]];
        const turn = (lean * Math.PI) / 180;
        const tip = [paw[0] + long * Math.sin(turn), paw[1] - long * Math.cos(turn)];
        putThing({ kind: 'sparkler', id: 'sparkler', x: at[0], y: at[1], text, paw, tip, ...extra });
        return tip;
      };
      const watchTip = (step) => step.tip && { x: at[0] + step.tip[0], y: at[1] + step.tip[1] };
      const leanAt = (index, [x]) => 12 + 1.4 * (x - index * WRITE.step - 6);
      return [
        ...walkTo(start),
        { pose: 'sit', ms: 420, start: () => (state.facing = -1) },
        {
          pose: 'arms',
          mood: 'content',
          ms: 380,
          t: (step) => step.arms,
          start: (step) => {
            state.x = start;
            step.ready = [HIP, pawTo(at[0] + first[0], at[1] + first[1]), 1];
          },
          frame: (step, time, k) => {
            step.arms = mixArms(BEHIND, step.ready, ease(k));
            step.tip = inPaw(step.arms[1], leanAt(0, penAt(text, 0)) * ease(k), { count: time });
          },
          watch: watchTip,
        },
        {
          pose: 'arms',
          mood: 'content',
          ms: 620,
          t: (step) => step.arms,
          start: (step) => {
            step.arms = [HIP, pawTo(at[0] + first[0], at[1] + first[1]), 1];
            say('fzzz');
          },
          frame: (step, time, k) => {
            const lit = through([[0, 0], [0.25, 0], [0.55, 1.35], [0.9, 1]], k);
            step.tip = inPaw(step.arms[1], leanAt(0, penAt(text, 0)), { count: time, lit });
          },
          watch: watchTip,
        },
        {
          pose: 'arms',
          mood: 'content',
          ms: writingMs(text),
          t: (step) => step.arms,
          start: (step, time) => (began = time),
          frame: (step, time) => {
            const ms = time - began;
            const index = Math.min(text.length - 1, Math.floor(ms / (WRITE.ms + WRITE.hop)));
            const off = index < text.length - 1 ? clamp((ms - index * (WRITE.ms + WRITE.hop) - WRITE.ms) / WRITE.hop) : 0;
            state.x = start + (index + ease(off)) * WRITE.step;
            state.lift = 6 * Math.sin(Math.PI * off);
            step.tip = penAt(text, ms);
            // (Hopping on, the pen keeps up with her.)
            const paw = held(step.tip, index + ease(off));
            step.arms = [HIP, pawTo(at[0] + paw[0], at[1] + paw[1]), 1];
            putThing({ kind: 'sparkler', id: 'sparkler', x: at[0], y: at[1], text, paw, tip: step.tip, t: ms, count: time, lit: 1 });
          },
          watch: watchTip,
        },
        // Looking up at it, the sparkler burning down by her side.
        {
          pose: 'arms',
          mood: 'content',
          ms: 1300,
          t: (step) => step.arms,
          start: (step) => {
            const paw = held(last, text.length - 1);
            step.from = pawTo(at[0] + paw[0], at[1] + paw[1]);
          },
          frame: (step, time, k) => {
            const on = ease(clamp(k * 1.8));
            step.arms = [HIP, [mix(step.from[0], 90, on), mix(step.from[1], 62, on)], 1];
            inPaw(step.arms[1], mix(leanAt(text.length - 1, last), 38, on), {
              t: time - began,
              count: time,
              lit: k < 0.62 ? 1 : 1 - ease((k - 0.62) / 0.38),
            });
          },
          watch: () => ({ x: at[0] + far / 2 + 6, y: at[1] - 12 }),
        },
        // Hooray!
        {
          pose: 'arms',
          mood: 'purring',
          ms: 1900,
          t: (step) => step.arms,
          start: (step) => (step.from = state.x),
          frame: (step, time, k) => {
            const up = ease(clamp(k * 6));
            step.arms = mixArms([HIP, [90, 62], 1], HANDS_UP, up);
            // (A last hop to right under it.)
            state.x = mix(step.from, at[0] + far / 2 + 6, ease(clamp(k * 4)));
            state.lift = k < 0.5 ? 13 * Math.abs(Math.sin((2 * Math.PI * k) / 0.5)) : 0;
            inPaw(step.arms[1], mix(38, 20, up), { t: time - began, count: time, gone: clamp((k - 0.06) / 0.7) });
            if (k > 0.3 && !step.greeted) {
              step.greeted = true;
              greet();
            }
          },
        },
        {
          pose: 'arms',
          mood: 'purring',
          ms: 340,
          t: (step) => step.arms,
          frame: (step, time, k) => {
            step.arms = mixArms(HANDS_UP, BEHIND, ease(k));
            inPaw(step.arms[1], 20 * (1 - ease(k)), { count: time });
          },
        },
        { pose: 'sit', mood: 'purring', ms: 1100, start: () => (putThing(null), say('heart')) },
      ];
    },

    // Up in time for the first sunrise: a little view comes up along her edge,
    // and she turns her back to you to watch it, over misty hills, birds going
    // by; then round again, purring.
    sunrise: () => {
      const dir = roomy();
      const edge = edgeNow();
      const sun = clamp(state.x + dir * 44, edge.left + 80, edge.right - 80);
      const to = onEdge(sun - dir * 44);
      const year = yearGreeted();
      let began = 0;
      const view = (time, t, extra) =>
        putThing({ kind: 'sunrise', id: 'sunrise', x: sun, y: state.y, t, count: time - began, ...extra });
      const watch = () => ({ x: sun, y: state.y - 40 });
      return [
        ...walkTo(to),
        {
          pose: 'sit',
          mood: 'drowsy',
          ms: 900,
          start: (step, time) => {
            state.facing = dir;
            began = time;
            say('…');
          },
          // (Coming up slowly.)
          frame: (step, time, k) => view(time, 0, { opacity: k < 0.12 ? 0 : 1 }),
        },
        { pose: 'sit', mood: 'content', ms: 420, start: () => say('!'), frame: (step, time) => view(time, 0), watch },
        { pose: 'turn', ms: 640, t: (step, time, k) => ease(k), frame: (step, time, k) => view(time, 0.06 * k) },
        {
          pose: 'turn',
          ms: 5200,
          t: 1,
          start: () => say(`${year} is rising`),
          frame: (step, time, k) => {
            view(time, mix(0.06, 1, ease(clamp(k * 1.12))));
            if (k > 0.42 && !step.said) {
              step.said = true;
              say('a fresh epoch');
            }
            if (k > 0.66 && !step.tilted) {
              step.tilted = true;
              tiltHead();
            }
          },
        },
        { pose: 'turn', ms: 560, t: (step, time, k) => 1 - ease(k), frame: (step, time) => view(time, 1) },
        { pose: 'sit', mood: 'purring', ms: 1900, start: greet, frame: (step, time) => view(time, 1) },
        {
          pose: 'sit',
          mood: 'purring',
          ms: 900,
          start: () => say('heart'),
          frame: (step, time) => view(time, 1, { opacity: 0 }),
        },
      ];
    },

    // A tear-off calendar, still on the old year: she paws at its corner, once,
    // twice, and off it comes. It flutters down over her head ("dark mode?");
    // she shakes it off, sees what year it is, and hooray.
    calendar: () => {
      const dir = roomy();
      const at = onEdge(state.x + dir * 100) + dir * 14;
      const to = at - dir * 40;
      const [year, old] = [String(yearGreeted()), String(yearGreeted() - 1)];
      // The corner on her side.
      const side = -dir;
      const base = { kind: 'calendar', id: 'calendar', text: year, x: at, y: 0 };
      const leaf = { kind: 'leaf', id: 'leaf', text: old, side, torn: 0, x: at, y: -LEAF.up };
      // (Off the calendar, it comes down in front of her.)
      const over = { front: true, there: true };
      // (Both kept to her edge, wherever it is by now.)
      const put = (its = {}, drop = 0, extra = {}) =>
        putThing([
          { ...base, y: state.y - drop, ...extra },
          ...(its ? [{ ...leaf, ...its, y: state.y - drop + (its.y ?? leaf.y), ...extra }] : []),
        ]);
      // Her paw on the corner, folded over so far.
      const pawOn = (fold) => {
        const [, , [x, y]] = foldOf(side, fold);
        return pawTo(at + x - dir * 1.5, state.y - LEAF.up + y - 1);
      };
      // Pawing at it: to the corner, up with it so far, and it slips from her.
      const pawing = (lift) => ({
        pose: 'paw',
        mood: 'content',
        ms: 760,
        t: (step) => step.paw,
        frame: (step, time, k) => {
          const ms = k * 760;
          const fold = through([[180, 0], [430, lift], [520, 0.06], [600, 0.14], [680, 0]], ms);
          const on = through([[0, 0], [180, 1], [430, 1], [700, 0]], ms);
          const paw = pawOn(ms < 430 ? fold : lift);
          step.paw = PAW_DOWN.map((value, axis) => mix(value, paw[axis], on));
          put({ fold });
        },
        watch: () => ({ x: at - dir * 16, y: state.y - 8 }),
      });
      const seen = () => ({ x: at, y: state.y - 20 });
      return [
        {
          pose: 'sit',
          mood: 'content',
          ms: 760,
          start: () => (state.facing = dir),
          // Let down with a little bounce.
          frame: (step, time, k) => put({}, through([[0, 46], [0.55, 0], [0.72, 5], [0.9, 0]], k)),
          watch: seen,
        },
        { to },
        { pose: 'sit', mood: 'content', ms: 460, start: () => ((state.facing = dir), say('?')), watch: seen },
        pawing(0.4),
        { pose: 'sit', mood: 'content', ms: 380, watch: seen },
        pawing(0.72),
        { pose: 'sit', mood: 'content', ms: 460, start: () => put({}), watch: seen },
        // A good grip on it, and off it comes, up into the air.
        {
          pose: 'paw',
          mood: 'content',
          ms: 700,
          t: (step) => step.paw,
          frame: (step, time, k) => {
            const ms = k * 700;
            const fold = through([[170, 0], [520, 1]], ms);
            const on = through([[0, 0], [170, 1]], ms);
            const paw = pawOn(fold);
            step.paw = PAW_DOWN.map((value, axis) => mix(value, paw[axis], on));
            put({ fold, torn: through([[430, 0], [640, 1]], ms) });
          },
          watch: () => ({ x: at - dir * 10, y: state.y - 14 }),
        },
        {
          pose: 'paw',
          mood: 'content',
          ms: 520,
          t: (step) => step.paw,
          start: (step) => {
            step.from = pawOn(1);
            say('rrrip!');
          },
          frame: (step, time, k) => {
            const up = 1 - (1 - k) ** 2;
            step.paw = through([[0, step.from], [0.34, [27, 50]], [1, PAW_DOWN]], k);
            step.leaf = { x: mix(at, to + dir * 12, up), y: mix(-LEAF.up, -104, up), rotate: dir * 24 * Math.sin(Math.PI * k) };
            put({ ...step.leaf, torn: 1, fold: 1 - ease(clamp(k * 1.6)), t: Math.sin(5 * k) });
          },
          watch: (step) => step.leaf && { x: step.leaf.x, y: state.y + step.leaf.y },
        },
        // See-sawing down, onto her head.
        {
          pose: 'sit',
          mood: 'content',
          ms: 1700,
          frame: (step, time, k) => {
            const sway = Math.cos(Math.PI * 3 * k) * (1 - k * k);
            step.leaf = {
              x: to + dir * 12 * sway * (1 + k),
              y: mix(-104, -42, k) - 5 * Math.abs(sway) * k,
              rotate: dir * 17 * sway * Math.min(1, 6 * k),
            };
            put({ ...step.leaf, ...over, torn: 1, t: Math.sin(5 + Math.PI * 3 * k) * (1 - k ** 3), drape: ease(clamp((k - 0.86) / 0.14)) });
          },
          watch: (step) => step.leaf && { x: step.leaf.x, y: state.y + step.leaf.y },
        },
        {
          pose: 'sit',
          mood: 'content',
          ms: 1900,
          frame: (step, time, k) => {
            if (k > 0.2 && !step.said) {
              step.said = true;
              say('dark mode?');
            }
            // (Settling onto her.)
            put({ ...over, x: to, y: -42 + 1.4 * Math.sin(20 * k) * Math.exp(-6 * k), torn: 1, drape: 1 });
          },
        },
        // Shaken off, away from the calendar and down past her edge.
        {
          pose: 'sit',
          mood: 'content',
          ms: 1200,
          rock: { amp: 6, freq: 6, decay: 3 },
          frame: (step, time, k) => {
            const off = clamp((k - 0.14) / 0.86);
            put({
              ...over,
              x: to - dir * (46 * (1 - (1 - off) ** 2) - 3 * Math.sin(12 * off)),
              y: mix(-42, 66, off ** 1.7),
              rotate: -dir * 34 * Math.sin(Math.PI * 0.9 * off),
              torn: 1,
              t: Math.sin(9 * off),
              drape: 1 - ease(clamp(off * 4)),
              opacity: off > 0.5 ? 0 : 1,
            });
          },
        },
        { pose: 'sit', mood: 'content', ms: 800, start: () => (put(null), say('!')), watch: seen },
        ...hooray(greet),
        { pose: 'sit', mood: 'purring', ms: 1100, start: () => (put(null, 0, { opacity: 0 }), say('heart')) },
      ];
    },

    // A kagami mochi: a stand, and two rice cakes dropped on it, plop and plop;
    // up she hops to sit on top (Mochi on mochi), and the orange on her. It is
    // all a matter of balance, till it rolls off, and down she hops.
    kagami: () => {
      const dir = roomy();
      const at = onEdge(state.x + dir * 104);
      const near = at - dir * 64;
      const out = Math.abs(onEdge(at + dir * 66) - (at + dir * 66)) < 8 ? at + dir * 66 : near;
      const fell = out === near ? dir : -dir;
      // The pile: how squashed each cake is, and how far each has yet to fall;
      // and how high its top is.
      const topOf = (big, small) => STAND_HIGH - 1 + cakeHigh('big', big) - 1 + cakeHigh('small', small) - 1;
      const pile = ({ big = 0, small = 0, bigUp = 0, smallUp = 0 } = {}, orange = null, extra = {}) =>
        putThing([
          { kind: 'kagami', variant: 'stand', id: 'stand', x: at, y: state.y, ...extra },
          ...(bigUp === null
            ? []
            : [{ kind: 'kagami', variant: 'big', id: 'big', x: at, y: state.y - STAND_HIGH + 0.4 - bigUp, t: big, ...extra }]),
          ...(bigUp === null || smallUp === null
            ? []
            : [
                {
                  kind: 'kagami',
                  variant: 'small',
                  id: 'small',
                  x: at,
                  y: state.y - STAND_HIGH + 1.4 - cakeHigh('big', big) - smallUp,
                  t: small,
                  ...extra,
                },
              ]),
          ...(orange ? [{ kind: 'mikan', id: 'mikan', front: true, ...orange }] : []),
        ]);
      const fall = 110;
      const HEAD = 26;
      // Where the orange sits on her head, leaning (degrees) one way or the other.
      const onHead = (lift, lean = 0) => ({ x: at + lean * 0.16, y: state.y - lift - HEAD + Math.abs(lean) * 0.03, rotate: lean });
      const drop = (which) => ({
        pose: 'sit',
        mood: 'content',
        ms: 900,
        frame: (step, time, k) => {
          const ms = k * 900;
          const up = fall * (1 - clamp(ms / 360) ** 2);
          const wobble = ms < 360 ? -0.25 * clamp(ms / 200) : spring((ms - 360) / 1000);
          if (which === 'big') pile({ bigUp: up, big: wobble, smallUp: null });
          else pile({ smallUp: up, small: wobble, big: ms < 360 ? 0 : 0.6 * wobble });
          step.up = up;
          if (ms > 360 && !step.landed) {
            step.landed = true;
            say('plop');
          }
        },
        watch: (step) => ({ x: at, y: state.y - (which === 'big' ? 20 : 34) - (step.up ?? fall) }),
      });
      // Up on top, the pile giving under her: how it is, time since she landed on it.
      const ride = (seconds, much = 1) => {
        const wobble = much * spring(seconds);
        state.x = at;
        state.lift = topOf(0.8 * wobble, wobble);
        return { big: 0.8 * wobble, small: wobble };
      };
      let landed = 0;
      return [
        {
          pose: 'sit',
          mood: 'content',
          ms: 560,
          start: () => {
            state.facing = dir;
            pile({ bigUp: null });
          },
          watch: () => ({ x: at, y: state.y - 8 }),
        },
        drop('big'),
        drop('small'),
        ...(Math.abs(near - state.x) > 8 ? [{ to: near }] : []),
        {
          pose: 'crouch',
          ms: 460,
          start: () => (state.facing = dir),
          rock: { amp: 2.6, freq: 5, decay: 0 },
          frame: () => pile(),
        },
        {
          ...hop(at, 26, topOf(0, 0)),
          ms: 460,
          frame: (step, time, k) => {
            hop(at, 26, topOf(0, 0)).frame(step, time, k);
            pile();
          },
        },
        {
          pose: 'crouch',
          ms: 260,
          start: (step, time) => (landed = time),
          frame: (step, time) => pile(ride((time - landed) / 1000)),
        },
        {
          pose: 'still',
          mood: 'content',
          ms: 1250,
          start: () => say('mochi on mochi'),
          frame: (step, time) => pile(ride((time - landed) / 1000)),
        },
        // The orange, from above: onto her head, the pile giving a little again.
        {
          pose: 'still',
          mood: 'content',
          ms: 420,
          frame: (step, time, k) => {
            const lift = topOf(0, 0);
            state.x = at;
            state.lift = lift;
            step.y = state.y - lift - HEAD - 120 * (1 - k * k);
            pile({}, { x: at, y: step.y });
          },
          watch: (step) => ({ x: at, y: step.y ?? state.y - 200 }),
        },
        {
          pose: 'still',
          mood: 'content',
          ms: 1900,
          start: (step, time) => ((landed = time), say('!')),
          frame: (step, time) => {
            const seconds = (time - landed) / 1000;
            const cakes = ride(seconds, 0.4);
            step.lean = 17 * Math.exp(-0.95 * seconds) * Math.sin(2 * Math.PI * 1.1 * seconds);
            pile(cakes, onHead(state.lift, step.lean));
          },
          // Eyes up at it, one way and the other.
          watch: (step) => ({ x: at + 2.2 * (step.lean ?? 0), y: state.y - state.lift - HEAD - 30 }),
        },
        {
          pose: 'still',
          mood: 'purring',
          ms: 1900,
          start: () => say('kagami Mochi!'),
          frame: () => (ride(9), pile({}, onHead(state.lift))),
        },
        { pose: 'still', mood: 'purring', ms: 1800, start: greet, frame: () => (ride(9), pile({}, onHead(state.lift))) },
        // Off it rolls, over her back, down to the edge and away along it.
        {
          pose: 'still',
          mood: 'content',
          ms: 1500,
          frame: (step, time, k) => {
            ride(9);
            const ms = k * 1500;
            const top = state.lift + HEAD;
            const down = clamp((ms - 260) / 380);
            const along = through([[0, 0], [260, 9], [640, 46], [1500, 92]], ms);
            // (With one small bounce.)
            const bounce = ms > 640 && ms < 840 ? 5 * Math.sin((Math.PI * (ms - 640)) / 200) : 0;
            const y = ms < 260 ? top - 2.5 * ease(ms / 260) : mix(top - 2.5, 0, down * down) + bounce;
            step.orange = { x: at + fell * along, y: state.y - y };
            pile({}, { ...step.orange, rotate: fell * along * 8.7, opacity: ms > 1000 ? 0 : 1 });
            if (ms > 300 && !step.said) {
              step.said = true;
              say('oop');
            }
          },
          watch: (step) => step.orange,
        },
        {
          ...hop(out, 14, 0),
          ms: 460,
          start: (step) => ((step.lifted = topOf(0, 0)), hop(out, 14, 0).start(step)),
          frame: (step, time, k) => {
            hop(out, 14, 0).frame(step, time, k);
            const wobble = -0.6 * spring((k * 460) / 1000);
            pile({ big: 0.7 * wobble, small: wobble });
          },
        },
        { pose: 'sit', mood: 'purring', ms: 1200, start: () => (pile({}, null, { opacity: 0 }), say('heart')) },
      ];
    },

    // Her resolutions, let down on an easel: she stamps the first with a jump
    // and the second with a press of her paw. The last is early stopping; she
    // looks at it, and at you, and yawns, and lies down to it.
    resolutions: () => {
      const edge = edgeNow();
      const to = clamp(state.x, edge.left + 56, Math.max(edge.left + 56, edge.right - 140));
      const near = to + 28;
      const text = String(yearGreeted());
      const [one, two] = [...RESOLUTIONS].sort(() => Math.random() - 0.5);
      const lines = [one, two, LAST_ONE];
      const list = (extra) => putThing({ kind: 'resolutions', id: 'resolutions', x: near, y: state.y, text, lines, ...extra });
      const boxOf = (row) => ({ x: near + LIST.box, y: state.y + LIST.rows[row] });
      const lineOf = (row) => () => ({ x: near + 44, y: state.y + LIST.rows[row] });
      // A paw to a line's box, pressed on it, and back, jumping up to it if it
      // is out of her reach.
      const stamp = (row, high) => ({
        pose: 'paw',
        mood: 'content',
        ms: 760,
        t: (step) => step.paw,
        frame: (step, time, k) => {
          const ms = k * 760;
          state.lift = high * Math.sin(Math.PI * clamp((ms - 130) / 460));
          const box = boxOf(row);
          const on = through([[0, 0], [300, 1], [420, 1], [700, 0]], ms);
          const [x, y] = pawTo(box.x - 2, box.y + 1);
          // (Up through the air by her side, not across her chest.)
          step.paw = [mix(PAW_DOWN[0], x, on) - 5 * Math.sin(Math.PI * on), mix(PAW_DOWN[1], y, on)];
          list({ count: row + clamp((ms - 300) / 110) });
          if (ms > 380 && !step.said) {
            step.said = true;
            say('✦');
          }
        },
        watch: () => boxOf(row),
      });
      return [
        ...walkTo(to),
        {
          pose: 'sit',
          mood: 'content',
          ms: 1150,
          start: () => (state.facing = 1),
          frame: (step, time, k) => list({ t: ease(clamp((k - 0.3) / 0.6)) }),
          watch: () => ({ x: near + 40, y: state.y - 44 }),
        },
        { pose: 'sit', mood: 'content', ms: 500, start: () => list(), watch: lineOf(0) },
        stamp(0, 10),
        { pose: 'sit', mood: 'content', ms: 420, start: () => list({ count: 1 }), watch: lineOf(1) },
        stamp(1, 0),
        { pose: 'sit', mood: 'content', ms: 1100, start: () => (list({ count: 2 }), say('…')), watch: lineOf(2) },
        { pose: 'sit', mood: 'content', ms: 700 },
        { pose: 'sit', mood: 'yawn', ms: 1300, start: () => say('starting now') },
        { pose: 'sit', mood: 'drowsy', ms: 420 },
        { pose: 'rest', mood: 'drowsy', ms: 1300 },
        {
          pose: 'sleep',
          ms: 3600,
          frame: (step, time, k) => {
            if (Math.random() < 0.012) say('z');
            // Seen to, in her sleep.
            const done = clamp((k * 3600 - 1700) / 130);
            list({ count: 2 + done });
            if (done > 0 && !step.said) {
              step.said = true;
              say('✦');
            }
          },
        },
        { pose: 'stretch', ms: 950 },
        { pose: 'sit', mood: 'content', ms: 1000, start: () => say('!'), watch: lineOf(2) },
        {
          pose: 'sit',
          mood: 'content',
          ms: 950,
          frame: (step, time, k) => list({ count: 3, t: 1 - ease(clamp(k * 2.1)), opacity: k < 0.44 ? 1 : 0 }),
          watch: () => ({ x: near + 40, y: state.y - 44 }),
        },
        {
          pose: 'sit',
          mood: 'purring',
          ms: 1900,
          start: () => (putThing(null), greet()),
          frame: (step, time, k) => (state.lift = k < 0.2 ? 9 * Math.sin((Math.PI * k) / 0.2) : 0),
        },
        { pose: 'sit', mood: 'purring', ms: 1000, start: () => say('heart') },
      ];
    },
  };
}
