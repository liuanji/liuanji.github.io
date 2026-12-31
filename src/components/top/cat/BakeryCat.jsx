import { createContext, useContext, useEffect, useState } from 'react';

// The bakery cat: a small ginger tabby each user keeps on /top. It eats one
// fish-shaped cookie per GPU-hour their jobs hold (the GPU hours on the
// leaderboard, not weighted by load), shows how well it has eaten over the
// last three days in its mood, and grows with their GPU hours ever. Drawn in a
// 120 x 100 box with its feet on y = 88.

const FUR = '#F2BE86';
const STRIPE = '#E19A57';
const BELLY = '#FCEBD6';
const EDGE = '#C98A50';
const PINK = '#F3A7A0';
const EYE = '#3B3346';
const COOKIE = { fill: '#E39A55', edge: '#C47A35' };
const BOWL = { fill: '#9FB4E8', edge: '#7E95CF' };

// How many cookies a day fill it up: past this it is as happy as it gets, so
// heavy users get a happy cat rather than a giant one.
export const APPETITE = 24;
// Its growth, from its owner's GPU hours ever, at the bakery's milestones.
export const STAGES = [
  { key: 'kitten', label: 'Kitten', from: 0, scale: 0.62, head: 1.25 },
  { key: 'young', label: 'Young cat', from: 100, scale: 0.82, head: 1.1 },
  { key: 'grown', label: 'Grown cat', from: 1000, scale: 1, head: 1 },
  { key: 'baker', label: 'Head baker cat', from: 10000, scale: 1, head: 1, hat: true },
];

export function stageOf(hours) {
  return STAGES.filter((stage) => hours >= stage.from).pop();
}

// Its mood from the cookies of the last three days, a day's worth at a time:
// two a day (a GPU kept busy for a couple of hours) keeps hunger away, eight a
// day has it purring, and eighteen fills it to a loaf.
export function moodOf(meal) {
  const daily = (meal?.recent ?? 0) / 3;
  if (daily < 0.2) return 'napping';
  if (daily < APPETITE / 12) return 'hungry';
  if (daily < APPETITE / 3) return 'content';
  if (daily < APPETITE * 0.75) return 'purring';
  return 'loaf';
}

export const MOODS = {
  napping: { label: 'napping', title: (name) => `${name} is napping in the bread basket` },
  hungry: { label: 'hungry', title: (name) => `${name} is hungry` },
  content: { label: 'content', title: (name) => `${name} is content` },
  purring: { label: 'purring', title: (name) => `${name} is purring` },
  loaf: { label: 'a happy loaf', title: (name) => `${name} is a happy loaf` },
};

// What the roaming cat (or a scrapbook page) is dressed in for the season, if
// anything: 'halloween', 'christmas' or 'lunarnewyear' (see seasonOutfit).
export const OutfitContext = createContext(null);

// The seasons it dresses up for, by the viewer's own date: a witch's hat the
// week before Halloween, a scarf around Christmas, and a red bow round the
// Lunar New Year (its dates looked up, a few days before to a week after).
const LUNAR_NEW_YEARS = ['2027-02-06', '2028-01-26', '2029-02-13', '2030-02-03', '2031-01-23', '2032-02-11'];
export function seasonOutfit(date = new Date()) {
  const month = date.getMonth() + 1;
  const day = date.getDate();
  if ((month === 10 && day >= 24) || (month === 11 && day === 1)) return 'halloween';
  if (month === 12 && day >= 18 && day <= 27) return 'christmas';
  const today = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  for (const iso of LUNAR_NEW_YEARS) {
    const [year, m, d] = iso.split('-').map(Number);
    const away = (today - new Date(year, m - 1, d).getTime()) / 86400000;
    if (away >= -3 && away <= 7) return 'lunarnewyear';
  }
  return null;
}

// Where it looks (the roaming cat sets these while it is awake, in its
// drawing's units): its eyes dart to the pointer (--cat-iris-x, -y), the eye
// on the side it looks to narrowing a little (--cat-eye-l, -r), and its face
// turns after them, more slowly (--cat-face-x, -y): eyes, nose and mouth most,
// muzzle, cheeks and whiskers less, the stripes on its brow least, its head's
// outline and ears not at all. The catchlights hang back, as a reflection
// would. A blink is drawn in three frames: lids half down over its eyes
// (--cat-half), shut (--cat-shut, closed arcs), and half down again. Its head tilts
// now and then (--cat-tilt) when something on the page changes.
const SACCADE = 'transform 0.1s cubic-bezier(0.3, 0.7, 0.4, 1)';
const FACE = (share) => ({
  transform: `translate(calc(var(--cat-face-x, 0px) * ${share}), calc(var(--cat-face-y, 0px) * ${share}))`,
  transition: 'transform 0.38s cubic-bezier(0.45, 0, 0.3, 1)',
});
const GLINT = {
  transform: 'translate(calc(var(--cat-iris-x, 0px) * -0.55), calc(var(--cat-iris-y, 0px) * -0.55))',
  transition: SACCADE,
};
// An open eye, cx, cy, r, with its catchlights ([dx, dy, r] from its middle);
// its lid, half down, and shut.
function Iris({ cx, cy, r, side, glints }) {
  const lid = r + 0.5;
  return (
    <g
      style={{
        transform: `translate(var(--cat-iris-x, 0px), var(--cat-iris-y, 0px)) scale(var(--cat-eye-${side}, 1), 1)`,
        transformBox: 'view-box',
        transformOrigin: `${cx}px ${cy}px`,
        transition: SACCADE,
      }}
    >
      <g style={{ opacity: 'calc(1 - var(--cat-shut, 0))' }}>
        <circle cx={cx} cy={cy} r={r} fill={EYE} />
        <g style={GLINT}>
          {glints.map(([dx, dy, size]) => (
            <circle key={`${dx} ${dy}`} cx={cx + dx} cy={cy + dy} r={size} fill="white" />
          ))}
        </g>
        <g style={{ opacity: 'var(--cat-half, 0)' }}>
          <path d={`M${cx - lid} ${cy + 0.3}a${lid} ${lid} 0 0 1 ${2 * lid} 0z`} fill={FUR} />
          <path
            d={`M${cx - r - 0.3} ${cy + 0.3}q${r + 0.3} 1 ${2 * r + 0.6} 0`}
            fill="none"
            stroke={EYE}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </g>
      </g>
      <path
        d={`M${cx - r - 0.2} ${cy}q${r + 0.2} ${r * 0.95} ${2 * r + 0.4} 0`}
        fill="none"
        stroke={EYE}
        strokeWidth="1.8"
        strokeLinecap="round"
        style={{ opacity: 'var(--cat-shut, 0)' }}
      />
    </g>
  );
}
const TILT = {
  transform: 'rotate(var(--cat-tilt, 0deg))',
  transformBox: 'view-box',
  transformOrigin: '60px 50px',
  transition: 'transform 0.35s ease-in-out',
};
// Little signs of life: an ear flicking now and then (each on its own
// clock), and its whiskers twitching.
const EAR_FLICK = (side) => ({
  className: side === 'left' ? 'motion-safe:animate-cat-ear-flick' : 'motion-safe:animate-cat-ear-flick-right',
  style: { transformBox: 'view-box', transformOrigin: side === 'left' ? '47px 41px' : '73px 41px' },
});

// What it wears for the season, over its head (and round its neck).
function Outfit({ kind }) {
  if (kind === 'halloween') {
    return (
      <g>
        <path
          d="M50.5 30Q56 18 61 9q3-3.4 7.4-1.4-4 1.8-3.8 6.4Q66 22 69.6 30z"
          fill="#6E5A86"
          stroke="#54446A"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
        <path d="M51.6 27.2q8.4 1.8 16.8 0l.6 2.4q-9 2-18 0z" fill="#E39A55" />
        <ellipse cx="60" cy="30.6" rx="15" ry="3" fill="#6E5A86" stroke="#54446A" strokeWidth="1.3" />
        <path d="M61.6 17.4l.7 1.5 1.6.2-1.2 1.1.3 1.6-1.4-.8-1.4.8.3-1.6-1.2-1.1 1.6-.2z" fill="#F2D37A" />
      </g>
    );
  }
  if (kind === 'christmas') {
    return (
      <g>
        <path d="M45.4 61.2l-3.4 11.6 5.4 1.2 2.6-11z" fill="#D9675F" stroke="#B5524B" strokeWidth="1.1" strokeLinejoin="round" />
        <path d="M42.6 70.6l5 1.1" stroke="white" strokeWidth="1.2" opacity="0.85" />
        <path
          d="M40.6 58.6q19.4 9.6 38.8 0l.8 4.6q-20.2 10.4-40.4 0z"
          fill="#D9675F"
          stroke="#B5524B"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <path d="M46 62.4l1.6 2M54 65l1 2.2M62 65.4l.4 2.2M70 63.6l-.8 2.2" stroke="white" strokeWidth="1.2" strokeLinecap="round" opacity="0.85" />
      </g>
    );
  }
  if (kind === 'lunarnewyear') {
    return (
      <g>
        <path d="M44 33l-6.4-4.6q-1.6 4.6 1 7.6zM44 33l2.6-7.4q3.6 2.6 2.2 6.8z" fill="#D9534F" stroke="#B23F3C" strokeWidth="1" strokeLinejoin="round" />
        <circle cx="44" cy="33" r="1.8" fill="#E3B655" stroke="#C9973D" strokeWidth="0.8" />
        <path d="M44 34.8v5.4" stroke="#E3B655" strokeWidth="1" strokeLinecap="round" />
        <path d="M43 40.2h2l.4 3.4h-2.8z" fill="#D9534F" />
      </g>
    );
  }
  return null;
}

// The head: ears (down when hungry), face, eyes for the mood, and a chef's hat
// for a head baker cat (or what it wears for the season).
function Head({ mood, hat }) {
  const outfit = useContext(OutfitContext);
  const hungry = mood === 'hungry';
  const happy = mood === 'purring';
  const asleep = mood === 'asleep';
  const yawning = mood === 'yawn';
  const sneezing = mood === 'sneeze';
  const chattering = mood === 'chatter';
  const winking = mood === 'wink';
  // Frightened: ears out flat to the sides, eyes wide; hissing, its brows
  // down too and its mouth open on two little fangs.
  const hissing = mood === 'hiss';
  // Drowsy: lids half down over its eyes.
  const drowsy = mood === 'drowsy';
  // Low in spirits: ears down, eyes cast down under worried brows, a little
  // frown; crying, eyes squeezed shut with tears running and a wobbly mouth;
  // sulking, eyes shut flat and a pout.
  const sad = mood === 'sad';
  const crying = mood === 'cry';
  const sulking = mood === 'sulk';
  const low = sad || crying || sulking;
  const fright = mood === 'fright' || hissing;
  // Treats and toys: licking (eyes shut happily, tongue out); brain freeze
  // (eyes screwed shut, a wobbly mouth); cheeks puffed full, slurping; biting
  // hard on something, eyes screwed shut; yuck (eyes screwed shut, tongue
  // out); dizzy (spiralling eyes, a wobbly mouth).
  const licking = mood === 'lick';
  const freezing = mood === 'freeze';
  const puffed = mood === 'puff';
  const biting = mood === 'bite';
  const yuck = mood === 'yuck';
  const dizzy = mood === 'dizzy';
  const screwed = freezing || biting || yuck;
  const tongue = licking || yuck;
  const ears = fright
    ? ['M42 45 28 37 48 37.5z', 'M78 45 92 37 72 37.5z', 'M42.5 43 32 38.4 46 38.6z', 'M77.5 43 88 38.4 74 38.6z']
    : hungry || low
      ? ['M42 44 36 30 50 37z', 'M78 44 84 30 70 37z', 'M43 41 40 33 47 37z', 'M77 41 80 33 73 37z']
      : ['M43 42 41 25 53 34z', 'M77 42 79 25 67 34z', 'M45 39 44 30 50 35z', 'M75 39 76 30 70 35z'];
  return (
    <g style={TILT}>
      <g {...EAR_FLICK('left')}>
        <path d={ears[0]} fill={FUR} stroke={EDGE} strokeWidth="1.6" strokeLinejoin="round" />
        <path d={ears[2]} fill={PINK} opacity="0.8" />
      </g>
      <g {...EAR_FLICK('right')}>
        <path d={ears[1]} fill={FUR} stroke={EDGE} strokeWidth="1.6" strokeLinejoin="round" />
        <path d={ears[3]} fill={PINK} opacity="0.8" />
      </g>
      {puffed && (
        // Cheeks full, bulging out either side of its face.
        <>
          <ellipse cx="42.6" cy="51.4" rx="6" ry="5.4" fill={FUR} stroke={EDGE} strokeWidth="1.5" />
          <ellipse cx="77.4" cy="51.4" rx="6" ry="5.4" fill={FUR} stroke={EDGE} strokeWidth="1.5" />
        </>
      )}
      <ellipse cx="60" cy="46" rx="20.5" ry="17" fill={FUR} stroke={EDGE} strokeWidth="1.6" />
      <path
        d="M56 30.5v4.5M60 30v5.5M64 30.5v4.5"
        stroke={STRIPE}
        strokeWidth="1.8"
        strokeLinecap="round"
        style={FACE(0.3)}
      />
      <ellipse cx="60" cy="52" rx="8" ry="5.6" fill={BELLY} style={FACE(0.6)} />
      <g style={FACE(1)}>
      {dizzy ? (
        // Spiralling round.
        <path
          d="M53 45.5m-.9 0a.9 .9 0 1 1 1.8 0a1.8 1.8 0 1 1-3.6 0a2.7 2.7 0 1 1 5.4 0M67 45.5m-.9 0a.9 .9 0 1 1 1.8 0a1.8 1.8 0 1 1-3.6 0a2.7 2.7 0 1 1 5.4 0"
          fill="none"
          stroke={EYE}
          strokeWidth="1.2"
          strokeLinecap="round"
        />
      ) : hissing || screwed ? (
        // Screwed tight shut, > <.
        <path
          d="M49.6 43l5.8 2.6-5.8 2.6M70.4 43l-5.8 2.6 5.8 2.6"
          fill="none"
          stroke={EYE}
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : fright ? (
        // Big, glossy and wide, under little worried brows.
        <>
          {[53, 67].map((cx, n) => (
            <Iris
              key={cx}
              cx={cx}
              cy={45.8}
              r={4}
              side={n ? 'r' : 'l'}
              glints={[
                [1.4, -1.6, 1.6],
                [-1.4, 1.8, 0.8],
              ]}
            />
          ))}
          <path
            d="M49.4 39.6q3-1.8 6-.4M70.6 39.6q-3-1.8-6-.4"
            fill="none"
            stroke={EDGE}
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </>
      ) : sad ? (
        <>
          <Iris cx={53} cy={46.6} r={2.9} side="l" glints={[[-0.8, 1, 0.9]]} />
          <Iris cx={67} cy={46.6} r={2.9} side="r" glints={[[-0.8, 1, 0.9]]} />
          <path
            d="M49.6 41.8l5.8-1.8M70.4 41.8l-5.8-1.8"
            fill="none"
            stroke={EDGE}
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </>
      ) : crying ? (
        <>
          <path
            d="M50 44.4q3 2.8 6 0M64 44.4q3 2.8 6 0"
            fill="none"
            stroke={EYE}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M51 46.6q-.8 4.4.4 8.8M69 46.6q.8 4.4-.4 8.8"
            fill="none"
            stroke="#9FB4E8"
            strokeWidth="1.5"
            strokeLinecap="round"
            opacity="0.85"
          />
        </>
      ) : sulking ? (
        <path d="M50 45l6 1.4M70 45l-6 1.4" fill="none" stroke={EYE} strokeWidth="1.8" strokeLinecap="round" />
      ) : drowsy ? (
        <>
          <path d="M50.2 45.4a2.8 2.8 0 0 0 5.6 0z" fill={EYE} />
          <path d="M64.2 45.4a2.8 2.8 0 0 0 5.6 0z" fill={EYE} />
          <path
            d="M49.4 45.2q3.6-1.4 7.2 0M63.4 45.2q3.6-1.4 7.2 0"
            fill="none"
            stroke={EYE}
            strokeWidth="1.3"
            strokeLinecap="round"
          />
        </>
      ) : winking ? (
        <>
          <path d="M50 46q3-3.5 6 0" fill="none" stroke={EYE} strokeWidth="1.8" strokeLinecap="round" />
          <Iris cx={67} cy={45.5} r={2.9} side="r" glints={[[1, -1.1, 1]]} />
        </>
      ) : chattering ? (
        <>
          <Iris cx={53} cy={45.5} r={3.4} side="l" glints={[[1.1, -1.2, 1.2]]} />
          <Iris cx={67} cy={45.5} r={3.4} side="r" glints={[[1.1, -1.2, 1.2]]} />
        </>
      ) : asleep || yawning ? (
        <path d="M50 45q3 3 6 0M64 45q3 3 6 0" fill="none" stroke={EYE} strokeWidth="1.8" strokeLinecap="round" />
      ) : sneezing ? (
        <path
          d="M50 43.4l5.4 2.2-5.4 2.2M70 43.4l-5.4 2.2 5.4 2.2"
          fill="none"
          stroke={EYE}
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : happy || licking || puffed ? (
        <path d="M50 46q3-3.5 6 0M64 46q3-3.5 6 0" fill="none" stroke={EYE} strokeWidth="1.8" strokeLinecap="round" />
      ) : hungry ? (
        <>
          <Iris cx={53} cy={45.5} r={3.6} side="l" glints={[[1.2, -1.3, 1.3]]} />
          <Iris cx={67} cy={45.5} r={3.6} side="r" glints={[[1.2, -1.3, 1.3]]} />
        </>
      ) : (
        <>
          <Iris cx={53} cy={45.5} r={2.7} side="l" glints={[[0.9, -1, 0.9]]} />
          <Iris cx={67} cy={45.5} r={2.7} side="r" glints={[[0.9, -1, 0.9]]} />
        </>
      )}
      </g>
      <g style={FACE(0.85)}>
      <path d="M58.4 50h3.2l-1.6 1.8z" fill={PINK} stroke={EDGE} strokeWidth="0.6" strokeLinejoin="round" />
      {tongue ? (
        // A little pink tongue poking out under its mouth.
        <>
          <path d="M57 52.6q1.5 2 3 0q1.5 2 3 0" fill="none" stroke={EYE} strokeWidth="1.1" strokeLinecap="round" />
          <path
            d="M58 53.6h4v2.4a2 2 0 0 1-4 0z"
            fill="#EE8E96"
            stroke={EDGE}
            strokeWidth="0.7"
            strokeLinejoin="round"
          />
          <path d="M60 54v2" stroke="#D66F7A" strokeWidth="0.6" strokeLinecap="round" />
        </>
      ) : puffed ? (
        <ellipse cx="60" cy="54.4" rx="1.3" ry="1.1" fill={EYE} />
      ) : biting ? (
        <path d="M57 54h6" stroke={EYE} strokeWidth="1.3" strokeLinecap="round" />
      ) : crying || freezing || dizzy ? (
        <path
          d="M56.4 55.6q1.2-1.4 2.4 0t2.4 0 2.4 0"
          fill="none"
          stroke={EYE}
          strokeWidth="1.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : sad || sulking ? (
        <path d="M57.4 55.4q2.6-2.2 5.2 0" fill="none" stroke={EYE} strokeWidth="1.1" strokeLinecap="round" />
      ) : hissing ? (
        <>
          <path
            d="M54.6 53.2q5.4 7.4 10.8 0q-5.4 1.8-10.8 0z"
            fill="#9C4A55"
            stroke={EDGE}
            strokeWidth="0.7"
            strokeLinejoin="round"
          />
          <path d="M56.2 53.8l1.1 2.4 1-2.1zM63.8 53.8l-1.1 2.4-1-2.1z" fill="white" />
        </>
      ) : fright ? (
        <ellipse cx="60" cy="55.2" rx="1.7" ry="2.1" fill="#9C4A55" stroke={EDGE} strokeWidth="0.6" />
      ) : chattering ? (
        <ellipse cx="60" cy="55" rx="2.2" ry="1.8" fill="#9C4A55" stroke={EDGE} strokeWidth="0.6" />
      ) : yawning ? (
        <>
          <ellipse cx="60" cy="55.6" rx="3.4" ry="4.2" fill="#9C4A55" stroke={EDGE} strokeWidth="0.8" />
          <ellipse cx="60" cy="57.6" rx="2" ry="1.6" fill={PINK} />
        </>
      ) : hungry || sneezing ? (
        <ellipse cx="60" cy="54.6" rx="1.4" ry="1.6" fill={EYE} />
      ) : (
        <path d="M57 52.6q1.5 2 3 0q1.5 2 3 0" fill="none" stroke={EYE} strokeWidth="1.1" strokeLinecap="round" />
      )}
      </g>
      <g style={FACE(0.6)}>
        <ellipse cx="47.5" cy="51" rx="3.4" ry="2" fill={PINK} opacity={happy ? 0.75 : 0.45} />
        <ellipse cx="72.5" cy="51" rx="3.4" ry="2" fill={PINK} opacity={happy ? 0.75 : 0.45} />
      </g>
      <g style={FACE(0.7)}>
      <path
        d="M44 50h-8M44 53l-7.5 2M76 50h8M76 53l7.5 2"
        stroke={EDGE}
        strokeWidth="0.8"
        strokeLinecap="round"
        opacity="0.7"
        className="motion-safe:animate-cat-whisker"
        style={{ transformBox: 'view-box', transformOrigin: '60px 51px' }}
      />
      </g>
      {outfit ? <Outfit kind={outfit} /> : hat && (
        <>
          <path
            d="M47 32c-5-1-6-8-1-10 1-5 7-7 11-4 3-4 10-3 11 2 5 0 8 6 3 9z"
            fill="white"
            stroke="#CBD5E1"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <rect x="47" y="29.5" width="26" height="5" rx="1.6" fill="white" stroke="#CBD5E1" strokeWidth="1.4" />
        </>
      )}
    </g>
  );
}

// Sitting up, tail curled round, for every mood but the loaf and the nap.
function Sitting({ mood, stage, raised = false, holding = false }) {
  return (
    <g transform={`translate(60 88) scale(${stage.scale}) translate(-60 -88)`}>
      {/* Its tail, the tip swishing slowly. */}
      <g className="motion-safe:animate-cat-tail-swish" style={{ transformBox: 'view-box', transformOrigin: '76px 84px' }}>
        <path d="M76 84c14 1 20-8 15-17-2-4-6-4-7 0" fill="none" stroke={EDGE} strokeWidth="7.4" strokeLinecap="round" />
        <path d="M76 84c14 1 20-8 15-17-2-4-6-4-7 0" fill="none" stroke={FUR} strokeWidth="5" strokeLinecap="round" />
      </g>
      <path
        d="M44 89c-6 0-9-6-7.5-14C38.5 62 45 55 60 55s21.5 7 23.5 20c1.5 8-1.5 14-7.5 14z"
        fill={FUR}
        stroke={EDGE}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M52 89c-3-4-3-14 8-17 11 3 11 13 8 17z" fill={BELLY} />
      {/* Its front paws, one lifted off the ground when it is raised. */}
      {!raised && !holding && (
        <ellipse cx="52" cy="88.5" rx="5.6" ry="3.4" fill={BELLY} stroke={EDGE} strokeWidth="1.4" />
      )}
      {!holding && <ellipse cx="68" cy="88.5" rx="5.6" ry="3.4" fill={BELLY} stroke={EDGE} strokeWidth="1.4" />}
      <g transform={`translate(60 60) scale(${stage.head}) translate(-60 -60)`}>
        <Head mood={mood} hat={stage.hat} />
      </g>
    </g>
  );
}

// Its happiest: a "cat loaf", facing out, paws tucked under its chin, tail
// wrapped round the front, its back domed like a loaf.
function Loaf({ stage, mood = 'purring', kneading = false, dangling = false }) {
  // Kneading ("making biscuits"): its front paws press down in turn.
  const knead = (delay) =>
    kneading ? { className: 'motion-safe:animate-cat-knead', style: { animationDelay: delay } } : {};
  return (
    <g transform={`translate(60 88) scale(${stage.scale}) translate(-60 -88)`}>
      <path
        d="M38 88c-4 0-6-2.5-6-6.5 0-10 11-17 28-17s28 7 28 17c0 4-2 6.5-6 6.5z"
        fill={FUR}
        stroke={EDGE}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M37 75l4 2M36 81l4 1M83 75l-4 2M84 81l-4 1" stroke={STRIPE} strokeWidth="1.7" strokeLinecap="round" />
      <path d="M86 84c-2 3.5-9 4.5-14 3.6" fill="none" stroke={EDGE} strokeWidth="5" strokeLinecap="round" />
      <path d="M86 84c-2 3.5-9 4.5-14 3.6" fill="none" stroke={FUR} strokeWidth="3" strokeLinecap="round" />
      {dangling ? (
        // A paw hung down over the edge in front, swinging.
        <g
          className="motion-safe:animate-cat-wave"
          style={{ transformBox: 'fill-box', transformOrigin: 'center top', animationDuration: '0.8s' }}
        >
          <path d="M53 85q-1 7 0 13" fill="none" stroke={EDGE} strokeWidth="6.4" strokeLinecap="round" />
          <path d="M53 85q-1 7 0 13" fill="none" stroke={FUR} strokeWidth="4" strokeLinecap="round" />
          <ellipse cx="53" cy="99.5" rx="3.8" ry="3.2" fill={BELLY} stroke={EDGE} strokeWidth="1.2" />
        </g>
      ) : (
        <g {...knead('0s')}>
          <ellipse cx="54.5" cy="87" rx="3.8" ry="2.1" fill={BELLY} stroke={EDGE} strokeWidth="1.2" />
        </g>
      )}
      <g {...knead('-0.35s')}>
        <ellipse cx="65.5" cy="87" rx="3.8" ry="2.1" fill={BELLY} stroke={EDGE} strokeWidth="1.2" />
      </g>
      <g transform="translate(60 69) scale(0.7) translate(-60 -46)">
        <Head mood={mood} hat={stage.hat} />
      </g>
    </g>
  );
}

// Unfed for days: curled up asleep on the bread basket, until the next cookie.
function Napping() {
  return (
    <g>
      <path d="M24 78h72l-6 14H30z" fill="#E4C08E" stroke="#C49A62" strokeWidth="1.4" strokeLinejoin="round" />
      <path
        d="M28 83h64M31 88h58M38 78v14M48 78v14M58 78v14M68 78v14M78 78v14M88 78v12"
        stroke="#C49A62"
        strokeWidth="0.8"
        opacity="0.7"
      />
      <path d="M30 79c0-14 14-21 32-21s30 8 30 21z" fill={FUR} stroke={EDGE} strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M62 63l3 5M72 64l1 5M82 68l-2 4" stroke={STRIPE} strokeWidth="1.8" strokeLinecap="round" />
      <path d="M90 78c4-4 1-12-8-10" fill="none" stroke={EDGE} strokeWidth="6" strokeLinecap="round" />
      <path d="M90 78c4-4 1-12-8-10" fill="none" stroke={FUR} strokeWidth="3.8" strokeLinecap="round" />
      <path
        d="M33 66 31 53 41 60zM53 62 56 50 45 56z"
        fill={FUR}
        stroke={EDGE}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <ellipse cx="43" cy="69" rx="14" ry="10.5" fill={FUR} stroke={EDGE} strokeWidth="1.6" />
      <path d="M36 69q2.5 2 5 0M46 69q2.5 2 5 0" fill="none" stroke={EYE} strokeWidth="1.5" strokeLinecap="round" />
      <path d="M42 72.2h2l-1 1.2z" fill={PINK} />
    </g>
  );
}

// Its bowl of fish-shaped cookies, with up to five showing.
function Bowl({ x, y, count }) {
  const fish = [
    [-7, -9],
    [0, -10],
    [7, -9],
    [-3.5, -12.5],
    [3.5, -12.5],
  ].slice(0, count);
  return (
    <g>
      <path
        d={`M${x - 13} ${y - 7}h26l-3 7h-20z`}
        fill={BOWL.fill}
        stroke={BOWL.edge}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      {fish.map(([dx, dy]) => (
        <path
          key={`${dx},${dy}`}
          d={`M${x + dx - 3} ${y + dy}q3-2.6 6 0q-3 2.6-6 0zm6 0 1.8-1.6v3.2z`}
          fill={COOKIE.fill}
          stroke={COOKIE.edge}
          strokeWidth="0.6"
        />
      ))}
    </g>
  );
}

// The cat in its scene: on the counter beside its bowl (as full as today's
// cookies), dreaming of a cookie when hungry, purring when well fed.
// With away set (it is out roaming the page), its spot is empty: just its bowl
// and a trail of paw prints leading off.
export function CatScene({ mood, stage, today = 0, away = false, className = '' }) {
  const fill = Math.min(5, Math.ceil((today / APPETITE) * 5));
  return (
    <svg viewBox="0 14 140 84" className={className} aria-hidden="true">
      <line x1="8" y1="92.5" x2="132" y2="92.5" stroke="#E9EEF4" strokeWidth="2" strokeLinecap="round" />
      {away ? (
        <>
          <Bowl x={108} y={92} count={fill} />
          {[
            [30, 88],
            [40, 84],
            [50, 87],
            [60, 82],
            [70, 84],
            [80, 78],
          ].map(([x, y], index) => (
            <g
              key={index}
              transform={`translate(${x} ${y}) rotate(${index % 2 ? 20 : -10})`}
              fill={STRIPE}
              opacity={0.25 + index * 0.1}
            >
              <ellipse cx="0" cy="0" rx="2.1" ry="1.7" />
              <circle cx="-2" cy="-2.4" r="0.8" />
              <circle cx="0" cy="-3" r="0.8" />
              <circle cx="2" cy="-2.4" r="0.8" />
            </g>
          ))}
        </>
      ) : mood === 'napping' ? (
        <g transform="translate(10 0)">
          <Napping />
          <text x="80" y="52" fontFamily="JetBrains Mono, monospace" fontSize="9" fontWeight="600" fill="#A3B1C6">
            z
          </text>
          <text x="87" y="44" fontFamily="JetBrains Mono, monospace" fontSize="12" fontWeight="600" fill="#A3B1C6">
            Z
          </text>
        </g>
      ) : (
        <>
          <g transform="translate(-8 4)">
            {mood === 'loaf' ? <Loaf stage={stage} /> : <Sitting mood={mood} stage={stage} />}
          </g>
          <Bowl x={108} y={92} count={fill} />
          {mood === 'hungry' && (
            <g>
              <circle cx="84" cy="44" r="1.6" fill="#CBD5E1" />
              <circle cx="89" cy="38" r="2.4" fill="#CBD5E1" />
              <ellipse cx="100" cy="29" rx="11" ry="8" fill="white" stroke="#CBD5E1" strokeWidth="1.2" />
              <path d="M95 29q5-4 10 0q-5 4-10 0zm10 0 2.6-2.4v4.8z" fill={COOKIE.fill} />
            </g>
          )}
          {(mood === 'purring' || mood === 'loaf') && (
            <text
              x={mood === 'loaf' ? 58 : 84}
              y={mood === 'loaf' ? 56 : 40}
              fontFamily="JetBrains Mono, monospace"
              fontSize="8"
              fill={EDGE}
            >
              prr
            </text>
          )}
        </>
      )}
    </svg>
  );
}

// The poses of a roaming cat, in the same 120 x 100 box with its feet (or
// belly) on y = 88, its head to the left; flip it to face right.
export const ROAM_POSES = {
  // Resting on a panel's edge: a loaf, breathing.
  rest: ({ mood = 'purring' }) => <Loaf stage={STAGES[2]} mood={mood} />,
  // Well fed: kneading the panel like dough ("making biscuits").
  knead: () => <Loaf stage={STAGES[2]} kneading />,
  // Hungry: sat up on its haunches, paws together under its chin.
  beg: ({ mood = 'hungry' }) => <Begging mood={mood} />,
  // Dancing: up on its hind legs with both paws thrown up, or one waving.
  cheer: () => <Dancing />,
  // Full to bursting (a food coma), now and then patting its tummy; and
  // pronking for joy.
  stuffed: ({ mood = 'purring' }) => <Stuffed mood={mood} />,
  stuffed2: ({ mood = 'purring' }) => <Stuffed mood={mood} pat />,
  pronk: () => <Pronking />,
  // Following its owner's pointer through the air (riding a flying croissant
  // is its loaf, and a balloon its hang, with the thing about it).
  glide: () => <AirGlide />,
  paddle: () => <Paddling />,
  paddle2: () => <Paddling stroke />,
  jet: () => <Jetpack />,
  broom: () => <Broomstick />,
  // The newer dances' moves, each in two, taken in turn on the beat.
  disco: () => <Disco />,
  disco2: () => <Disco down />,
  robot: () => <Robot />,
  robot2: () => <Robot flip />,
  hula: () => <Hula />,
  hula2: () => <Hula back />,
  wave: () => <Dancing waving />,
  // Drawn by how far along they are (t): both paws anywhere, up on its hind
  // legs; a front paw anywhere, sat up; and turning its back to you.
  arms: ({ mood = 'purring', t }) => <BothArms mood={mood} t={t} />,
  paw: ({ mood = 'content', t }) => <Pawing mood={mood} t={t} />,
  turn: ({ t }) => <Turning t={t} />,
  // A loaf that holds quite still (something is balanced on its head).
  still: ({ mood = 'content' }) => <Loaf stage={STAGES[2]} mood={mood} />,
  // Washing its face with a licked paw.
  groom: () => <Grooming />,
  // Full: rolled over belly-up, paws in the air.
  belly: () => <BellyUp />,
  // Asleep on its back, paws drooping in the air.
  snooze: () => <BellyUp asleep />,
  // Sitting up, for a purr, a slow blink, petting or a treat.
  sit: ({ mood = 'content' }) => <Sitting mood={mood} stage={STAGES[2]} />,
  // Rolling over (the whole drawing turns), purring.
  roll: () => <Sitting mood="purring" stage={STAGES[2]} />,
  // Reaching a paw out after the pointer.
  reach: () => (
    <>
      <Sitting mood="content" stage={STAGES[2]} raised />
      <path d="M47 72Q41 66 38 59.5" fill="none" stroke={EDGE} strokeWidth="7" strokeLinecap="round" />
      <path d="M47 72Q41 66 38 59.5" fill="none" stroke={FUR} strokeWidth="4.6" strokeLinecap="round" />
      <ellipse
        cx="36"
        cy="58"
        rx="5.4"
        ry="3.8"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.4"
        transform="rotate(-30 36 58)"
      />
    </>
  ),
  walk: ({ mood = 'content' }) => <Walking mood={mood} />,
  crouch: () => (
    <g transform="translate(0 88) scale(1 0.86) translate(0 -88)">
      <Loaf stage={STAGES[2]} />
    </g>
  ),
  leap: () => <Leaping />,
  sleep: () => <Curled />,
  held: () => <Dangling />,
  // Held up high: stiff with fright, legs splayed and paddling, tail puffed.
  scared: () => <Scared />,
  // Landed from a height: braced on wide-set legs, tail up, steadying itself.
  balance: () => <Balancing />,
  // Waking up: a long stretch, front paws out, rump up.
  // (With a big yawn, when it is a yawning face it is stretching with.)
  stretch: ({ mood }) => <Stretching yawning={mood === 'yawn'} />,
  // Peeking: just its head and front paws over an edge.
  peek: () => <Peeking />,
  // Coming out: its head rising from behind an edge, then a look round.
  emerge: () => <Peeking emerging />,
  // Back down to just its eyes after a look over the edge, without rising again.
  lurk: () => <Peeking emerging risen />,
  // On its way from one of its everyday poses to another (see Morph).
  morph: ({ morph }) => (morph ? <Morph {...morph} /> : null),
  // On a GPU's tile: a hop, paws tucked; a fright, back arched; melted flat
  // on a warm one; lying over the edge with a paw dangling at its ring.
  hop: () => <Hopping />,
  startle: () => <Startled />,
  melt: () => <Melted />,
  dangle: () => <Loaf stage={STAGES[2]} mood="hungry" dangling />,
  // Running: a gallop in two strides (stretched out, then gathered under),
  // and a skid to a stop.
  run: ({ mood = 'content' }) => <Galloping mood={mood} />,
  run2: ({ mood = 'content' }) => <Galloping mood={mood} gathered />,
  skid: () => <Skidding />,
  // Hanging by its front paws from an edge (the line y = 88), legs kicking, as
  // after slipping off a panel's end or swinging from a GPU's ring; pulling
  // itself back up; and stopping to sniff along its way.
  hang: ({ mood = 'hungry' }) => <Hanging mood={mood} />,
  ringhang: ({ mood = 'purring' }) => <Hanging mood={mood} ring />,
  scramble: () => <Scrambling />,
  sniff: () => <Sniffing />,
  // Bird watching (chattering at it), scratching the edge, patting dough;
  // and with its owner: squirming belly-up for a rub, leaning into a brush,
  // posing for photos (a wink, and lounging like a film star).
  chatter: () => <Chattering />,
  // Reading something below it through little round glasses, head bent.
  read: () => <Reading />,
  // Waving hello: sat up, one paw raised high and waving from side to side.
  hello: ({ mood = 'purring' }) => <Hello mood={mood} />,
  // Applauding: sat up, front paws up in front of its chest, apart and then
  // clapped together (taken crisply in turn); and a thumbs up held high
  // beside its head, with a wink.
  clap: ({ mood = 'purring' }) => <Clapping mood={mood} />,
  clap2: ({ mood = 'purring' }) => <Clapping mood={mood} together />,
  thumbs: ({ mood = 'wink' }) => <ThumbsUp mood={mood} />,
  // Throwing something at whoever is watching: winding up, the follow-through,
  // and "oops", paws over its mouth.
  // Treats and toys: holding an ice cream up (licking it, or a brain
  // freeze), slurping noodles (cheeks puffed), tugging at a stretchy mochi,
  // a yuck at a durian, bunny kicks at a fish kicker (in turn), and dizzy.
  hold: ({ mood = 'purring' }) => <Holding mood={mood} />,
  lick: () => <Holding mood="lick" />,
  freeze: () => <Freezing />,
  slurp: () => <Sitting mood="puff" stage={STAGES[2]} />,
  tug: () => <Tugging />,
  yuck: () => <Yuck />,
  bunnykick: () => <BunnyKick />,
  bunnykick2: () => <BunnyKick kicked />,
  dizzy: () => <Dizzy />,
  windup: () => <WindingUp />,
  lob: () => <Lobbing />,
  oops: () => <Oops />,
  // Pushing something along (to its left): leaning in, front paws braced flat
  // against it, hind legs digging in, straining.
  push: () => <Pushing />,
  // Pouring from a little oil can held out in front (to its left), drops
  // falling from the spout.
  pour: () => <Pouring />,
  // A mule kick: front paws planted, both hind legs kicked straight out behind
  // (to its right, reaching x = 92).
  kick: () => <Kicking />,
  // Mid-backflip: tucked into a tight ball, paws pulled in, happy.
  tuck: () => <Tucked />,
  // Trapped in a panel: up on its hind legs, front paws pressed flat on the
  // glass in front of it.
  press: () => <Pressing />,
  scratch: () => <Scratching />,
  pat: () => <Patting />,
  squirm: () => <Squirming />,
  lean: () => <Leaning />,
  wink: () => <Sitting mood="wink" stage={STAGES[2]} />,
  glam: () => <Lounging />,
  // Ways back into view: flying in like a superhero (a little cape), bouncing
  // on a pogo stick, floating in a bubble, drifting down under an umbrella.
  fly: () => <Flying />,
  pogo: () => <Pogo />,
  float: () => <Floating />,
  brolly: () => <Brolly />,
  // Tripping off its edge: a stumble, a tumble through the air, and a splat.
  stumble: () => <Stumbling />,
  tumble: () => <Tumbling />,
  splat: () => <Splat />,
  // Clinging to a card's side, upright, the card's edge the line x = 60.
  cling: ({ mood = 'content' }) => <Clinging mood={mood} />,
  // Climbing up or down a card's side, paws taking turns.
  climb: () => <Clinging mood="content" climbing />,
  // Over to a pop-up card: stalking it, rump waggling, before a pounce; and
  // creeping up on it, low, a paw lifted (front, then hind).
  stalk: () => <Stalking />,
  creep: () => <Creeping />,
  creep2: () => <Creeping hind />,
  // Scared of one: puffed up like a Halloween cat, hissing; fleeing flat out,
  // ears pinned back (in two strides, like a gallop); and cowering, pressed
  // flat and trembling.
  hiss: () => <Hissing />,
  flee: () => <Fleeing />,
  flee2: () => <Fleeing gathered />,
  cower: () => <Cowering />,
};

// A bead of sweat off a frightened cat, its top at (x, y).
function SweatDrop({ x, y }) {
  return (
    <path
      d={`M${x} ${y}c-2 3-3 5-1.4 6.6s3.8 0 3.2-2.4c-.3-1.2-1-2.6-1.8-4.2z`}
      fill="#B9CBF2"
      stroke="#8EA6DF"
      strokeWidth="0.8"
    />
  );
}

// Stalking, about to pounce: chest down by the ground with its forelegs
// stretched out ahead, its back rising to a rump held high over hind legs
// bunched under it, tail out low behind with its tip turned up, eyes locked on
// ahead. (The waggle of its rump is its whole drawing rocking.)
function Stalking() {
  return (
    <g>
      <path d="M89 75c6 1 11 1.6 15-.4q2-1 1.4-3.8" fill="none" stroke={EDGE} strokeWidth="6" strokeLinecap="round" />
      <path d="M89 75c6 1 11 1.6 15-.4q2-1 1.4-3.8" fill="none" stroke={FUR} strokeWidth="3.8" strokeLinecap="round" />
      <path d="M48 86.2H25M52 86.8H31" stroke={EDGE} strokeWidth="6" strokeLinecap="round" />
      <path d="M48 86.2H25M52 86.8H31" stroke={FUR} strokeWidth="3.7" strokeLinecap="round" />
      <ellipse cx="23.6" cy="87" rx="3.4" ry="2" fill={BELLY} stroke={EDGE} strokeWidth="1.2" />
      <ellipse cx="29.6" cy="87.6" rx="3.4" ry="2" fill={BELLY} stroke={EDGE} strokeWidth="1.2" />
      <ellipse cx="79.6" cy="87.3" rx="3.4" ry="2.1" fill={BELLY} stroke={EDGE} strokeWidth="1.2" />
      <ellipse cx="86.4" cy="87.3" rx="3.4" ry="2.1" fill={BELLY} stroke={EDGE} strokeWidth="1.2" />
      <path
        d="M46 86.6C41 84.6 42 77 48 74.4C58 70 70 63.6 80 63.4C88 63.2 92.4 70 91 77C90 82.4 87 86 82 86C72 83.6 60 87.4 46 86.6z"
        fill={FUR}
        stroke={EDGE}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M77.6 69c5.4 1.4 8 6.6 6 12.6" fill="none" stroke={EDGE} strokeWidth="1.2" strokeLinecap="round" />
      <ellipse cx="62" cy="83.4" rx="10" ry="2.4" fill={BELLY} transform="rotate(-6 62 83.4)" />
      <path d="M62 68.6l1.4 3.4M69 66.4l1 3.4M76 65l.4 3.4" stroke={STRIPE} strokeWidth="1.8" strokeLinecap="round" />
      <g transform="translate(41 73.6) scale(0.7) translate(-60 -46)">
        <Head mood="chatter" />
      </g>
    </g>
  );
}

// Creeping up on something: low and long, belly near the ground, legs bent,
// head down and forward, tail held out low behind; a front paw lifted
// mid-step, or (hind) a back one.
function Creeping({ hind = false }) {
  const leg = (d) => (
    <>
      <path d={d} fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d={d} fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" strokeLinejoin="round" />
    </>
  );
  const paw = (x, y, angle = 0) => (
    <ellipse
      cx={x}
      cy={y}
      rx="3.4"
      ry="2.1"
      fill={BELLY}
      stroke={EDGE}
      strokeWidth="1.2"
      transform={`rotate(${angle} ${x} ${y})`}
    />
  );
  return (
    <g>
      <path d="M84 74c7 1 13 3 18 7q2 1.4 3.6 0" fill="none" stroke={EDGE} strokeWidth="6" strokeLinecap="round" />
      <path d="M84 74c7 1 13 3 18 7q2 1.4 3.6 0" fill="none" stroke={FUR} strokeWidth="3.8" strokeLinecap="round" />
      {leg('M54 79l-3 4 1 3.6')}
      {paw(51.6, 87.2)}
      {leg('M72 79l3 4-1 3.6')}
      {paw(74.4, 87.2)}
      {hind ? (
        <>
          {leg('M48 79l-4 4 .4 3.6')}
          {paw(44, 87.2)}
          {leg('M79 79l6 1.6 4 .4')}
          {paw(90, 81, 20)}
        </>
      ) : (
        <>
          {leg('M48 79l-5 3-5 .4')}
          {paw(36.4, 82.6, -10)}
          {leg('M79 79l3 4 .4 3.6')}
          {paw(83, 87.2)}
        </>
      )}
      <ellipse cx="64" cy="76" rx="22" ry="7.6" fill={FUR} stroke={EDGE} strokeWidth="1.6" />
      <ellipse cx="62" cy="80.6" rx="12" ry="2.6" fill={BELLY} />
      <path d="M63 68.6l1 3.4M70 68.8l.4 3.4M77 70l-.8 3" stroke={STRIPE} strokeWidth="1.8" strokeLinecap="round" />
      <g transform="translate(42 67.4) scale(0.7) translate(-60 -46)">
        <Head mood="chatter" />
      </g>
    </g>
  );
}

// Puffed up in fright like a Halloween cat: up on stiff, straight legs, back
// arched high with every hair on end, tail a bottle brush, ears flat back,
// hissing; trembling all over.
function Hissing() {
  // The outline of its arched back, bristling: points round the arch, every
  // other one standing out.
  const back = Array.from({ length: 21 }, (_, index) => {
    const angle = Math.PI + (Math.PI * index) / 20;
    const out = index % 2 ? 1.1 : 1;
    return `${(63 + 21 * out * Math.cos(angle)).toFixed(1)} ${(76 + 29 * out * Math.sin(angle)).toFixed(1)}`;
  });
  const leg = (d) => (
    <>
      <path d={d} fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d={d} fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
    </>
  );
  return (
    <g className="motion-safe:animate-cat-tremble">
      <path d="M81 68c4-9 6-22 3-35" fill="none" stroke={EDGE} strokeWidth="13" strokeLinecap="round" />
      <path d="M81 68c4-9 6-22 3-35" fill="none" stroke={FUR} strokeWidth="10.4" strokeLinecap="round" />
      <path
        d="M78.4 38l-3.2-1.6M89.6 38.6l3.2-1.2M77.6 45l-3.4-.8M90.6 46l3.4-.4M77.8 52.4l-3.4-.2M90.4 53.6l3.2.2M78.6 60l-3.2.4M89 61l3 .8"
        stroke={EDGE}
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      {leg('M47 74l-2 12M52 74.6l-.6 11.6')}
      {leg('M74 74.6l.6 11.6M79 74l2 12')}
      <ellipse cx="44.6" cy="87.4" rx="3.2" ry="2" fill={BELLY} stroke={EDGE} strokeWidth="1.2" />
      <ellipse cx="51.2" cy="87.6" rx="3.2" ry="2" fill={BELLY} stroke={EDGE} strokeWidth="1.2" />
      <ellipse cx="74.8" cy="87.6" rx="3.2" ry="2" fill={BELLY} stroke={EDGE} strokeWidth="1.2" />
      <ellipse cx="81.4" cy="87.4" rx="3.2" ry="2" fill={BELLY} stroke={EDGE} strokeWidth="1.2" />
      <path
        d={`M${back.join(' L')} Q63 71.6 42 76z`}
        fill={FUR}
        stroke={EDGE}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <ellipse cx="63" cy="73.4" rx="10" ry="2.4" fill={BELLY} />
      <path d="M58 52l1 4.2M65 50.6l-.2 4.4M72 53.4l-1 4" stroke={STRIPE} strokeWidth="1.8" strokeLinecap="round" />
      <g transform="translate(41 63) scale(0.76) translate(-60 -46)">
        <Head mood="hiss" />
      </g>
    </g>
  );
}

// Fleeing in a fright: galloping flat out with its ears pinned back and eyes
// wide, a bead of sweat flying off, and dust lines streaming behind.
function Fleeing({ gathered = false }) {
  return (
    <g>
      <path d="M103 62h6M101 69h10M104 76h6" stroke="#CBD5E1" strokeWidth="1.6" strokeLinecap="round" />
      <Galloping mood="fright" gathered={gathered} />
      <SweatDrop x={gathered ? 61 : 56} y={gathered ? 43 : 42} />
    </g>
  );
}

// Cowering: pressed flat and low as a squashed loaf, tail tight round it, ears
// out flat, eyes wide, a bead of sweat; trembling.
function Cowering() {
  return (
    <g className="motion-safe:animate-cat-tremble">
      <path
        d="M36 88c-4 0-6.4-2-6.4-5 0-7.4 12.4-12.6 30.4-12.6s30.4 5.2 30.4 12.6c0 3-2.4 5-6.4 5z"
        fill={FUR}
        stroke={EDGE}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M36 79l4 1.6M84 79l-4 1.6" stroke={STRIPE} strokeWidth="1.7" strokeLinecap="round" />
      <path d="M88 85c-2 3-9 3.8-15 3" fill="none" stroke={EDGE} strokeWidth="5" strokeLinecap="round" />
      <path d="M88 85c-2 3-9 3.8-15 3" fill="none" stroke={FUR} strokeWidth="3" strokeLinecap="round" />
      <ellipse cx="54.5" cy="87.2" rx="3.8" ry="2" fill={BELLY} stroke={EDGE} strokeWidth="1.2" />
      <ellipse cx="65.5" cy="87.2" rx="3.8" ry="2" fill={BELLY} stroke={EDGE} strokeWidth="1.2" />
      <g transform="translate(60 74.4) scale(0.7) translate(-60 -46)">
        <Head mood="fright" />
      </g>
      <SweatDrop x={73} y={58} />
    </g>
  );
}

// Hanging on to the side of a card (to the right of x = 60, mirrored for a
// left side), front paws hooked over its edge, tail hanging down.
function Clinging({ mood, climbing = false }) {
  const step = (delay) =>
    climbing ? { className: 'motion-safe:animate-cat-climb', style: { animationDelay: delay } } : {};
  return (
    <g>
      <path d="M76 96c3 6 1 12-3 15" fill="none" stroke={EDGE} strokeWidth="5.4" strokeLinecap="round" />
      <path d="M76 96c3 6 1 12-3 15" fill="none" stroke={FUR} strokeWidth="3.4" strokeLinecap="round" />
      <ellipse cx="72" cy="84" rx="11" ry="15" fill={FUR} stroke={EDGE} strokeWidth="1.6" />
      <ellipse cx="70" cy="86" rx="5.8" ry="9.5" fill={BELLY} />
      <path d="M79 76l3 1M80 82l3 .5M80 88h3" stroke={STRIPE} strokeWidth="1.8" strokeLinecap="round" />
      <g transform="translate(74 58) scale(0.78) translate(-60 -46)">
        <Head mood={mood} />
      </g>
      <g {...step('0s')}>
        <ellipse cx="59.5" cy="73" rx="4.6" ry="3.4" fill={BELLY} stroke={EDGE} strokeWidth="1.4" />
        <ellipse cx="63" cy="97" rx="5" ry="3.2" fill={BELLY} stroke={EDGE} strokeWidth="1.4" />
      </g>
      <g {...step('-0.25s')}>
        <ellipse cx="60" cy="81" rx="4.6" ry="3.4" fill={BELLY} stroke={EDGE} strokeWidth="1.4" />
      </g>
    </g>
  );
}

// Waking up: the long stretch, chest and front paws flat out along the floor,
// rump and tail up.
function Stretching({ yawning = false }) {
  return (
    <g>
      <path d="M81 63c6-5 6-14 1-19-2-2-5-1-4 2" fill="none" stroke={EDGE} strokeWidth="6" strokeLinecap="round" />
      <path d="M81 63c6-5 6-14 1-19-2-2-5-1-4 2" fill="none" stroke={FUR} strokeWidth="3.8" strokeLinecap="round" />
      <path d="M74 70v15" stroke={EDGE} strokeWidth="6.6" strokeLinecap="round" />
      <path d="M74 70v15" stroke={FUR} strokeWidth="4.2" strokeLinecap="round" />
      <ellipse
        cx="74"
        cy="86.4"
        rx="3.6"
        ry="2.2"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 74 86.4)"
      />
      <path d="M81 68v17" stroke={EDGE} strokeWidth="6.6" strokeLinecap="round" />
      <path d="M81 68v17" stroke={FUR} strokeWidth="4.2" strokeLinecap="round" />
      <ellipse
        cx="81"
        cy="86.4"
        rx="3.6"
        ry="2.2"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 81 86.4)"
      />
      <ellipse
        cx="63"
        cy="72"
        rx="20"
        ry="9.5"
        fill={FUR}
        stroke={EDGE}
        strokeWidth="1.6"
        transform="rotate(-24 63 72)"
      />
      <path d="M64 63l2 4M71 59.5l2 3.5M77 57l1.5 3.5" stroke={STRIPE} strokeWidth="1.8" strokeLinecap="round" />
      <path d="M50 84.5H31" stroke={EDGE} strokeWidth="6.6" strokeLinecap="round" />
      <path d="M50 84.5H31" stroke={FUR} strokeWidth="4.2" strokeLinecap="round" />
      <ellipse
        cx="29"
        cy="86.6"
        rx="3.6"
        ry="2.2"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 29 86.6)"
      />
      <g transform="translate(44 74) scale(0.68) translate(-60 -46)">
        <Head mood={yawning ? 'yawn' : 'asleep'} />
      </g>
      <ellipse cx="35.5" cy="86.8" rx="3.6" ry="2.2" fill={BELLY} stroke={EDGE} strokeWidth="1.2" />
    </g>
  );
}

// Peeking over an edge (the line y = 88): its head cut off by the edge just
// below its eyes, front paws hooked over it. Emerging, only its head comes up
// from behind the edge, ear tips first, to just its eyes, and stays so, looking
// this way and that now and then.
function Peeking({ emerging = false, risen = false }) {
  return (
    <g>
      <clipPath id="cat-peek-edge">
        <rect x="0" y="0" width="120" height="88" />
      </clipPath>
      <g clipPath="url(#cat-peek-edge)">
        <g
          className={emerging && !risen ? 'motion-safe:animate-cat-emerge' : undefined}
          transform={risen ? 'translate(0 9)' : undefined}
        >
          <g
            className={emerging ? 'motion-safe:animate-cat-look' : undefined}
            style={{ transformBox: 'fill-box', transformOrigin: 'center bottom' }}
          >
            <g transform="translate(60 79) scale(0.85) translate(-60 -45.5)">
              <Head mood="content" />
            </g>
          </g>
        </g>
      </g>
      {!emerging && (
        <>
          <ellipse cx="48.5" cy="86.6" rx="4.8" ry="2.8" fill={BELLY} stroke={EDGE} strokeWidth="1.4" />
          <ellipse cx="71.5" cy="86.6" rx="4.8" ry="2.8" fill={BELLY} stroke={EDGE} strokeWidth="1.4" />
        </>
      )}
    </g>
  );
}

// Trotting along, head turned to its owner, tail up with a curl at the tip.
function Walking({ mood = 'content' }) {
  return (
    <g>
      <path d="M81 70c8-1 11-9 8-17-1-3-5-3-5 0" fill="none" stroke={EDGE} strokeWidth="6" strokeLinecap="round" />
      <path d="M81 70c8-1 11-9 8-17-1-3-5-3-5 0" fill="none" stroke={FUR} strokeWidth="3.8" strokeLinecap="round" />
      <g className="motion-safe:animate-cat-step">
        <path d="M46 75v10" stroke={EDGE} strokeWidth="6.6" strokeLinecap="round" />
        <path d="M46 75v10" stroke={FUR} strokeWidth="4.2" strokeLinecap="round" />
        <ellipse cx="46" cy="86.4" rx="3.6" ry="2.2" fill={BELLY} stroke={EDGE} strokeWidth="1.2" />
        <path d="M76 75v10" stroke={EDGE} strokeWidth="6.6" strokeLinecap="round" />
        <path d="M76 75v10" stroke={FUR} strokeWidth="4.2" strokeLinecap="round" />
        <ellipse cx="76" cy="86.4" rx="3.6" ry="2.2" fill={BELLY} stroke={EDGE} strokeWidth="1.2" />
      </g>
      <g className="motion-safe:animate-cat-step" style={{ animationDelay: '-0.2s' }}>
        <path d="M54 75v10" stroke={EDGE} strokeWidth="6.6" strokeLinecap="round" />
        <path d="M54 75v10" stroke={FUR} strokeWidth="4.2" strokeLinecap="round" />
        <ellipse cx="54" cy="86.4" rx="3.6" ry="2.2" fill={BELLY} stroke={EDGE} strokeWidth="1.2" />
        <path d="M68 75v10" stroke={EDGE} strokeWidth="6.6" strokeLinecap="round" />
        <path d="M68 75v10" stroke={FUR} strokeWidth="4.2" strokeLinecap="round" />
        <ellipse cx="68" cy="86.4" rx="3.6" ry="2.2" fill={BELLY} stroke={EDGE} strokeWidth="1.2" />
      </g>
      <ellipse cx="63" cy="72" rx="21" ry="11.5" fill={FUR} stroke={EDGE} strokeWidth="1.6" />
      <ellipse cx="61" cy="77.5" rx="12" ry="4" fill={BELLY} />
      <path d="M63 61.5l1 4M70 62l.5 4M77 64l-1 3.5" stroke={STRIPE} strokeWidth="1.8" strokeLinecap="round" />
      <g transform="translate(45 59) scale(0.74) translate(-60 -46)">
        <Head mood={mood} />
      </g>
    </g>
  );
}

// Mid-leap: stretched out, front paws reaching ahead, back legs pushing off,
// tail streaming behind.
function Leaping() {
  return (
    <g transform="rotate(-8 60 74)">
      <path d="M80 71c8 0 13-4 16-10 1-2 4-2 4 1" fill="none" stroke={EDGE} strokeWidth="6" strokeLinecap="round" />
      <path d="M80 71c8 0 13-4 16-10 1-2 4-2 4 1" fill="none" stroke={FUR} strokeWidth="3.8" strokeLinecap="round" />
      <path d="M72 76L88 81" stroke={EDGE} strokeWidth="5.6" strokeLinecap="round" />
      <path d="M72 76L88 81" stroke={FUR} strokeWidth="3.4" strokeLinecap="round" />
      <ellipse
        cx="88"
        cy="81"
        rx="3.3"
        ry="2"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(18 88 81)"
      />
      <path d="M75 74L92 77.5" stroke={EDGE} strokeWidth="5.6" strokeLinecap="round" />
      <path d="M75 74L92 77.5" stroke={FUR} strokeWidth="3.4" strokeLinecap="round" />
      <ellipse
        cx="92"
        cy="77.5"
        rx="3.3"
        ry="2"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(12 92 77.5)"
      />
      <path d="M50 77L35 82.5" stroke={EDGE} strokeWidth="5.6" strokeLinecap="round" />
      <path d="M50 77L35 82.5" stroke={FUR} strokeWidth="3.4" strokeLinecap="round" />
      <ellipse
        cx="35"
        cy="82.5"
        rx="3.3"
        ry="2"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(-18 35 82.5)"
      />
      <path d="M53 75L38 79" stroke={EDGE} strokeWidth="5.6" strokeLinecap="round" />
      <path d="M53 75L38 79" stroke={FUR} strokeWidth="3.4" strokeLinecap="round" />
      <ellipse
        cx="38"
        cy="79"
        rx="3.3"
        ry="2"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(-14 38 79)"
      />
      <ellipse cx="62" cy="72" rx="21" ry="9.5" fill={FUR} stroke={EDGE} strokeWidth="1.6" />
      <ellipse cx="60" cy="77" rx="12" ry="3.4" fill={BELLY} />
      <path d="M63 63l1 4M70 63.5l.5 4M77 65l-1 3.5" stroke={STRIPE} strokeWidth="1.8" strokeLinecap="round" />
      <g transform="translate(42 61) scale(0.72) translate(-60 -46)">
        <Head mood="content" />
      </g>
    </g>
  );
}

// Asleep, curled into a low round loaf, head tucked down on its front, tail
// wrapped round.
function Curled() {
  return (
    <g>
      <path
        d="M34 88c-4 0-6-2-6-5.5 0-9 12-15 31-15s31 6 31 15c0 3.5-2 5.5-6 5.5z"
        fill={FUR}
        stroke={EDGE}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M64 70l1.5 3.5M72 70.5l.5 3.5M80 72.5l-1 3" stroke={STRIPE} strokeWidth="1.8" strokeLinecap="round" />
      <path d="M88 83c-3 5-24 6-36 4" fill="none" stroke={EDGE} strokeWidth="5.4" strokeLinecap="round" />
      <path d="M88 83c-3 5-24 6-36 4" fill="none" stroke={FUR} strokeWidth="3.2" strokeLinecap="round" />
      <g transform="translate(45 75) rotate(-10) scale(0.66) translate(-60 -46)">
        <Head mood="asleep" />
      </g>
    </g>
  );
}

// Held up by the scruff, legs and tail dangling; its scruff is at (60, 26).
function Dangling() {
  return (
    <g transform="translate(0 6)">
      <path d="M66 82c4 6 2 12-2 14" fill="none" stroke={EDGE} strokeWidth="5.4" strokeLinecap="round" />
      <path d="M66 82c4 6 2 12-2 14" fill="none" stroke={FUR} strokeWidth="3.4" strokeLinecap="round" />
      <path d="M52 78v10M58 80v9M62 80v9M68 78v10" stroke={EDGE} strokeWidth="5" strokeLinecap="round" />
      <path d="M52 78v10M58 80v9M62 80v9M68 78v10" stroke={FUR} strokeWidth="3" strokeLinecap="round" />
      <ellipse cx="60" cy="66" rx="12" ry="16" fill={FUR} stroke={EDGE} strokeWidth="1.6" />
      <ellipse cx="60" cy="69" rx="6.5" ry="10" fill={BELLY} />
      <g transform="translate(0 -6)">
        <Head mood="hungry" />
      </g>
    </g>
  );
}

// Held up too high for comfort, by the scruff at (60, 26): stiff, trembling, a
// bead of sweat, legs splayed and paddling at the air, tail puffed out.
function Scared() {
  return (
    <g className="motion-safe:animate-cat-tremble">
      <g transform="translate(0 6)">
        <path d="M65 82c5 5 5 11 2 15" fill="none" stroke={EDGE} strokeWidth="9" strokeLinecap="round" />
        <path d="M65 82c5 5 5 11 2 15" fill="none" stroke={FUR} strokeWidth="6.6" strokeLinecap="round" />
        <path d="M67.5 86l2.5-1.5M69 91l2.6-.4M68.5 96l2.4 1" stroke={STRIPE} strokeWidth="1.4" strokeLinecap="round" />
        <g className="motion-safe:animate-cat-step" style={{ animationDuration: '0.26s' }}>
          <path d="M51 72l-8 7" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
          <path d="M51 72l-8 7" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
          <path d="M64 80l5 9" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
          <path d="M64 80l5 9" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
          <ellipse
            cx="42"
            cy="80"
            rx="3.4"
            ry="2.2"
            fill={BELLY}
            stroke={EDGE}
            strokeWidth="1.2"
            transform="rotate(40 42 80)"
          />
          <ellipse
            cx="69.5"
            cy="90"
            rx="3.4"
            ry="2.2"
            fill={BELLY}
            stroke={EDGE}
            strokeWidth="1.2"
            transform="rotate(-60 69.5 90)"
          />
        </g>
        <g className="motion-safe:animate-cat-step" style={{ animationDuration: '0.26s', animationDelay: '-0.13s' }}>
          <path d="M69 72l8 7" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
          <path d="M69 72l8 7" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
          <path d="M56 80l-5 9" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
          <path d="M56 80l-5 9" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
          <ellipse
            cx="78"
            cy="80"
            rx="3.4"
            ry="2.2"
            fill={BELLY}
            stroke={EDGE}
            strokeWidth="1.2"
            transform="rotate(-40 78 80)"
          />
          <ellipse
            cx="50.5"
            cy="90"
            rx="3.4"
            ry="2.2"
            fill={BELLY}
            stroke={EDGE}
            strokeWidth="1.2"
            transform="rotate(60 50.5 90)"
          />
        </g>
        <ellipse cx="60" cy="66" rx="12" ry="16" fill={FUR} stroke={EDGE} strokeWidth="1.6" />
        <ellipse cx="60" cy="69" rx="6.5" ry="10" fill={BELLY} />
        <g transform="translate(0 -6)">
          <Head mood="hungry" />
        </g>
        <path
          d="M83 28c-2 3-3 5-1.4 6.6s3.8 0 3.2-2.4c-.3-1.2-1-2.6-1.8-4.2z"
          fill="#B9CBF2"
          stroke="#8EA6DF"
          strokeWidth="0.8"
        />
      </g>
    </g>
  );
}

// Steadying itself after a drop: braced on wide-set legs, body low, tail up
// straight for balance, eyes wide.
function Balancing() {
  return (
    <g>
      <path d="M81 68c3-7 3-16-1-23-1-2-4-1-3 1" fill="none" stroke={EDGE} strokeWidth="6" strokeLinecap="round" />
      <path d="M81 68c3-7 3-16-1-23-1-2-4-1-3 1" fill="none" stroke={FUR} strokeWidth="3.8" strokeLinecap="round" />
      <path d="M47 75l-6 11" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M47 75l-6 11" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <path d="M77 75l6 11" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M77 75l6 11" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <ellipse
        cx="40"
        cy="86.6"
        rx="3.4"
        ry="2.2"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 40 86.6)"
      />
      <ellipse
        cx="84"
        cy="86.6"
        rx="3.4"
        ry="2.2"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 84 86.6)"
      />
      <path d="M54 78l-2 8" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M54 78l-2 8" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <path d="M70 78l2 8" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M70 78l2 8" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <ellipse
        cx="51.5"
        cy="86.8"
        rx="3.4"
        ry="2.2"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 51.5 86.8)"
      />
      <ellipse
        cx="72.5"
        cy="86.8"
        rx="3.4"
        ry="2.2"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 72.5 86.8)"
      />
      <ellipse cx="62" cy="73" rx="21" ry="10" fill={FUR} stroke={EDGE} strokeWidth="1.6" />
      <ellipse cx="61" cy="78" rx="12" ry="3.6" fill={BELLY} />
      <path d="M63 63.5l1 4M70 64l.5 4M77 66l-1 3.5" stroke={STRIPE} strokeWidth="1.8" strokeLinecap="round" />
      <g transform="translate(45 60) scale(0.74) translate(-60 -46)">
        <Head mood="hungry" />
      </g>
    </g>
  );
}

// Dancing on its hind legs, happy: both front paws thrown up in a hooray, or
// (waving) one paw up high waving and the other at its chest.
function Dancing({ waving = false }) {
  return (
    <g>
      <path d="M74 86c12 0 16-7 13-15 3-1 5 1 5 3" fill="none" stroke={EDGE} strokeWidth="6" strokeLinecap="round" />
      <path d="M74 86c12 0 16-7 13-15 3-1 5 1 5 3" fill="none" stroke={FUR} strokeWidth="3.8" strokeLinecap="round" />
      {!waving && (
        <g>
          <path d="M47 67 32 48" fill="none" stroke={EDGE} strokeWidth="8.4" strokeLinecap="round" />
          <path d="M47 67 32 48" fill="none" stroke={FUR} strokeWidth="5.8" strokeLinecap="round" />
          <ellipse
            cx="30.5"
            cy="46"
            rx="4.9"
            ry="4.4"
            fill={BELLY}
            stroke={EDGE}
            strokeWidth="1.3"
            transform="rotate(-35 30.5 46)"
          />
          <ellipse cx="30.5" cy="46" rx="1.7" ry="1.4" fill={PINK} opacity="0.75" />
        </g>
      )}
      <g
        className={waving ? 'motion-safe:animate-cat-wave' : undefined}
        style={{ transformBox: 'fill-box', transformOrigin: 'left bottom' }}
      >
        <path d="M73 67 88 48" fill="none" stroke={EDGE} strokeWidth="8.4" strokeLinecap="round" />
        <path d="M73 67 88 48" fill="none" stroke={FUR} strokeWidth="5.8" strokeLinecap="round" />
        <ellipse
          cx="89.5"
          cy="46"
          rx="4.9"
          ry="4.4"
          fill={BELLY}
          stroke={EDGE}
          strokeWidth="1.3"
          transform="rotate(35 89.5 46)"
        />
        <ellipse cx="89.5" cy="46" rx="1.7" ry="1.4" fill={PINK} opacity="0.75" />
      </g>
      <path
        d="M47 89c-5 0-7-5-6-12 1.5-12 7-21 19-21s17.5 9 19 21c1 7-1 12-6 12z"
        fill={FUR}
        stroke={EDGE}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M53 88c-3-5-3-17 7-21 10 4 10 16 7 21z" fill={BELLY} />
      <ellipse cx="52" cy="88.5" rx="5.2" ry="3" fill={BELLY} stroke={EDGE} strokeWidth="1.4" />
      <ellipse cx="68" cy="88.5" rx="5.2" ry="3" fill={BELLY} stroke={EDGE} strokeWidth="1.4" />
      <g transform="translate(60 44) scale(0.92) translate(-60 -46)">
        <Head mood="purring" />
      </g>
      {/* Waving, its other arm is bent across its chest. */}
      {waving && (
        <g>
          <path d="M45 67q3 7 10 5.6" fill="none" stroke={EDGE} strokeWidth="7.6" strokeLinecap="round" />
          <path d="M45 67q3 7 10 5.6" fill="none" stroke={FUR} strokeWidth="5.2" strokeLinecap="round" />
          <ellipse cx="57" cy="72" rx="4.4" ry="3.6" fill={BELLY} stroke={EDGE} strokeWidth="1.3" />
        </g>
      )}
    </g>
  );
}

// The newer dances, up on its hind legs as for Dancing: its arms behind it
// (their shoulders under its body) and in front, as each move has them; in
// shades for the disco; in a grass skirt and a flower garland for the hula,
// the skirt's strands swinging the way it sways (hula, -1 or 1).
const limb = (d, key) => (
  <g key={key}>
    <path d={d} fill="none" stroke={EDGE} strokeWidth="8.2" strokeLinecap="round" strokeLinejoin="round" />
    <path d={d} fill="none" stroke={FUR} strokeWidth="5.6" strokeLinecap="round" strokeLinejoin="round" />
  </g>
);
const pad = (cx, cy, turn = 0, rx = 4.6, ry = 4.1) => (
  <ellipse
    cx={cx}
    cy={cy}
    rx={rx}
    ry={ry}
    fill={BELLY}
    stroke={EDGE}
    strokeWidth="1.3"
    transform={`rotate(${turn} ${cx} ${cy})`}
  />
);
// A paw pointing, its toe out along (dx, dy).
const pointing = (cx, cy, dx, dy, turn) => (
  <g>
    <path d={`M${cx} ${cy}l${dx} ${dy}`} stroke={EDGE} strokeWidth="4.4" strokeLinecap="round" />
    <path d={`M${cx} ${cy}l${dx} ${dy}`} stroke={BELLY} strokeWidth="2.4" strokeLinecap="round" />
    {pad(cx, cy, turn)}
  </g>
);
function Shades() {
  return (
    <g>
      <path d="M41.5 43.2 47.6 43M72.4 43l6.1.2" stroke="#3B3346" strokeWidth="1.1" strokeLinecap="round" />
      <path d="M47.4 42h11l-.9 4.8c-.4 2-2 3.2-4 3.2h-1.2c-2 0-3.6-1.2-4-3.2z" fill="#3B3346" />
      <path d="M61.6 42h11l-.9 4.8c-.4 2-2 3.2-4 3.2h-1.2c-2 0-3.6-1.2-4-3.2z" fill="#3B3346" />
      <path d="M58.4 43.2q1.6-1.2 3.2 0" fill="none" stroke="#3B3346" strokeWidth="1.2" />
      <path
        d="M49.6 43.4l2.4 2.8M63.8 43.4l2.4 2.8"
        stroke="white"
        strokeOpacity="0.55"
        strokeWidth="1"
        strokeLinecap="round"
      />
    </g>
  );
}
const STRAW = ['#D9C27A', '#C4A95E', '#A9C48A'];
function GrassSkirt({ lean }) {
  const strands = Array.from({ length: 13 }, (_, index) => {
    const x = 43.6 + index * 2.73;
    const y = 75.6 + 2.6 * Math.sin((Math.PI * index) / 12);
    const end = x + lean * 2.4;
    return (
      <path
        key={index}
        d={`M${x.toFixed(1)} ${y.toFixed(1)}Q${(x + lean * 0.6).toFixed(1)} 82 ${end.toFixed(1)} 87.2`}
        fill="none"
        stroke={STRAW[index % 3]}
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    );
  });
  return (
    <g>
      <path
        d={`M43 76Q60 80 77 76L${77.6 + lean * 2.4} 87Q60 89 ${42.4 + lean * 2.4} 87z`}
        fill="#EBDDA4"
        opacity="0.6"
      />
      {strands}
      <path d="M42.6 75Q60 80 77.4 75" fill="none" stroke="#9DBF7E" strokeWidth="2.8" strokeLinecap="round" />
    </g>
  );
}
function Garland() {
  return (
    <g>
      {Array.from({ length: 9 }, (_, index) => {
        const t = index / 8;
        return (
          <circle
            key={index}
            cx={45 + 30 * t}
            cy={60 + 22 * t * (1 - t)}
            r="2.2"
            fill={index % 2 ? '#F7D58C' : '#F2B8C2'}
            stroke="#D98E9C"
            strokeWidth="0.5"
          />
        );
      })}
    </g>
  );
}
function Dancer({ mood = 'purring', behind, front, shades = false, hula = 0 }) {
  return (
    <g>
      <path d="M74 86c12 0 16-7 13-15 3-1 5 1 5 3" fill="none" stroke={EDGE} strokeWidth="6" strokeLinecap="round" />
      <path d="M74 86c12 0 16-7 13-15 3-1 5 1 5 3" fill="none" stroke={FUR} strokeWidth="3.8" strokeLinecap="round" />
      {behind}
      <path
        d="M47 89c-5 0-7-5-6-12 1.5-12 7-21 19-21s17.5 9 19 21c1 7-1 12-6 12z"
        fill={FUR}
        stroke={EDGE}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M53 88c-3-5-3-17 7-21 10 4 10 16 7 21z" fill={BELLY} />
      <ellipse cx="52" cy="88.5" rx="5.2" ry="3" fill={BELLY} stroke={EDGE} strokeWidth="1.4" />
      <ellipse cx="68" cy="88.5" rx="5.2" ry="3" fill={BELLY} stroke={EDGE} strokeWidth="1.4" />
      {hula !== 0 && <GrassSkirt lean={hula} />}
      <g transform="translate(60 44) scale(0.92) translate(-60 -46)">
        <Head mood={mood} />
        {shades && <Shades />}
      </g>
      {hula !== 0 && <Garland />}
      {front}
    </g>
  );
}
// Disco: in shades, one paw on its hip, the other pointing up high, or (down)
// down low across to the floor.
function Disco({ down = false }) {
  const hip = (
    <>
      {limb('M73 67 82.6 73.6 76 79.6')}
      {pad(74.8, 80, 20, 4, 3.6)}
    </>
  );
  const arm = down ? (
    <>
      {limb('M47 69 34.6 82.4')}
      {pointing(33.4, 83.6, -2.4, 2.8, 40)}
    </>
  ) : (
    <>
      {limb('M47 66 32 42')}
      {pointing(30.8, 40.2, -2.6, -3.8, -40)}
    </>
  );
  return <Dancer shades behind={arm} front={hip} />;
}
// The robot: arms stiff and square, one forearm up and the other down
// (switched, flip).
function Robot({ flip = false }) {
  const left = flip ? 'M47 66H35.4V79' : 'M47 66H35.4V53';
  const right = flip ? 'M73 66H84.6V53' : 'M73 66H84.6V79';
  return (
    <Dancer
      mood="content"
      behind={
        <>
          {limb(left, 'l')}
          {limb(right, 'r')}
          {pad(35.4, flip ? 81 : 51, 0, 4.2, 3.8)}
          {pad(84.6, flip ? 51 : 81, 0, 4.2, 3.8)}
        </>
      }
    />
  );
}
// The hula: both arms flowing out to one side (towards its nose, or the
// other way, back), one out long, one across its chest.
function Hula({ back = false }) {
  const behind = back ? (
    <>
      {limb('M73 66Q82 60 90 61.4')}
      {pad(91.6, 61.8, 10)}
    </>
  ) : (
    <>
      {limb('M47 66Q38 60 30 61.4')}
      {pad(28.4, 61.8, -10)}
    </>
  );
  const front = back ? (
    <>
      {limb('M47 69Q57 73.6 66.4 68')}
      {pad(68.4, 67, 0, 4.2, 3.6)}
    </>
  ) : (
    <>
      {limb('M73 69Q63 73.6 53.6 68')}
      {pad(51.6, 67, 0, 4.2, 3.6)}
    </>
  );
  return <Dancer behind={behind} front={front} hula={back ? 1 : -1} />;
}

// A path part of the way (k, 0 to 1) from one to another drawn with the same
// strokes.
const NUMBER = /-?(?:\d*\.)?\d+/g;
function between(from, to, k) {
  const ends = to.match(NUMBER);
  let index = 0;
  return from.replace(NUMBER, (value) => ` ${(Number(value) + (ends[index++] - value) * k).toFixed(2)}`);
}
// An arm from its shoulder to a paw anywhere within its reach, bending out at
// the elbow a little the nearer the paw is. (Reaching up or out the elbow hangs
// below; down, it sticks out: straight in between.) As its paw's place, its
// elbow's (the curve's handle) and its shoulder's.
function armTo([sx, sy], [px, py], reach) {
  const [dx, dy] = [px - sx, py - sy];
  const far = Math.hypot(dx, dy) || 1;
  const bend = Math.min(6, 0.6 * far, 0.55 * Math.sqrt(Math.max(0, reach * reach - far * far)));
  const out = Math.sign(sx - 60) * bend * Math.max(-1, Math.min(1, (0.35 - dy / far) * 3));
  return [
    [px, py],
    [(sx + px) / 2 - (dy / far) * out, (sy + py) / 2 + (dx / far) * out],
    [sx, sy],
  ];
}
// That arm as a path, only so much of it (k) from its paw up.
function armPath([paw, elbow, shoulder], k = 1) {
  const on = (from, to) => from.map((value, axis) => value + (to[axis] - value) * k);
  const handle = on(paw, elbow);
  const end = on(handle, on(elbow, shoulder));
  const at = (point) => point.map((value) => value.toFixed(2)).join(' ');
  return `M${at(paw)}Q${at(handle)} ${at(end)}`;
}
// Up on its hind legs with its two paws wherever they are wanted (t: the left
// one's place and the right one's, in this drawing, and how far up it is, from
// sitting, 0, to standing, 1): to write with a sparkler, say; with both thrown
// up, it is its hooray (Dancing).
export const HANDS_UP = [[30.5, 46], [89.5, 46], 1];
const SAT = {
  body: 'M44 89c-6 0-9-6-7.5-14C38.5 62 45 55 60 55s21.5 7 23.5 20c1.5 8-1.5 14-7.5 14z',
  belly: 'M52 89c-3-4-3-14 8-17 11 3 11 13 8 17z',
  tail: 'M76 84c14 1 20-8 15-17-2-4-6-4-7 0',
};
const STOOD = {
  body: 'M47 89c-5 0-7-5-6-12C42.5 65 48 56 60 56s17.5 9 19 21c1 7-1 12-6 12z',
  belly: 'M53 88c-3-5-3-17 7-21 10 4 10 16 7 21z',
  tail: 'M74 86c12 0 16-7 13-15 3-1 5 1 5 3',
};
function BothArms({ mood, t: [left, right, up = 1] = HANDS_UP }) {
  const at = (sat, stood) => sat + (stood - sat) * up;
  const tail = between(SAT.tail, STOOD.tail, up);
  return (
    <g>
      <g className="motion-safe:animate-cat-tail-swish" style={{ transformBox: 'view-box', transformOrigin: '76px 84px' }}>
        <path d={tail} fill="none" stroke={EDGE} strokeWidth={at(7.4, 6)} strokeLinecap="round" />
        <path d={tail} fill="none" stroke={FUR} strokeWidth={at(5, 3.8)} strokeLinecap="round" />
      </g>
      {[
        [left, 47],
        [right, 73],
      ].map(([paw, shoulder]) => (
        <g key={shoulder}>
          {limb(armPath(armTo([shoulder, 67], paw, 28)))}
          {pad(...paw, Math.sign(shoulder - 60) * 35, 4.9, 4.4)}
          {/* Its palm, thrown up. */}
          <ellipse
            cx={paw[0]}
            cy={paw[1]}
            rx="1.7"
            ry="1.4"
            fill={PINK}
            opacity={mood === 'purring' ? 0.75 * Math.max(0, Math.min(1, (54 - paw[1]) / 6)) : 0}
          />
        </g>
      ))}
      <path d={between(SAT.body, STOOD.body, up)} fill={FUR} stroke={EDGE} strokeWidth="1.6" strokeLinejoin="round" />
      <path d={between(SAT.belly, STOOD.belly, up)} fill={BELLY} />
      {[52, 68].map((x) => (
        <ellipse key={x} cx={x} cy="88.5" rx={at(5.6, 5.2)} ry={at(3.4, 3)} fill={BELLY} stroke={EDGE} strokeWidth="1.4" />
      ))}
      <g transform={`translate(60 ${at(46, 44)}) scale(${at(1, 0.92)}) translate(-60 -46)`}>
        <Head mood={mood} />
      </g>
    </g>
  );
}
// Sat up with a front paw wherever it is wanted (t, its place in this drawing),
// to paw at something or press on it; down on the ground it is just sitting.
// As it leaves the ground, its forearm comes away from its chest from the paw up.
export const PAW_DOWN = [52, 88.5];
function Pawing({ mood, t: paw = PAW_DOWN }) {
  const [x, y] = paw;
  const up = Math.min(1, Math.hypot(x - PAW_DOWN[0], y - PAW_DOWN[1]) / 9);
  const arm = armPath(armTo([47, 72], paw, 26), up);
  // Its toes the way its forearm points.
  const turn = up * ((Math.atan2(y - 72, x - 47) * 180) / Math.PI + 90) * 0.6;
  return (
    <>
      <Sitting mood={mood} stage={STAGES[2]} raised />
      {/* (Open at its shoulder, where it runs into its fur.) */}
      <path d={arm} fill="none" stroke={EDGE} strokeWidth="7" />
      <path d={arm} fill="none" stroke={FUR} strokeWidth="4.6" strokeLinecap="round" />
      <ellipse
        cx={x}
        cy={y}
        rx={5.6 - 0.8 * up}
        ry={3.4 + 0.9 * up}
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.4"
        transform={`rotate(${turn.toFixed(1)} ${x} ${y})`}
      />
    </>
  );
}
// Turning round where it sits, from facing out (t 0, its sitting pose) to
// sitting with its back to you (1): what is on its front goes round its side
// and out of sight (to the left), what is on its back comes round the other,
// and its tail sweeps round the outside to lie in front.
function Turning({ t = 1 }) {
  const turned = Math.PI * t;
  // Something so far round it (from, radians) and out from its middle (r):
  // where that is seen, and how foreshortened; or null, round the far side.
  const round = (from, r) => {
    const at = from - turned;
    return Math.cos(at) > 0.02 ? { x: 60 + r * Math.sin(at), squash: Math.cos(at) } : null;
  };
  const from = (x, r) => Math.asin((x - 60) / r);
  const on = (key, place, draw) =>
    place && (
      <g key={key} transform={`translate(${place.x.toFixed(2)} 0) scale(${place.squash.toFixed(3)} 1)`}>
        {draw}
      </g>
    );
  const front = t < 0.5;
  // Its tail: from behind it, round its side, to the middle of its back.
  const base = 60 + 23.5 * Math.sin(turned);
  const via = Math.max(76, base);
  const tail = `M${base} ${84 - 4 * t}Q${(base + via) / 2} ${84 + 3.4 * t} ${via} ${84.2 + 1.6 * t}C90 ${85 + t} 96 76 91 67 89 63 85 63 84 67`;
  const tailed = (
    <g className="motion-safe:animate-cat-tail-swish" style={{ transformBox: 'view-box', transformOrigin: '76px 84px' }}>
      {/* (Its outline open at its root, where it runs into the fur of its back.) */}
      <circle cx="84" cy="67" r="3.7" fill={EDGE} />
      <path d={tail} fill="none" stroke={EDGE} strokeWidth="7.4" />
      <path d={tail} fill="none" stroke={FUR} strokeWidth="5" strokeLinecap="round" />
    </g>
  );
  const ear = Math.max(0, 1 - 2.4 * t);
  // Turning, its head leads a little the way it goes.
  const lean = -2.4 * Math.sin(turned);
  return (
    <g>
      {front && tailed}
      <path
        d="M44 89c-6 0-9-6-7.5-14C38.5 62 45 55 60 55s21.5 7 23.5 20c1.5 8-1.5 14-7.5 14z"
        fill={FUR}
        stroke={EDGE}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <clipPath id="cat-turn-body">
        <path d="M44 88.2c-5.4 0-8.2-5.6-6.7-13C39.2 62.8 45.4 55.8 60 55.8s20.8 7 22.7 19.4c1.5 7.4-1.3 13-6.7 13z" />
      </clipPath>
      <g clipPath="url(#cat-turn-body)">
        {on('belly', round(0, 22), <path d="M-8 89c-3-4-3-14 8-17 11 3 11 13 8 17z" fill={BELLY} />)}
        {on(
          'back',
          round(Math.PI, 22),
          <path
            d="M-8.6 63.4q8.6 3.4 17.2 0M-9.6 69.8q9.6 3.6 19.2 0M-8.4 76.2q8.4 3.2 16.8 0"
            fill="none"
            stroke={STRIPE}
            strokeWidth="2"
            strokeLinecap="round"
          />,
        )}
      </g>
      {[52, 68].map((x) =>
        on(
          x,
          round(from(x, 23), 23),
          <ellipse cx="0" cy="88.5" rx={5.6 / Math.cos(from(x, 23))} ry="3.4" fill={BELLY} stroke={EDGE} strokeWidth="1.4" />,
        ),
      )}
      {!front && tailed}
      <g transform={`translate(${lean.toFixed(2)} 0)`}>
        <g style={TILT}>
          {[
            ['left', 'M43 42 41 25 53 34z', 'M45 39 44 30 50 35z'],
            ['right', 'M77 42 79 25 67 34z', 'M75 39 76 30 70 35z'],
          ].map(([side, outer, inner]) => (
            <g key={side} {...EAR_FLICK(side)}>
              <path d={outer} fill={FUR} stroke={EDGE} strokeWidth="1.6" strokeLinejoin="round" />
              <path d={inner} fill={PINK} opacity={0.8 * ear} />
            </g>
          ))}
          <ellipse cx="60" cy="46" rx="20.5" ry="17" fill={FUR} stroke={EDGE} strokeWidth="1.6" />
          <clipPath id="cat-turn-head">
            <ellipse cx="60" cy="46" rx="19.7" ry="16.2" />
          </clipPath>
          <g clipPath="url(#cat-turn-head)">
            {on(
              'brow',
              round(0, 16),
              <path d="M-4 30.5v4.5M0 30v5.5M4 30.5v4.5" stroke={STRIPE} strokeWidth="1.8" strokeLinecap="round" />,
            )}
            {on(
              'nape',
              round(Math.PI, 18),
              <path
                d="M-5.4 29.6q.8 5 .2 9M0 29v12.4M5.4 29.6q-.8 5-.2 9"
                fill="none"
                stroke={STRIPE}
                strokeWidth="2"
                strokeLinecap="round"
              />,
            )}
            {on('muzzle', round(0, 21), <ellipse cx="0" cy="52" rx="8" ry="5.6" fill={BELLY} />)}
            {[47.5, 72.5].map((x) =>
              on(
                x,
                round(from(x, 21), 21),
                <ellipse cx="0" cy="51" rx={3.4 / Math.cos(from(x, 21))} ry="2" fill={PINK} opacity="0.45" />,
              ),
            )}
            {[53, 67].map((x) =>
              on(
                x,
                round(from(x, 21), 21),
                <>
                  <ellipse cx="0" cy="45.5" rx={2.7 / Math.cos(from(x, 21))} ry="2.7" fill={EYE} />
                  <circle cx="0.9" cy="44.5" r="0.9" fill="white" />
                </>,
              ),
            )}
            {on(
              'nose',
              round(0, 23),
              <>
                <path d="M-1.6 50h3.2l-1.6 1.8z" fill={PINK} stroke={EDGE} strokeWidth="0.6" strokeLinejoin="round" />
                <path d="M-3 52.6q1.5 2 3 0q1.5 2 3 0" fill="none" stroke={EYE} strokeWidth="1.1" strokeLinecap="round" />
              </>,
            )}
          </g>
          <path
            d="M44 50h-8M44 53l-7.5 2M76 50h8M76 53l7.5 2"
            stroke={EDGE}
            strokeWidth="0.8"
            strokeLinecap="round"
            opacity={0.7 * Math.max(0, 1 - 4 * t)}
          />
        </g>
      </g>
    </g>
  );
}

// Full to bursting (a food coma): slumped back sitting, its tummy round and
// up, hind feet stuck out in front, front paws resting on its tummy, or one
// patting it (pat).
function Stuffed({ mood = 'purring', pat = false }) {
  return (
    <g>
      <Sitting mood={mood} stage={STAGES[2]} holding />
      {pad(48.6, 87.4, -24, 5, 2.9)}
      {pad(71.4, 87.4, 24, 5, 2.9)}
      <ellipse cx="60" cy="78.6" rx="15.4" ry="11.4" fill={FUR} stroke={EDGE} strokeWidth="1.6" />
      <ellipse cx="60" cy="80" rx="11.4" ry="8.4" fill={BELLY} />
      <path d="M58.6 80.2q1.4 1.4 2.8 0" fill="none" stroke={EDGE} strokeWidth="0.9" strokeLinecap="round" />
      {pad(46.6, 75.6, 20, 4, 3.4)}
      {pat ? pad(72.6, 69.4, -20, 4, 3.4) : pad(73.4, 75.6, -20, 4, 3.4)}
    </g>
  );
}

// Pronking for joy: sprung straight up on stiff legs, all four straight down,
// back level, tail straight up with its tip curled, eyes shut happy.
function Pronking() {
  const leg = (d) => (
    <>
      <path d={d} fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d={d} fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
    </>
  );
  return (
    <g>
      <path
        d="M80 64c3-7 3.4-15 1-22-1-3 2-5.4 4.4-3.4"
        fill="none"
        stroke={EDGE}
        strokeWidth="6"
        strokeLinecap="round"
      />
      <path
        d="M80 64c3-7 3.4-15 1-22-1-3 2-5.4 4.4-3.4"
        fill="none"
        stroke={FUR}
        strokeWidth="3.8"
        strokeLinecap="round"
      />
      {leg('M48 72v13')}
      {leg('M54 74v13')}
      {leg('M68 74v13')}
      {leg('M74 72v13')}
      {pad(48, 85.6, 0, 3.4, 2.2)}
      {pad(54, 87.6, 0, 3.4, 2.2)}
      {pad(68, 87.6, 0, 3.4, 2.2)}
      {pad(74, 85.6, 0, 3.4, 2.2)}
      <ellipse cx="62" cy="69" rx="20" ry="11.6" fill={FUR} stroke={EDGE} strokeWidth="1.6" />
      <ellipse cx="61" cy="75" rx="11" ry="4" fill={BELLY} />
      <path d="M63 58.6l1 4M70 59l.5 4M77 61l-1 3.5" stroke={STRIPE} strokeWidth="1.8" strokeLinecap="round" />
      <g transform="translate(45 55) scale(0.74) translate(-60 -46)">
        <Head mood="purring" />
      </g>
    </g>
  );
}

// A hop, all four paws tucked under, tail up: bouncing on a GPU's tile.
function Hopping() {
  return (
    <g>
      <path d="M81 68c7-2 9-10 6-17-1-2.6-4.6-2-4 .6" fill="none" stroke={EDGE} strokeWidth="6" strokeLinecap="round" />
      <path
        d="M81 68c7-2 9-10 6-17-1-2.6-4.6-2-4 .6"
        fill="none"
        stroke={FUR}
        strokeWidth="3.8"
        strokeLinecap="round"
      />
      <ellipse
        cx="50"
        cy="83.5"
        rx="3.4"
        ry="2.2"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 50 83.5)"
      />
      <ellipse
        cx="56"
        cy="84.5"
        rx="3.4"
        ry="2.2"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 56 84.5)"
      />
      <ellipse
        cx="68"
        cy="84.5"
        rx="3.4"
        ry="2.2"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 68 84.5)"
      />
      <ellipse
        cx="74"
        cy="83.5"
        rx="3.4"
        ry="2.2"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 74 83.5)"
      />
      <ellipse cx="62" cy="72" rx="20" ry="12.5" fill={FUR} stroke={EDGE} strokeWidth="1.6" />
      <ellipse cx="61" cy="78" rx="11" ry="4.4" fill={BELLY} />
      <path d="M63 61l1 4M70 61.5l.5 4M77 63.5l-1 3.5" stroke={STRIPE} strokeWidth="1.8" strokeLinecap="round" />
      <g transform="translate(45 58) scale(0.74) translate(-60 -46)">
        <Head mood="purring" />
      </g>
    </g>
  );
}

// A fright: back hunched up high, fur bristling along it, legs stiff and
// splayed, tail puffed straight up, eyes wide.
function Startled() {
  return (
    <g>
      <path d="M81 68c4-8 5-18 2-29" fill="none" stroke={EDGE} strokeWidth="10.5" strokeLinecap="round" />
      <path d="M81 68c4-8 5-18 2-29" fill="none" stroke={FUR} strokeWidth="8" strokeLinecap="round" />
      <path
        d="M79 44l-2.6-1.4M86.4 45l2.6-1.2M78.6 52l-2.8-.8M87.4 53.6l2.8-.6M79.4 60l-2.6-.4"
        stroke={EDGE}
        strokeWidth="1.1"
        strokeLinecap="round"
      />
      <path d="M46 75l-3 11" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M46 75l-3 11" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <path d="M52 74.6l-1 11.6" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M52 74.6l-1 11.6" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <path d="M72 74.6l1 11.6" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M72 74.6l1 11.6" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <path d="M78 75l3 11" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M78 75l3 11" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <ellipse cx="42.6" cy="87.2" rx="3.4" ry="2.2" fill={BELLY} stroke={EDGE} strokeWidth="1.2" />
      <ellipse cx="50.8" cy="87.4" rx="3.4" ry="2.2" fill={BELLY} stroke={EDGE} strokeWidth="1.2" />
      <ellipse cx="73.2" cy="87.4" rx="3.4" ry="2.2" fill={BELLY} stroke={EDGE} strokeWidth="1.2" />
      <ellipse cx="81.4" cy="87.2" rx="3.4" ry="2.2" fill={BELLY} stroke={EDGE} strokeWidth="1.2" />
      <path
        d="M41 78c-1-15 8-27 21-27s22 12 21 27c-6-2.6-13-3.6-21-3.6s-15 1-21 3.6z"
        fill={FUR}
        stroke={EDGE}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <ellipse cx="62" cy="73" rx="10" ry="2.6" fill={BELLY} />
      <path
        d="M49 57.5l1-3.4 2.2 2.4.8-3.6 2.4 2.2.6-3.6 2.6 2 .4-3.6 2.6 1.8.4-3.4 2.4 2 .6-3.4 2.2 2.4.8-3.2 1.8 2.8"
        fill="none"
        stroke={EDGE}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="M60 58l.6 4M67 58.4l-.2 4M73 61l-.8 3.4" stroke={STRIPE} strokeWidth="1.8" strokeLinecap="round" />
      <g transform="translate(40 60) scale(0.74) translate(-60 -46)">
        <Head mood="hungry" />
      </g>
    </g>
  );
}

// Melted flat on a warm GPU: sprawled out, legs stretched front and back,
// cheek down, eyes shut, blissful.
function Melted() {
  return (
    <g>
      <path d="M88 84c5 0 9 1.6 11 4" fill="none" stroke={EDGE} strokeWidth="5.4" strokeLinecap="round" />
      <path d="M88 84c5 0 9 1.6 11 4" fill="none" stroke={FUR} strokeWidth="3.4" strokeLinecap="round" />
      <path d="M44 86H30" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M44 86H30" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <path d="M84 86.5h12" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M84 86.5h12" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <ellipse
        cx="28.5"
        cy="86.8"
        rx="3.4"
        ry="2.2"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 28.5 86.8)"
      />
      <ellipse
        cx="97.5"
        cy="87.2"
        rx="3.4"
        ry="2.2"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 97.5 87.2)"
      />
      <ellipse cx="63" cy="83.5" rx="26" ry="6.6" fill={FUR} stroke={EDGE} strokeWidth="1.6" />
      <path d="M58 78l1 3M66 77.5l.5 3M74 78l-1 3" stroke={STRIPE} strokeWidth="1.7" strokeLinecap="round" />
      <g transform="translate(38 80) rotate(-8) scale(0.62) translate(-60 -46)">
        <Head mood="asleep" />
      </g>
    </g>
  );
}

// Galloping: stretched right out, front legs reaching ahead and hind legs
// pushing off behind, ears back; or gathered, all four legs bunched under it.
function Galloping({ mood = 'content', gathered = false }) {
  return (
    <g>
      {gathered ? (
        <g>
          <path d="M78 70c7-3 9-11 5-17-1-2-4-1-3 1" fill="none" stroke={EDGE} strokeWidth="6" strokeLinecap="round" />
          <path d="M78 70c7-3 9-11 5-17-1-2-4-1-3 1" fill="none" stroke={FUR} strokeWidth="3.8" strokeLinecap="round" />
          <path d="M52 78l6 8" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
          <path d="M52 78l6 8" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
          <path d="M55 78l7 9" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
          <path d="M55 78l7 9" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
          <path d="M72 78l-7 8" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
          <path d="M72 78l-7 8" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
          <path d="M70 79l-9 8" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
          <path d="M70 79l-9 8" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
          <ellipse
            cx="58.5"
            cy="87.2"
            rx="3.4"
            ry="2.2"
            fill={BELLY}
            stroke={EDGE}
            strokeWidth="1.2"
            transform="rotate(30 58.5 87.2)"
          />
          <ellipse
            cx="62.5"
            cy="88"
            rx="3.4"
            ry="2.2"
            fill={BELLY}
            stroke={EDGE}
            strokeWidth="1.2"
            transform="rotate(30 62.5 88)"
          />
          <ellipse
            cx="64.5"
            cy="87.2"
            rx="3.4"
            ry="2.2"
            fill={BELLY}
            stroke={EDGE}
            strokeWidth="1.2"
            transform="rotate(-30 64.5 87.2)"
          />
          <ellipse
            cx="60.5"
            cy="88"
            rx="3.4"
            ry="2.2"
            fill={BELLY}
            stroke={EDGE}
            strokeWidth="1.2"
            transform="rotate(-30 60.5 88)"
          />
          <ellipse cx="62" cy="72.5" rx="18" ry="11" fill={FUR} stroke={EDGE} strokeWidth="1.6" />
          <ellipse cx="61" cy="78" rx="10" ry="4.2" fill={BELLY} />
          <path d="M62 62.5l1 4M68.5 63l.4 4M75 65.5l-.8 3.4" stroke={STRIPE} strokeWidth="1.8" strokeLinecap="round" />
          <g transform="translate(46 62) scale(0.72) translate(-60 -46)">
            <Head mood={mood} />
          </g>
        </g>
      ) : (
        <g>
          <path d="M84 66c7-1 12-5 15-11" fill="none" stroke={EDGE} strokeWidth="6" strokeLinecap="round" />
          <path d="M84 66c7-1 12-5 15-11" fill="none" stroke={FUR} strokeWidth="3.8" strokeLinecap="round" />
          <path d="M48 74 33 80" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
          <path d="M48 74 33 80" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
          <path d="M51 76 37 86" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
          <path d="M51 76 37 86" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
          <path d="M76 74l16 6" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
          <path d="M76 74l16 6" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
          <path d="M73 76l13 10" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
          <path d="M73 76l13 10" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
          <ellipse
            cx="31.5"
            cy="80.5"
            rx="3.4"
            ry="2.2"
            fill={BELLY}
            stroke={EDGE}
            strokeWidth="1.2"
            transform="rotate(-15 31.5 80.5)"
          />
          <ellipse
            cx="35.5"
            cy="86.6"
            rx="3.4"
            ry="2.2"
            fill={BELLY}
            stroke={EDGE}
            strokeWidth="1.2"
            transform="rotate(-30 35.5 86.6)"
          />
          <ellipse
            cx="93.5"
            cy="80.5"
            rx="3.4"
            ry="2.2"
            fill={BELLY}
            stroke={EDGE}
            strokeWidth="1.2"
            transform="rotate(15 93.5 80.5)"
          />
          <ellipse
            cx="87.5"
            cy="86.6"
            rx="3.4"
            ry="2.2"
            fill={BELLY}
            stroke={EDGE}
            strokeWidth="1.2"
            transform="rotate(30 87.5 86.6)"
          />
          <ellipse
            cx="62"
            cy="70"
            rx="23"
            ry="9"
            fill={FUR}
            stroke={EDGE}
            strokeWidth="1.6"
            transform="rotate(-4 62 70)"
          />
          <ellipse cx="61" cy="75" rx="13" ry="3.4" fill={BELLY} />
          <path d="M60 61.5l1 4M67.5 61l.4 4M75 62l-.8 3.6" stroke={STRIPE} strokeWidth="1.8" strokeLinecap="round" />
          <g transform="translate(41 62) rotate(-6) scale(0.72) translate(-60 -46)">
            <Head mood={mood} />
          </g>
        </g>
      )}
    </g>
  );
}

// Skidding to a stop: leaning back, front legs braced out stiff ahead, tail up,
// eyes wide.
function Skidding() {
  return (
    <g>
      <path d="M83 64c5-5 6-14 2-21-1-2-4-1-3 1" fill="none" stroke={EDGE} strokeWidth="6" strokeLinecap="round" />
      <path d="M83 64c5-5 6-14 2-21-1-2-4-1-3 1" fill="none" stroke={FUR} strokeWidth="3.8" strokeLinecap="round" />
      <g>
        <path d="M48 78 36 87" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
        <path d="M48 78 36 87" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
        <path d="M52 79 42 87.5" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
        <path d="M52 79 42 87.5" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
        <path d="M76 77l2 10" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
        <path d="M76 77l2 10" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
        <path d="M80 75l3 12" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
        <path d="M80 75l3 12" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
        <ellipse
          cx="34.5"
          cy="88"
          rx="3.4"
          ry="2.2"
          fill={BELLY}
          stroke={EDGE}
          strokeWidth="1.2"
          transform="rotate(-15 34.5 88)"
        />
        <ellipse
          cx="40.5"
          cy="88.2"
          rx="3.4"
          ry="2.2"
          fill={BELLY}
          stroke={EDGE}
          strokeWidth="1.2"
          transform="rotate(-15 40.5 88.2)"
        />
        <ellipse
          cx="78.5"
          cy="88"
          rx="3.4"
          ry="2.2"
          fill={BELLY}
          stroke={EDGE}
          strokeWidth="1.2"
          transform="rotate(0 78.5 88)"
        />
        <ellipse
          cx="83.5"
          cy="88"
          rx="3.4"
          ry="2.2"
          fill={BELLY}
          stroke={EDGE}
          strokeWidth="1.2"
          transform="rotate(0 83.5 88)"
        />
      </g>
      <ellipse
        cx="64"
        cy="72"
        rx="20"
        ry="10.5"
        fill={FUR}
        stroke={EDGE}
        strokeWidth="1.6"
        transform="rotate(-12 64 72)"
      />
      <ellipse cx="62" cy="77" rx="11" ry="3.8" fill={BELLY} transform="rotate(-12 62 77)" />
      <path d="M66 61l1.4 3.8M73 61l.8 4M79 63.5l-.4 3.8" stroke={STRIPE} strokeWidth="1.8" strokeLinecap="round" />
      <g transform="translate(44 58) rotate(-10) scale(0.72) translate(-60 -46)">
        <Head mood="hungry" />
      </g>
      <path d="M26 87.5h7M24 84h5" stroke="#CBD5E1" strokeWidth="1.2" strokeLinecap="round" />
    </g>
  );
}

// Hanging by its front paws from an edge, its paws hooked over it, its head
// just below, body dangling, hind legs kicking, tail hanging. From a GPU's
// ring (ring), both paws together round the top of it (the stroke's middle a
// little below the line y = 88, which it swings about), arms up over its
// head, and the rest of it a little lower.
function Hanging({ mood = 'hungry', ring = false }) {
  if (ring) {
    return (
      <g>
        <path d="M51 105 56.6 92.6" fill="none" stroke={EDGE} strokeWidth="6.6" strokeLinecap="round" />
        <path d="M51 105 56.6 92.6" fill="none" stroke={FUR} strokeWidth="4.2" strokeLinecap="round" />
        <path d="M69 105 63.4 92.6" fill="none" stroke={EDGE} strokeWidth="6.6" strokeLinecap="round" />
        <path d="M69 105 63.4 92.6" fill="none" stroke={FUR} strokeWidth="4.2" strokeLinecap="round" />
        <g transform="translate(0 5)">
          <HangingBody mood={mood} />
        </g>
        <ellipse
          cx="56.8"
          cy="90.2"
          rx="3.6"
          ry="2.9"
          fill={BELLY}
          stroke={EDGE}
          strokeWidth="1.2"
          transform="rotate(-8 56.8 90.2)"
        />
        <ellipse
          cx="63.2"
          cy="90.2"
          rx="3.6"
          ry="2.9"
          fill={BELLY}
          stroke={EDGE}
          strokeWidth="1.2"
          transform="rotate(8 63.2 90.2)"
        />
      </g>
    );
  }
  return (
    <g>
      <HangingBody mood={mood} arms />
      <ellipse
        cx="45.5"
        cy="87.4"
        rx="4"
        ry="3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 45.5 87.4)"
      />
      <ellipse
        cx="74.5"
        cy="87.4"
        rx="4"
        ry="3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 74.5 87.4)"
      />
    </g>
  );
}
// All of a hanging cat but its paws (and, unless arms, its arms): tail, kicking
// hind legs, body and head.
function HangingBody({ mood, arms = false }) {
  return (
    <g>
      <path d="M64 128c3 6 2 11-2 14" fill="none" stroke={EDGE} strokeWidth="5.4" strokeLinecap="round" />
      <path d="M64 128c3 6 2 11-2 14" fill="none" stroke={FUR} strokeWidth="3.4" strokeLinecap="round" />
      <g className="motion-safe:animate-cat-step" style={{ animationDuration: '0.34s' }}>
        <path d="M55 127l-2 9" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
        <path d="M55 127l-2 9" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
        <ellipse
          cx="52.6"
          cy="137"
          rx="3.4"
          ry="2.3"
          fill={BELLY}
          stroke={EDGE}
          strokeWidth="1.2"
          transform="rotate(0 52.6 137)"
        />
      </g>
      <g className="motion-safe:animate-cat-step" style={{ animationDuration: '0.34s', animationDelay: '-0.17s' }}>
        <path d="M65 127l2 9" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
        <path d="M65 127l2 9" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
        <ellipse
          cx="67.4"
          cy="137"
          rx="3.4"
          ry="2.3"
          fill={BELLY}
          stroke={EDGE}
          strokeWidth="1.2"
          transform="rotate(0 67.4 137)"
        />
      </g>
      <ellipse cx="60" cy="120" rx="10.5" ry="13" fill={FUR} stroke={EDGE} strokeWidth="1.6" />
      <ellipse cx="60" cy="122" rx="5.6" ry="8" fill={BELLY} />
      {arms && (
        <>
          <path d="M50 101 46 90" fill="none" stroke={EDGE} strokeWidth="6.6" strokeLinecap="round" />
          <path d="M50 101 46 90" fill="none" stroke={FUR} strokeWidth="4.2" strokeLinecap="round" />
          <path d="M70 101 74 90" fill="none" stroke={EDGE} strokeWidth="6.6" strokeLinecap="round" />
          <path d="M70 101 74 90" fill="none" stroke={FUR} strokeWidth="4.2" strokeLinecap="round" />
        </>
      )}
      <g transform="translate(60 104) scale(0.72) translate(-60 -46)">
        <Head mood={mood} />
      </g>
    </g>
  );
}

// Hauling itself back up over an edge, as onto a windowsill: forearms flat
// along the edge, paws together under its chin, head up and screwed up with
// effort (a bead of sweat), body hanging below, hind legs kicking in turn.
function Scrambling() {
  return (
    <g>
      <path d="M64 114c2 6 7 9 11 7" fill="none" stroke={EDGE} strokeWidth="5.4" strokeLinecap="round" />
      <path d="M64 114c2 6 7 9 11 7" fill="none" stroke={FUR} strokeWidth="3.4" strokeLinecap="round" />
      <g className="motion-safe:animate-cat-step" style={{ animationDuration: '0.24s' }}>
        <path d="M55 113l-3 9" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
        <path d="M55 113l-3 9" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
        <ellipse
          cx="51.6"
          cy="123"
          rx="3.4"
          ry="2.3"
          fill={BELLY}
          stroke={EDGE}
          strokeWidth="1.2"
          transform="rotate(15 51.6 123)"
        />
      </g>
      <g className="motion-safe:animate-cat-step" style={{ animationDuration: '0.24s', animationDelay: '-0.12s' }}>
        <path d="M65 113l3 9" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
        <path d="M65 113l3 9" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
        <ellipse
          cx="68.4"
          cy="123"
          rx="3.4"
          ry="2.3"
          fill={BELLY}
          stroke={EDGE}
          strokeWidth="1.2"
          transform="rotate(-15 68.4 123)"
        />
      </g>
      <ellipse cx="60" cy="98.5" rx="11" ry="17" fill={FUR} stroke={EDGE} strokeWidth="1.6" />
      <ellipse cx="60" cy="102" rx="5.6" ry="10" fill={BELLY} />
      <path d="M42 90 52 86.6" fill="none" stroke={EDGE} strokeWidth="7" strokeLinecap="round" />
      <path d="M42 90 52 86.6" fill="none" stroke={FUR} strokeWidth="4.6" strokeLinecap="round" />
      <path d="M78 90 68 86.6" fill="none" stroke={EDGE} strokeWidth="7" strokeLinecap="round" />
      <path d="M78 90 68 86.6" fill="none" stroke={FUR} strokeWidth="4.6" strokeLinecap="round" />
      <g transform="translate(60 71) scale(0.74) translate(-60 -46)">
        <Head mood="sneeze" />
      </g>
      <ellipse
        cx="54"
        cy="86.4"
        rx="4.2"
        ry="2.8"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 54 86.4)"
      />
      <ellipse
        cx="66"
        cy="86.4"
        rx="4.2"
        ry="2.8"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 66 86.4)"
      />
      <path
        d="M74 56c-1.6 2.4-2.4 4-1.2 5.2s3 0 2.6-1.8c-.2-1-.8-2-1.4-3.4z"
        fill="#B9CBF2"
        stroke="#8EA6DF"
        strokeWidth="0.7"
      />
    </g>
  );
}

// Stopping to sniff: nose down to the edge, rump up, tail up, ears forward.
function Sniffing() {
  return (
    <g>
      <path d="M83 66c5-5 7-14 3-21-1-2-4-1-3 1" fill="none" stroke={EDGE} strokeWidth="6" strokeLinecap="round" />
      <path d="M83 66c5-5 7-14 3-21-1-2-4-1-3 1" fill="none" stroke={FUR} strokeWidth="3.8" strokeLinecap="round" />
      <path d="M48 77l-2 9" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M48 77l-2 9" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <path d="M54 78l-1 9" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M54 78l-1 9" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <path d="M74 76l1 10" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M74 76l1 10" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <path d="M80 74l2 12" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M80 74l2 12" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <ellipse
        cx="45.6"
        cy="87.4"
        rx="3.4"
        ry="2.3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 45.6 87.4)"
      />
      <ellipse
        cx="52.6"
        cy="87.6"
        rx="3.4"
        ry="2.3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 52.6 87.6)"
      />
      <ellipse
        cx="75.4"
        cy="87.6"
        rx="3.4"
        ry="2.3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 75.4 87.6)"
      />
      <ellipse
        cx="82.4"
        cy="87.4"
        rx="3.4"
        ry="2.3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 82.4 87.4)"
      />
      <ellipse
        cx="66"
        cy="72"
        rx="19"
        ry="10"
        fill={FUR}
        stroke={EDGE}
        strokeWidth="1.6"
        transform="rotate(10 66 72)"
      />
      <ellipse cx="64" cy="77" rx="10.5" ry="3.6" fill={BELLY} transform="rotate(10 64 77)" />
      <path d="M64 62.5l1 4M71 64l.4 4M77 67l-.8 3.6" stroke={STRIPE} strokeWidth="1.8" strokeLinecap="round" />
      <g transform="translate(42 75) rotate(-14) scale(0.7) translate(-60 -46)">
        <Head mood="content" />
      </g>
    </g>
  );
}

// Up on its hind legs, front paws pressed flat against the glass in front of
// it (pink pads and toe beans showing), eyes wide.
function Pressing() {
  return (
    <g>
      <path d="M74 86c12 0 16-7 13-15 3-1 5 1 5 3" fill="none" stroke={EDGE} strokeWidth="6" strokeLinecap="round" />
      <path d="M74 86c12 0 16-7 13-15 3-1 5 1 5 3" fill="none" stroke={FUR} strokeWidth="3.8" strokeLinecap="round" />
      <path
        d="M47 89c-5 0-7-5-6-12 1.5-12 7-21 19-21s17.5 9 19 21c1 7-1 12-6 12z"
        fill={FUR}
        stroke={EDGE}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M53 88c-3-5-3-17 7-21 10 4 10 16 7 21z" fill={BELLY} />
      <ellipse cx="52" cy="88.5" rx="5.2" ry="3" fill={BELLY} stroke={EDGE} strokeWidth="1.4" />
      <ellipse cx="68" cy="88.5" rx="5.2" ry="3" fill={BELLY} stroke={EDGE} strokeWidth="1.4" />
      <g transform="translate(60 44) scale(0.92) translate(-60 -46)">
        <Head mood="hungry" />
      </g>
      <g>
        <ellipse cx="46" cy="60" rx="5.6" ry="6" fill={BELLY} stroke={EDGE} strokeWidth="1.3" />
        <ellipse cx="46" cy="62" rx="2.6" ry="2.2" fill={PINK} />
        <circle cx="43.4" cy="57" r="1.1" fill={PINK} />
        <circle cx="46" cy="56.2" r="1.1" fill={PINK} />
        <circle cx="48.6" cy="57" r="1.1" fill={PINK} />
      </g>
      <g>
        <ellipse cx="74" cy="60" rx="5.6" ry="6" fill={BELLY} stroke={EDGE} strokeWidth="1.3" />
        <ellipse cx="74" cy="62" rx="2.6" ry="2.2" fill={PINK} />
        <circle cx="71.4" cy="57" r="1.1" fill={PINK} />
        <circle cx="74" cy="56.2" r="1.1" fill={PINK} />
        <circle cx="76.6" cy="57" r="1.1" fill={PINK} />
      </g>
    </g>
  );
}

// Tucked into a tight ball mid-backflip: paws pulled in under its chin, tail
// wrapped round, eyes shut with glee.
function Tucked() {
  return (
    <g>
      <path d="M71 79c8 2 13-4 11-11-1-3-4-3-5 0" fill="none" stroke={EDGE} strokeWidth="6" strokeLinecap="round" />
      <path d="M71 79c8 2 13-4 11-11-1-3-4-3-5 0" fill="none" stroke={FUR} strokeWidth="3.8" strokeLinecap="round" />
      <circle cx="60" cy="70" r="14.5" fill={FUR} stroke={EDGE} strokeWidth="1.6" />
      <ellipse cx="60" cy="75" rx="8" ry="6.5" fill={BELLY} />
      <g transform="translate(60 61) scale(0.64) translate(-60 -46)">
        <Head mood="purring" />
      </g>
      <ellipse
        cx="53"
        cy="73"
        rx="3.4"
        ry="2.4"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(20 53 73)"
      />
      <ellipse
        cx="67"
        cy="73"
        rx="3.4"
        ry="2.4"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(-20 67 73)"
      />
      <ellipse
        cx="55"
        cy="81"
        rx="3.4"
        ry="2.4"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(10 55 81)"
      />
      <ellipse
        cx="65"
        cy="81"
        rx="3.4"
        ry="2.4"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(-10 65 81)"
      />
    </g>
  );
}

// Pushing something along to its left: leaning right in, front paws braced
// flat against it (at x = 34), hind legs digging in behind, tail out straight,
// face screwed up with effort.
function Pushing() {
  return (
    <g>
      <path d="M80 70c6 0 11-2 15-6" fill="none" stroke={EDGE} strokeWidth="6" strokeLinecap="round" />
      <path d="M80 70c6 0 11-2 15-6" fill="none" stroke={FUR} strokeWidth="3.8" strokeLinecap="round" />
      <g className="motion-safe:animate-cat-step" style={{ animationDuration: '0.36s' }}>
        <path d="M74 77l8 10" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
        <path d="M74 77l8 10" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
        <ellipse
          cx="83"
          cy="87.6"
          rx="3.4"
          ry="2.3"
          fill={BELLY}
          stroke={EDGE}
          strokeWidth="1.2"
          transform="rotate(20 83 87.6)"
        />
      </g>
      <g className="motion-safe:animate-cat-step" style={{ animationDuration: '0.36s', animationDelay: '-0.18s' }}>
        <path d="M70 79l5 8" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
        <path d="M70 79l5 8" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
        <ellipse
          cx="76"
          cy="87.8"
          rx="3.4"
          ry="2.3"
          fill={BELLY}
          stroke={EDGE}
          strokeWidth="1.2"
          transform="rotate(20 76 87.8)"
        />
      </g>
      <ellipse
        cx="62"
        cy="72"
        rx="20"
        ry="10"
        fill={FUR}
        stroke={EDGE}
        strokeWidth="1.6"
        transform="rotate(14 62 72)"
      />
      <ellipse cx="60" cy="77" rx="11" ry="3.6" fill={BELLY} transform="rotate(14 60 77)" />
      <path d="M62 62l1.6 3.8M69 64l1 4M76 67.6l-.2 3.8" stroke={STRIPE} strokeWidth="1.8" strokeLinecap="round" />
      <path d="M50 70 36 66" fill="none" stroke={EDGE} strokeWidth="6.6" strokeLinecap="round" />
      <path d="M50 70 36 66" fill="none" stroke={FUR} strokeWidth="4.2" strokeLinecap="round" />
      <path d="M51 75 36 74" fill="none" stroke={EDGE} strokeWidth="6.6" strokeLinecap="round" />
      <path d="M51 75 36 74" fill="none" stroke={FUR} strokeWidth="4.2" strokeLinecap="round" />
      <ellipse
        cx="34.6"
        cy="65.6"
        rx="3.8"
        ry="2.4"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(80 34.6 65.6)"
      />
      <ellipse
        cx="34.6"
        cy="74"
        rx="3.8"
        ry="2.4"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(80 34.6 74)"
      />
      <g transform="translate(46 64) rotate(10) scale(0.7) translate(-60 -46)">
        <Head mood="sneeze" />
      </g>
    </g>
  );
}

// A mule kick: head down, front paws planted, rump up, both hind legs kicked
// straight out behind, tail up, a cheeky face.
function Kicking() {
  return (
    <g>
      <path d="M77 58c3-7 2-14-3-18-2-1-4 1-3 3" fill="none" stroke={EDGE} strokeWidth="6" strokeLinecap="round" />
      <path d="M77 58c3-7 2-14-3-18-2-1-4 1-3 3" fill="none" stroke={FUR} strokeWidth="3.8" strokeLinecap="round" />
      <path d="M76 64 91 61" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M76 64 91 61" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <path d="M75 68 91 69" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M75 68 91 69" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <ellipse
        cx="92.6"
        cy="60.8"
        rx="3.4"
        ry="2.3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(80 92.6 60.8)"
      />
      <ellipse
        cx="92.6"
        cy="69.2"
        rx="3.4"
        ry="2.3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(80 92.6 69.2)"
      />
      <ellipse
        cx="62"
        cy="72"
        rx="19"
        ry="9.5"
        fill={FUR}
        stroke={EDGE}
        strokeWidth="1.6"
        transform="rotate(-20 62 72)"
      />
      <ellipse cx="60" cy="77" rx="10" ry="3.4" fill={BELLY} transform="rotate(-20 60 77)" />
      <path d="M62 63l1.6 3.8M69 60l1.4 4M75 57.6l.6 4" stroke={STRIPE} strokeWidth="1.8" strokeLinecap="round" />
      <path d="M50 79l-2 8" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M50 79l-2 8" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <path d="M55 80l-1 7" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M55 80l-1 7" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <ellipse
        cx="47.6"
        cy="87.6"
        rx="3.4"
        ry="2.3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 47.6 87.6)"
      />
      <ellipse
        cx="53.6"
        cy="87.8"
        rx="3.4"
        ry="2.3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 53.6 87.8)"
      />
      <g transform="translate(43 72) scale(0.7) translate(-60 -46)">
        <Head mood="wink" />
      </g>
      <path d="M95 60l4-3M96 66h5M95 72l4 3" stroke="#CBD5E1" strokeWidth="1.2" strokeLinecap="round" />
    </g>
  );
}

// Pouring from a little golden oil can held out in front in both paws, tipped
// so drops fall from its spout.
function Pouring() {
  return (
    <g>
      <Sitting mood="purring" stage={STAGES[2]} holding />
      <path d="M51 74 45 69" fill="none" stroke={EDGE} strokeWidth="6.6" strokeLinecap="round" />
      <path d="M51 74 45 69" fill="none" stroke={FUR} strokeWidth="4.2" strokeLinecap="round" />
      <path d="M54 77 48 73" fill="none" stroke={EDGE} strokeWidth="6.6" strokeLinecap="round" />
      <path d="M54 77 48 73" fill="none" stroke={FUR} strokeWidth="4.2" strokeLinecap="round" />
      <g transform="rotate(-28 33 66)">
        <path d="M40 62c5-1 7 3 6 6" fill="none" stroke="#B07A3E" strokeWidth="1.6" strokeLinecap="round" />
        <rect x="27" y="60" width="13" height="11" rx="2.4" fill="#E3B655" stroke="#C9973D" strokeWidth="1.2" />
        <path d="M27 63l-9-4" stroke="#C9973D" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M30 63h7" stroke="#F6E2B3" strokeWidth="1.2" strokeLinecap="round" />
      </g>
      <ellipse cx="44.5" cy="68.5" rx="3.6" ry="2.8" fill={BELLY} stroke={EDGE} strokeWidth="1.2" />
      <ellipse cx="47" cy="73" rx="3.6" ry="2.8" fill={BELLY} stroke={EDGE} strokeWidth="1.2" />
      {[0, 0.2, 0.4].map((delay) => (
        <ellipse
          key={delay}
          cx="18.5"
          cy="63"
          rx="1.3"
          ry="1.8"
          fill="#C9973D"
          className="motion-safe:animate-cat-drip"
          style={{ animationDelay: `${-delay}s` }}
        />
      ))}
    </g>
  );
}

// Waving hello: sat up, one paw raised high beside its head (clear of its
// face), waving from the shoulder; toe beans showing.
function Hello({ mood }) {
  return (
    <g>
      <Sitting mood={mood} stage={STAGES[2]} raised />
      <g
        className="motion-safe:animate-cat-wave"
        style={{ transformBox: 'view-box', transformOrigin: '46px 72px', animationDuration: '0.5s' }}
      >
        <path d="M46 72Q34 64 31.5 48" fill="none" stroke={EDGE} strokeWidth="7" strokeLinecap="round" />
        <path d="M46 72Q34 64 31.5 48" fill="none" stroke={FUR} strokeWidth="4.6" strokeLinecap="round" />
        <ellipse cx="31" cy="44.6" rx="4.8" ry="5.4" fill={BELLY} stroke={EDGE} strokeWidth="1.4" />
        <path d="M28.8 42.4h.1M31 41.4h.1M33.2 42.4h.1" stroke={PINK} strokeWidth="1.6" strokeLinecap="round" />
        <ellipse cx="31" cy="46" rx="1.8" ry="1.4" fill={PINK} opacity="0.85" />
      </g>
    </g>
  );
}

// Applauding: sat up, both front paws raised in front of its chest, held
// apart, or clapped together with a little burst either side.
function Clapping({ mood, together = false }) {
  const arm = (d) => (
    <>
      <path d={d} fill="none" stroke={EDGE} strokeWidth="6.6" strokeLinecap="round" />
      <path d={d} fill="none" stroke={FUR} strokeWidth="4.2" strokeLinecap="round" />
    </>
  );
  const paw = (cx, cy, turn) => (
    <ellipse
      cx={cx}
      cy={cy}
      rx="3.2"
      ry="4.3"
      fill={BELLY}
      stroke={EDGE}
      strokeWidth="1.3"
      transform={`rotate(${turn} ${cx} ${cy})`}
    />
  );
  return (
    <g>
      <Sitting mood={mood} stage={STAGES[2]} holding />
      {/* Forearms up from its elbows, out at its sides, to its paws. */}
      {together ? (
        <>
          {arm('M44.8 80Q47 73.4 54.6 72')}
          {arm('M75.2 80Q73 73.4 65.4 72')}
          {paw(57.3, 70.8, 9)}
          {paw(62.7, 70.8, -9)}
          <path
            d="M53.2 66.2l-2.6-2.2M52 69.8h-3.2M66.8 66.2l2.6-2.2M68 69.8h3.2"
            stroke="#E3B655"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </>
      ) : (
        <>
          {arm('M44.8 80Q43.6 75 46.6 71.6')}
          {arm('M75.2 80Q76.4 75 73.4 71.6')}
          {paw(47.6, 69, -16)}
          {paw(72.4, 69, 16)}
        </>
      )}
    </g>
  );
}

// A thumbs up: sat up, one front paw raised high beside its head, curled into
// a fist with its thumb up.
function ThumbsUp({ mood }) {
  return (
    <g>
      <Sitting mood={mood} stage={STAGES[2]} raised />
      <path d="M46 72Q35 66 33 55" fill="none" stroke={EDGE} strokeWidth="7" strokeLinecap="round" />
      <path d="M46 72Q35 66 33 55" fill="none" stroke={FUR} strokeWidth="4.6" strokeLinecap="round" />
      {/* The thumb, then the fist over its root, its curled toes to the front. */}
      <path d="M35 49.6Q35.8 45.4 34.4 42.6" fill="none" stroke={EDGE} strokeWidth="5.6" strokeLinecap="round" />
      <path d="M35 49.6Q35.8 45.4 34.4 42.6" fill="none" stroke={BELLY} strokeWidth="3.4" strokeLinecap="round" />
      <rect x="27.6" y="47.2" width="10.4" height="9.4" rx="4.4" fill={BELLY} stroke={EDGE} strokeWidth="1.4" />
      <path d="M28.4 50.4h4.4M28.4 53.4h4.4" stroke={EDGE} strokeWidth="1" strokeLinecap="round" opacity="0.8" />
    </g>
  );
}

// Treats and toys. Holding something up before its chest in both front
// paws (an ice cream to lick): its forearms reach in from its elbows; the
// thing held (CatThings' cone) draws the paws, over itself.
const forearm = (d) => (
  <>
    <path d={d} fill="none" stroke={EDGE} strokeWidth="6.6" strokeLinecap="round" />
    <path d={d} fill="none" stroke={FUR} strokeWidth="4.2" strokeLinecap="round" />
  </>
);
function Holding({ mood }) {
  return (
    <g>
      <Sitting mood={mood} stage={STAGES[2]} holding />
      {forearm('M44.8 80Q46 73 54.4 68.6')}
      {forearm('M75.2 80Q74 73 65.6 68.6')}
    </g>
  );
}
// Brain freeze: both front paws clapped to the top of its head, eyes screwed
// shut, little ice crystals about it.
const crystal = (x, y, size) =>
  `M${x} ${y - size}v${2 * size}M${x - size * 0.87} ${y - size / 2}l${size * 1.74} ${size}M${x - size * 0.87} ${y + size / 2}l${size * 1.74} ${-size}`;
function Freezing() {
  return (
    <g>
      <Sitting mood="freeze" stage={STAGES[2]} holding />
      {forearm('M44.8 80Q35 64 43.6 36.6')}
      {forearm('M75.2 80Q85 64 76.4 36.6')}
      <ellipse cx="44.6" cy="34.6" rx="3.6" ry="4" fill={BELLY} stroke={EDGE} strokeWidth="1.3" transform="rotate(-30 44.6 34.6)" />
      <ellipse cx="75.4" cy="34.6" rx="3.6" ry="4" fill={BELLY} stroke={EDGE} strokeWidth="1.3" transform="rotate(30 75.4 34.6)" />
      <path
        d={`${crystal(33, 24, 2.6)}${crystal(88, 27, 2.2)}${crystal(60, 18, 2)}`}
        stroke="#9DBCEB"
        strokeWidth="1"
        strokeLinecap="round"
      />
    </g>
  );
}
// Biting hard on something and pulling (a stretchy mochi): leaning back on
// its haunches, front paws braced on the ground, eyes screwed shut.
function Tugging() {
  return (
    <g transform="rotate(10 60 88)">
      <Sitting mood="bite" stage={STAGES[2]} />
    </g>
  );
}
// Yuck: recoiling from a smell, eyes screwed shut, tongue out, a paw up
// before its nose.
function Yuck() {
  return (
    <g transform="rotate(7 60 88)">
      <Sitting mood="yuck" stage={STAGES[2]} raised />
      {forearm('M46 73Q37 66 40.6 56.8')}
      <ellipse cx="41" cy="54.4" rx="4.2" ry="3.6" fill={BELLY} stroke={EDGE} strokeWidth="1.3" transform="rotate(-25 41 54.4)" />
    </g>
  );
}
// Dizzy: sitting a little lopsided, eyes spiralling, stars circling its head.
function Dizzy() {
  return (
    <g>
      <g transform="rotate(-5 60 88)">
        <Sitting mood="dizzy" stage={STAGES[2]} />
      </g>
      <g
        className="motion-safe:animate-spin"
        style={{ transformBox: 'view-box', transformOrigin: '58px 27px', animationDuration: '1.6s' }}
      >
        {[
          [44, 27],
          [66, 21],
          [70, 32],
        ].map(([x, y]) => (
          <path
            key={`${x}-${y}`}
            d={`M${x} ${y - 2.6}l.8 1.8 1.8.8-1.8.8-.8 1.8-.8-1.8-1.8-.8 1.8-.8z`}
            fill="#E3B655"
          />
        ))}
      </g>
    </g>
  );
}
// Bunny kicks: on its back, a fish-shaped kicker toy hugged in its front
// paws across its chest, its hind legs kicking at the toy's tail, pulled in
// and then thrust out (kicked).
const KICKER = { body: '#9FB4E8', edge: '#7E95CF', stripe: '#C9D6F4' };
function BunnyKick({ kicked = false }) {
  const legs = kicked
    ? [
        ['M74 76l10-9', 85.6, 64.6, 40],
        ['M78 79l12-5', 92, 72.6, 70],
      ]
    : [
        ['M73 76l4-7', 77.8, 66.8, 20],
        ['M77 78l6-4', 84, 72.8, 50],
      ];
  return (
    <g>
      <path d="M83 85c6 1 10-1 12-4" fill="none" stroke={EDGE} strokeWidth="5.4" strokeLinecap="round" />
      <path d="M83 85c6 1 10-1 12-4" fill="none" stroke={FUR} strokeWidth="3.4" strokeLinecap="round" />
      <ellipse cx="62" cy="80" rx="22" ry="8.6" fill={FUR} stroke={EDGE} strokeWidth="1.6" />
      <ellipse cx="63" cy="77.2" rx="15" ry="5" fill={BELLY} />
      <g transform="translate(39 76) rotate(-22) scale(0.66) translate(-60 -46)">
        <Head mood="chatter" />
      </g>
      {/* The kicker across its chest, its tail towards the hind feet. */}
      <g transform={`rotate(${kicked ? -14 : -8} 64 66)`}>
        <path
          d="M46 66c0-4 6-6.4 14-6.4s16 1.6 22 4.6l7-4.4-1.6 6.2 1.6 6.2-7-4.4c-6 3-14 4.6-22 4.6s-14-2.4-14-6.4z"
          fill={KICKER.body}
          stroke={KICKER.edge}
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <path d="M58 60.4v11.2M66 61v10M74 62.2v7.6" stroke={KICKER.stripe} strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="51" cy="64.6" r="1.1" fill={EYE} />
      </g>
      {legs.map(([d, x, y, turn]) => (
        <g key={d}>
          <path d={d} fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
          <path d={d} fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
          <ellipse cx={x} cy={y} rx="3.5" ry="2.4" fill={BELLY} stroke={EDGE} strokeWidth="1.2" transform={`rotate(${turn} ${x} ${y})`} />
        </g>
      ))}
      {/* Front paws hugging it. */}
      {['M50 75q-2-5 1-9.4', 'M56 74q0-5 3-9'].map((d) => (
        <g key={d}>
          <path d={d} fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
          <path d={d} fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
        </g>
      ))}
      <ellipse cx="51.6" cy="63.6" rx="3.5" ry="2.6" fill={BELLY} stroke={EDGE} strokeWidth="1.2" transform="rotate(-20 51.6 63.6)" />
      <ellipse cx="59.4" cy="63" rx="3.5" ry="2.6" fill={BELLY} stroke={EDGE} strokeWidth="1.2" transform="rotate(-10 59.4 63)" />
    </g>
  );
}

// Throwing something at whoever is watching: sat up and leaning back, the paw
// with it drawn back high beside its head, one eye shut to take aim; then the
// follow-through, leaning in, its paw thrust out towards you (toe beans
// showing), a swish where it came from; and "oops": both paws over its mouth,
// a bead of sweat.
function WindingUp() {
  return (
    <g transform="rotate(6 60 88)">
      <Sitting mood="wink" stage={STAGES[2]} raised />
      <path d="M46 72Q34 62 32.4 41" fill="none" stroke={EDGE} strokeWidth="7" strokeLinecap="round" />
      <path d="M46 72Q34 62 32.4 41" fill="none" stroke={FUR} strokeWidth="4.6" strokeLinecap="round" />
      <ellipse
        cx="32.2"
        cy="38.4"
        rx="4.6"
        ry="5"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.4"
        transform="rotate(-12 32.2 38.4)"
      />
    </g>
  );
}
function Lobbing() {
  return (
    <g>
      <path
        d="M28 40Q27 54 38 62M33 37Q31 49 39 56"
        fill="none"
        stroke="#C9D2DE"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <g transform="rotate(-4 60 88)">
        <Sitting mood="purring" stage={STAGES[2]} raised />
        <path d="M46 73Q44 70 45.4 66" fill="none" stroke={EDGE} strokeWidth="7" strokeLinecap="round" />
        <path d="M46 73Q44 70 45.4 66" fill="none" stroke={FUR} strokeWidth="4.6" strokeLinecap="round" />
        <ellipse cx="45.4" cy="63.4" rx="5.8" ry="6.2" fill={BELLY} stroke={EDGE} strokeWidth="1.3" />
        <ellipse cx="45.4" cy="65.4" rx="2.7" ry="2.3" fill={PINK} />
        <circle cx="42.6" cy="60.2" r="1.1" fill={PINK} />
        <circle cx="45.4" cy="59.4" r="1.1" fill={PINK} />
        <circle cx="48.2" cy="60.2" r="1.1" fill={PINK} />
      </g>
    </g>
  );
}
function Oops() {
  const arm = (d) => (
    <>
      <path d={d} fill="none" stroke={EDGE} strokeWidth="6.6" strokeLinecap="round" />
      <path d={d} fill="none" stroke={FUR} strokeWidth="4.2" strokeLinecap="round" />
    </>
  );
  return (
    <g>
      <Sitting mood="content" stage={STAGES[2]} holding />
      {arm('M44.8 80Q45.6 66 54.4 58.6')}
      {arm('M75.2 80Q74.4 66 65.6 58.6')}
      <ellipse cx="56" cy="56.6" rx="4" ry="4.4" fill={BELLY} stroke={EDGE} strokeWidth="1.3" />
      <ellipse cx="64" cy="56.6" rx="4" ry="4.4" fill={BELLY} stroke={EDGE} strokeWidth="1.3" />
      <SweatDrop x={81} y={33} />
    </g>
  );
}

// Reading: sat up, head bent over what is below it, little round glasses on
// its nose, a paw raised as if to turn a page.
function Reading() {
  return (
    <g>
      <Sitting mood="content" stage={STAGES[2]} raised />
      <g transform="translate(0 4)">
        <circle cx="53" cy="46" r="4.6" fill="#FFFFFF" fillOpacity="0.35" stroke="#5B6474" strokeWidth="1.2" />
        <circle cx="67" cy="46" r="4.6" fill="#FFFFFF" fillOpacity="0.35" stroke="#5B6474" strokeWidth="1.2" />
        <path d="M57.6 46h4.8M48.4 45l-6-2M71.6 45l6-2" stroke="#5B6474" strokeWidth="1.1" strokeLinecap="round" />
      </g>
      <path d="M47 74Q42 68 44 62" fill="none" stroke={EDGE} strokeWidth="6.6" strokeLinecap="round" />
      <path d="M47 74Q42 68 44 62" fill="none" stroke={FUR} strokeWidth="4.2" strokeLinecap="round" />
      <ellipse
        cx="44.5"
        cy="60.5"
        rx="4"
        ry="3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(-20 44.5 60.5)"
      />
    </g>
  );
}

// Bird watching: sat up tall, head tipped up after it, eyes wide, jaw going
// ("ek ek"), the tip of its tail twitching.
function Chattering() {
  return (
    <g>
      <g className="motion-safe:animate-cat-wave" style={{ transformBox: 'fill-box', transformOrigin: 'left bottom' }}>
        <path
          d="M76 84c14 1 20-8 15-17-2-4-6-4-7 0"
          fill="none"
          stroke={EDGE}
          strokeWidth="7.4"
          strokeLinecap="round"
        />
        <path d="M76 84c14 1 20-8 15-17-2-4-6-4-7 0" fill="none" stroke={FUR} strokeWidth="5" strokeLinecap="round" />
      </g>
      <path
        d="M44 89c-6 0-9-6-7.5-14C38.5 62 45 55 60 55s21.5 7 23.5 20c1.5 8-1.5 14-7.5 14z"
        fill={FUR}
        stroke={EDGE}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M52 89c-3-4-3-14 8-17 11 3 11 13 8 17z" fill={BELLY} />
      <ellipse
        cx="52"
        cy="88.5"
        rx="5.6"
        ry="3.4"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 52 88.5)"
      />
      <ellipse
        cx="68"
        cy="88.5"
        rx="5.6"
        ry="3.4"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 68 88.5)"
      />
      <g transform="translate(57 44) rotate(-14) translate(-60 -46)">
        <Head mood="chatter" />
      </g>
    </g>
  );
}

// Scratching the edge: down on its forearms, rump up, front paws pulling back
// in turn, claws out.
function Scratching() {
  return (
    <g>
      <path d="M80 62c5-6 5-15 0-20-2-2-5-1-4 2" fill="none" stroke={EDGE} strokeWidth="6" strokeLinecap="round" />
      <path d="M80 62c5-6 5-15 0-20-2-2-5-1-4 2" fill="none" stroke={FUR} strokeWidth="3.8" strokeLinecap="round" />
      <path d="M74 72v15" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M74 72v15" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <path d="M80 68v19" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M80 68v19" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <ellipse
        cx="74"
        cy="87.4"
        rx="3.4"
        ry="2.3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 74 87.4)"
      />
      <ellipse
        cx="80"
        cy="87.4"
        rx="3.4"
        ry="2.3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 80 87.4)"
      />
      <ellipse
        cx="64"
        cy="73"
        rx="19"
        ry="9.5"
        fill={FUR}
        stroke={EDGE}
        strokeWidth="1.6"
        transform="rotate(-22 64 73)"
      />
      <path d="M64 63.5l2 3.6M71 60.5l2 3.4M77 58.5l1.4 3.6" stroke={STRIPE} strokeWidth="1.8" strokeLinecap="round" />
      <g className="motion-safe:animate-cat-knead" style={{ animationDuration: '0.32s' }}>
        <path d="M50 82h-16" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
        <path d="M50 82h-16" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
        <ellipse
          cx="32.5"
          cy="85.6"
          rx="3.4"
          ry="2.3"
          fill={BELLY}
          stroke={EDGE}
          strokeWidth="1.2"
          transform="rotate(0 32.5 85.6)"
        />
        <path
          d="M29.5 86.6l-1.4 1.6M31.8 87.2l-.8 1.8M34 87.4l-.2 1.8"
          stroke={EDGE}
          strokeWidth="0.8"
          strokeLinecap="round"
        />
      </g>
      <g className="motion-safe:animate-cat-knead" style={{ animationDuration: '0.32s', animationDelay: '-0.16s' }}>
        <path d="M52 84.5h-11" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
        <path d="M52 84.5h-11" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
        <ellipse
          cx="39.5"
          cy="87.4"
          rx="3.4"
          ry="2.3"
          fill={BELLY}
          stroke={EDGE}
          strokeWidth="1.2"
          transform="rotate(0 39.5 87.4)"
        />
      </g>
      <g transform="translate(46 74) scale(0.68) translate(-60 -46)">
        <Head mood="purring" />
      </g>
    </g>
  );
}

// Patting dough (in front of it, to its left): leaning over it, front paws
// pressing down on it in turn.
function Patting() {
  return (
    <g>
      <path d="M84 70c6-3 9-11 5-17-1-2-4-1-3 1" fill="none" stroke={EDGE} strokeWidth="6" strokeLinecap="round" />
      <path d="M84 70c6-3 9-11 5-17-1-2-4-1-3 1" fill="none" stroke={FUR} strokeWidth="3.8" strokeLinecap="round" />
      <path d="M76 79v8" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M76 79v8" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <path d="M81 77v10" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M81 77v10" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <ellipse
        cx="76"
        cy="87.4"
        rx="3.4"
        ry="2.3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 76 87.4)"
      />
      <ellipse
        cx="81"
        cy="87.4"
        rx="3.4"
        ry="2.3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 81 87.4)"
      />
      <ellipse
        cx="66"
        cy="74"
        rx="19"
        ry="10"
        fill={FUR}
        stroke={EDGE}
        strokeWidth="1.6"
        transform="rotate(-8 66 74)"
      />
      <ellipse cx="65" cy="79" rx="10" ry="3.6" fill={BELLY} />
      <path d="M66 64l1 4M73 64l.4 4M79 66l-.8 3.6" stroke={STRIPE} strokeWidth="1.8" strokeLinecap="round" />
      <g className="motion-safe:animate-cat-knead" style={{ animationDuration: '0.6s' }}>
        <path d="M52 77l-10 6" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
        <path d="M52 77l-10 6" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
        <ellipse
          cx="40.6"
          cy="84"
          rx="3.4"
          ry="2.3"
          fill={BELLY}
          stroke={EDGE}
          strokeWidth="1.2"
          transform="rotate(-20 40.6 84)"
        />
      </g>
      <g className="motion-safe:animate-cat-knead" style={{ animationDuration: '0.6s', animationDelay: '-0.3s' }}>
        <path d="M55 79l-9 6" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
        <path d="M55 79l-9 6" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
        <ellipse
          cx="44.6"
          cy="86"
          rx="3.4"
          ry="2.3"
          fill={BELLY}
          stroke={EDGE}
          strokeWidth="1.2"
          transform="rotate(-20 44.6 86)"
        />
      </g>
      <g transform="translate(47 62) scale(0.72) translate(-60 -46)">
        <Head mood="purring" />
      </g>
    </g>
  );
}

// Belly-up and squirming for a rub: paws curled up and pedalling, head tipped
// back, blissful, tail swishing.
function Squirming() {
  return (
    <g>
      <g className="motion-safe:animate-cat-wave" style={{ transformBox: 'fill-box', transformOrigin: 'left center' }}>
        <path d="M81 83c6 1 10-1 12-5" fill="none" stroke={EDGE} strokeWidth="5.4" strokeLinecap="round" />
        <path d="M81 83c6 1 10-1 12-5" fill="none" stroke={FUR} strokeWidth="3.4" strokeLinecap="round" />
      </g>
      <g className="motion-safe:animate-cat-step" style={{ animationDuration: '0.5s' }}>
        <path d="M50 75q-1-6 3-9" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
        <path d="M50 75q-1-6 3-9" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
        <path d="M73 76l5-8" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
        <path d="M73 76l5-8" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
        <ellipse
          cx="54"
          cy="65.5"
          rx="3.4"
          ry="2.3"
          fill={BELLY}
          stroke={EDGE}
          strokeWidth="1.2"
          transform="rotate(-20 54 65.5)"
        />
        <ellipse
          cx="79"
          cy="66.5"
          rx="3.4"
          ry="2.3"
          fill={BELLY}
          stroke={EDGE}
          strokeWidth="1.2"
          transform="rotate(30 79 66.5)"
        />
      </g>
      <g className="motion-safe:animate-cat-step" style={{ animationDuration: '0.5s', animationDelay: '-0.25s' }}>
        <path d="M56 74q1-6 5-8" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
        <path d="M56 74q1-6 5-8" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
        <path d="M78 78l8-5" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
        <path d="M78 78l8-5" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
        <ellipse
          cx="61.5"
          cy="65"
          rx="3.4"
          ry="2.3"
          fill={BELLY}
          stroke={EDGE}
          strokeWidth="1.2"
          transform="rotate(-10 61.5 65)"
        />
        <ellipse
          cx="87.5"
          cy="72"
          rx="3.4"
          ry="2.3"
          fill={BELLY}
          stroke={EDGE}
          strokeWidth="1.2"
          transform="rotate(55 87.5 72)"
        />
      </g>
      <ellipse cx="61" cy="80" rx="21" ry="8.4" fill={FUR} stroke={EDGE} strokeWidth="1.6" />
      <ellipse cx="62" cy="77" rx="14" ry="5" fill={BELLY} />
      <g transform="translate(40 77) rotate(-30) scale(0.64) translate(-60 -46)">
        <Head mood="purring" />
      </g>
    </g>
  );
}

// Leaning into a brush: sat up, swaying over to one side, head tipped against
// it, eyes shut, blissful.
function Leaning() {
  return (
    <g transform="rotate(10 60 88)">
      <Sitting mood="purring" stage={STAGES[2]} />
    </g>
  );
}

// Lounging like a film star: lying on its side along the edge, head propped up
// on a paw, the other paw out in front, tail curled over, a wink.
function Lounging() {
  return (
    <g>
      <path d="M88 84c6-2 8-8 4-12-2-2-5-1-4 1" fill="none" stroke={EDGE} strokeWidth="5.4" strokeLinecap="round" />
      <path d="M88 84c6-2 8-8 4-12-2-2-5-1-4 1" fill="none" stroke={FUR} strokeWidth="3.4" strokeLinecap="round" />
      <path
        d="M36 88c-3 0-5-3-4-6 3-8 14-11 30-11s29 4 30 11c.6 3-1 6-4 6z"
        fill={FUR}
        stroke={EDGE}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M56 76l1 3M64 75.4l.4 3M72 76l-.6 3" stroke={STRIPE} strokeWidth="1.7" strokeLinecap="round" />
      <ellipse cx="62" cy="84" rx="16" ry="3.4" fill={BELLY} />
      <path d="M44 84 39 72" fill="none" stroke={EDGE} strokeWidth="6.4" strokeLinecap="round" />
      <path d="M44 84 39 72" fill="none" stroke={FUR} strokeWidth="4.1" strokeLinecap="round" />
      <g transform="translate(41 63) rotate(-16) scale(0.72) translate(-60 -46)">
        <Head mood="wink" />
      </g>
      <ellipse
        cx="39"
        cy="71.5"
        rx="3.4"
        ry="2.3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(-10 39 71.5)"
      />
      <path d="M48 86h-10" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M48 86h-10" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <ellipse
        cx="36.5"
        cy="86.4"
        rx="3.4"
        ry="2.3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 36.5 86.4)"
      />
    </g>
  );
}

// Flying in like a superhero: stretched out level, front paws together out
// ahead, hind legs out behind, a little red cape streaming back.
function Flying() {
  return (
    <g>
      <path
        d="M54 62c10-4 22-6 34-2 6 2 10 0 12-4-1 8-5 12-12 12-8 0-14 4-22 6z"
        fill="#E98A8A"
        stroke="#C96363"
        strokeWidth="1.1"
        strokeLinejoin="round"
        className="motion-safe:animate-cat-wave"
        style={{ transformBox: 'fill-box', transformOrigin: 'left center', animationDuration: '0.5s' }}
      />
      <path d="M83 72c7 0 12-3 15-8" fill="none" stroke={EDGE} strokeWidth="6" strokeLinecap="round" />
      <path d="M83 72c7 0 12-3 15-8" fill="none" stroke={FUR} strokeWidth="3.8" strokeLinecap="round" />
      <path d="M77 75l16 4" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M77 75l16 4" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <path d="M75 77l15 7" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M75 77l15 7" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <ellipse
        cx="94.5"
        cy="79.4"
        rx="3.4"
        ry="2.3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(15 94.5 79.4)"
      />
      <ellipse
        cx="91.5"
        cy="84.6"
        rx="3.4"
        ry="2.3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(25 91.5 84.6)"
      />
      <ellipse cx="62" cy="72" rx="22" ry="8.5" fill={FUR} stroke={EDGE} strokeWidth="1.6" />
      <ellipse cx="61" cy="77" rx="13" ry="3" fill={BELLY} />
      <path d="M48 72 31 69" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M48 72 31 69" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <path d="M50 75 32 74" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M50 75 32 74" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <ellipse
        cx="29.5"
        cy="68.6"
        rx="3.4"
        ry="2.3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(-10 29.5 68.6)"
      />
      <ellipse
        cx="30.5"
        cy="74"
        rx="3.4"
        ry="2.3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(-5 30.5 74)"
      />
      <g transform="translate(43 63) scale(0.72) translate(-60 -46)">
        <Head mood="content" />
      </g>
    </g>
  );
}

// Ways of following its owner's pointer through the air (Follow me).
// A paw at the end of a leg, for the side-on flying cats.
const toe = (cx, cy, turn = 0) => pad(cx, cy, turn, 3.4, 2.3);
const leg = (d) => (
  <>
    <path d={d} fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
    <path d={d} fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
  </>
);
// Gliding like a flying squirrel: stretched out flat, legs spread wide with
// the fur between them pulled out like a kite, tail streaming, a little
// scarf fluttering behind.
function AirGlide() {
  return (
    <g>
      <path d="M82 70c8-1 14-3 19-8" fill="none" stroke={EDGE} strokeWidth="6" strokeLinecap="round" />
      <path d="M82 70c8-1 14-3 19-8" fill="none" stroke={FUR} strokeWidth="3.8" strokeLinecap="round" />
      <path
        d="M30 60Q46 55 62 58.6Q78 55 94 60Q86 72 93 85Q77 80 62 84.6Q46 80 30 86Q38 72 30 60z"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      {leg('M50 70 31 60.6')}
      {leg('M52 74 31 85.4')}
      {leg('M74 70 93 60.6')}
      {leg('M72 74 92 84.6')}
      {toe(29.6, 60.2, -15)}
      {toe(29.8, 86, 15)}
      {toe(94.4, 60.2, 15)}
      {toe(93.4, 85.2, -15)}
      <ellipse cx="62" cy="72" rx="21" ry="8" fill={FUR} stroke={EDGE} strokeWidth="1.6" />
      <path d="M61 64.6l.8 3M67.6 65l.4 3M74 66.4l-.4 3" stroke={STRIPE} strokeWidth="1.7" strokeLinecap="round" />
      <path
        d="M49 66c6-3 12-1.6 18-4.6 4-2 8-1.4 11 .8-4 1-7 3.2-11 3.4-6 .6-11 3.6-17 3.4z"
        fill="#D98E9C"
        stroke="#B8707E"
        strokeWidth="0.8"
        strokeLinejoin="round"
        className="motion-safe:animate-cat-wave"
        style={{ transformBox: 'fill-box', transformOrigin: 'left center', animationDuration: '0.6s' }}
      />
      <g transform="translate(43 63) scale(0.72) translate(-60 -46)">
        <Head mood="purring" />
      </g>
    </g>
  );
}
// Doggy-paddling through the air: side on, head up, legs churning, the
// front and hind pairs taken in turn (stroke).
function Paddling({ stroke = false }) {
  const [front, back] = stroke
    ? [
        ['M48 73 37 84', 'M51 74 35 70'],
        ['M73 74 85 70', 'M71 75 79 87'],
      ]
    : [
        ['M48 73 35 70', 'M51 74 39 86'],
        ['M73 74 87 81', 'M71 75 82 71'],
      ];
  const end = (d) => {
    const [, x, y] = d.match(/ ([\d.]+) ([\d.]+)$/).map(Number);
    return toe(x - 0.6, y + 0.4);
  };
  return (
    <g>
      <path d="M83 70c6-2 10-7 9-13" fill="none" stroke={EDGE} strokeWidth="6" strokeLinecap="round" />
      <path d="M83 70c6-2 10-7 9-13" fill="none" stroke={FUR} strokeWidth="3.8" strokeLinecap="round" />
      {[...front, ...back].map((d) => (
        <g key={d}>
          {leg(d)}
          {end(d)}
        </g>
      ))}
      <ellipse cx="62" cy="73" rx="21" ry="8.4" fill={FUR} stroke={EDGE} strokeWidth="1.6" />
      <ellipse cx="61" cy="78" rx="12" ry="2.8" fill={BELLY} />
      <path d="M61 65.4l.8 3M67.6 65.8l.4 3M74 67.2l-.4 3" stroke={STRIPE} strokeWidth="1.7" strokeLinecap="round" />
      <g transform="translate(42 60) rotate(-8) scale(0.72) translate(-60 -46)">
        <Head mood="content" />
      </g>
    </g>
  );
}
// On a toaster jetpack: up on its hind legs, arms out, a toaster on its back
// with two slices of toast up, flames flickering from under it.
function Jetpack() {
  const flame = (x) => (
    <g className="motion-safe:animate-cat-tremble" style={{ transformBox: 'fill-box', transformOrigin: 'center top' }}>
      <path d={`M${x - 3.6} 80q3.6 11 3.6 14q0-3 3.6-14z`} fill="#F2B880" />
      <path d={`M${x - 1.8} 80q1.8 6.4 1.8 8.4q0-2 1.8-8.4z`} fill="#F7DD8E" />
    </g>
  );
  const behind = (
    <>
      <rect x="37.6" y="50" width="9" height="10" rx="2.4" fill="#E8B96A" stroke="#C99A4E" strokeWidth="1" />
      <rect x="73.4" y="50" width="9" height="10" rx="2.4" fill="#E8B96A" stroke="#C99A4E" strokeWidth="1" />
      <rect x="28" y="55" width="64" height="25" rx="6" fill="#D7DCE3" stroke="#9AA6B4" strokeWidth="1.2" />
      <path d="M32 76h4M84 76h4" stroke="#9AA6B4" strokeWidth="1.6" strokeLinecap="round" />
      {flame(33.6)}
      {flame(86.4)}
      {limb('M47 68 36.6 74.6')}
      {limb('M73 68 83.4 74.6')}
      {pad(35.4, 75.4, -20, 4.2, 3.8)}
      {pad(84.6, 75.4, 20, 4.2, 3.8)}
    </>
  );
  return <Dancer behind={behind} />;
}
// On a broomstick: sat up with the broom across its lap, both paws on the
// handle, bristles out to one side, a little witch's hat on.
function Broomstick() {
  return (
    <g>
      <Sitting mood="purring" stage={STAGES[2]} holding />
      <path d="M44 31h32" stroke="#7C6FA8" strokeWidth="3.6" strokeLinecap="round" />
      <path
        d="M51 31Q55 19 67 9.6Q63 21 69 31z"
        fill="#9B8EC4"
        stroke="#7C6FA8"
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <path d="M52.4 27.4h14.6" stroke="#E3B655" strokeWidth="2.2" />
      <path d="M20 85.4 92 81" stroke="#A0703C" strokeWidth="3.4" strokeLinecap="round" />
      <path
        d="M90 80.6c6-4 13-6 19-5.6-2 3-2 9 0 12-6 .6-13-1.4-19-5.4z"
        fill="#E3C27A"
        stroke="#B89650"
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <path d="M95 79.6l12-2.6M96 82.6h12M95 85l12 2.2" stroke="#C9A65E" strokeWidth="0.8" strokeLinecap="round" />
      <path d="M90.4 78v6.2" stroke="#9B8EC4" strokeWidth="2.4" strokeLinecap="round" />
      {pad(50, 83.2, 0, 4.2, 3.6)}
      {pad(70, 82, 0, 4.2, 3.6)}
    </g>
  );
}

// On a pogo stick: stood on its footpegs (at y = 88), paws on the handles, the
// spring and tip below.
function Pogo() {
  return (
    <g>
      <path d="M60 50v52" stroke="#8E98A8" strokeWidth="3" strokeLinecap="round" />
      <path d="M53 88h14" stroke="#5B6474" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M57 94l6 2-6 2 6 2-6 2" fill="none" stroke="#A3ADBB" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M58 104h4" stroke="#5B6474" strokeWidth="3" strokeLinecap="round" />
      <path
        d="M48 86c-4 0-6-5-5-11 1.4-10 6-17 17-17s15.6 7 17 17c1 6-1 11-5 11z"
        fill={FUR}
        stroke={EDGE}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M54 85c-3-5-3-14 6-17 9 3 9 12 6 17z" fill={BELLY} />
      <path d="M50 68 43 65" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M50 68 43 65" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <path d="M70 68 77 65" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M70 68 77 65" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <path d="M38 64.5h44" stroke="#5B6474" strokeWidth="2.6" strokeLinecap="round" />
      <g transform="translate(60 45) scale(0.82) translate(-60 -46)">
        <Head mood="purring" />
      </g>
      <ellipse
        cx="41.5"
        cy="64.4"
        rx="3.8"
        ry="2.8"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 41.5 64.4)"
      />
      <ellipse
        cx="78.5"
        cy="64.4"
        rx="3.8"
        ry="2.8"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 78.5 64.4)"
      />
      <ellipse
        cx="53.5"
        cy="86.8"
        rx="4.4"
        ry="2.6"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 53.5 86.8)"
      />
      <ellipse
        cx="66.5"
        cy="86.8"
        rx="4.4"
        ry="2.6"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 66.5 86.8)"
      />
    </g>
  );
}

// Floating in a bubble: sat round and content, paws up against its wall, tail
// curled round, eyes shut.
function Floating() {
  return (
    <g>
      <path d="M72 84c10 2 14-5 10-11-2-3-5-2-5 1" fill="none" stroke={EDGE} strokeWidth="6" strokeLinecap="round" />
      <path d="M72 84c10 2 14-5 10-11-2-3-5-2-5 1" fill="none" stroke={FUR} strokeWidth="3.8" strokeLinecap="round" />
      <ellipse cx="60" cy="76" rx="15" ry="13" fill={FUR} stroke={EDGE} strokeWidth="1.6" />
      <ellipse cx="60" cy="80" rx="8" ry="7" fill={BELLY} />
      <path d="M49 72 42 64" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M49 72 42 64" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <path d="M71 72 78 64" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M71 72 78 64" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <g transform="translate(60 58) scale(0.74) translate(-60 -46)">
        <Head mood="purring" />
      </g>
      <ellipse
        cx="41"
        cy="62.6"
        rx="3.4"
        ry="2.3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(-40 41 62.6)"
      />
      <ellipse
        cx="79"
        cy="62.6"
        rx="3.4"
        ry="2.3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(40 79 62.6)"
      />
      <ellipse
        cx="54"
        cy="88"
        rx="4"
        ry="2.4"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 54 88)"
      />
      <ellipse
        cx="66"
        cy="88"
        rx="4"
        ry="2.4"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 66 88)"
      />
    </g>
  );
}

// Drifting down under a little umbrella held up in one paw, the other paw out
// for balance, legs dangling.
function Brolly() {
  return (
    <g>
      <path d="M80 22v20q0 4-3 4" fill="none" stroke="#5B6474" strokeWidth="1.6" strokeLinecap="round" />
      <path
        d="M56 26c0-12 11-20 24-20s24 8 24 20c-4-3-8-3-12 0-4-3-8-3-12 0-4-3-8-3-12 0-4-3-8-3-12 0z"
        fill="#B6C6EE"
        stroke="#7E95CF"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <path d="M68 26c0-10 5-17 12-19M92 26c0-10-5-17-12-19" fill="none" stroke="#9FB4E8" strokeWidth="0.9" />
      <path d="M66 84c6 4 6 10 2 13" fill="none" stroke={EDGE} strokeWidth="5.4" strokeLinecap="round" />
      <path d="M66 84c6 4 6 10 2 13" fill="none" stroke={FUR} strokeWidth="3.4" strokeLinecap="round" />
      <path d="M55 83l-2 8" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M55 83l-2 8" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <path d="M65 83l2 8" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M65 83l2 8" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <ellipse
        cx="52.6"
        cy="92"
        rx="3.4"
        ry="2.3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 52.6 92)"
      />
      <ellipse
        cx="67.4"
        cy="92"
        rx="3.4"
        ry="2.3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 67.4 92)"
      />
      <ellipse cx="60" cy="72" rx="11" ry="14" fill={FUR} stroke={EDGE} strokeWidth="1.6" />
      <ellipse cx="60" cy="75" rx="6" ry="9" fill={BELLY} />
      <path d="M68 64 78 46" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M68 64 78 46" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <path d="M52 64 42 66" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M52 64 42 66" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <g transform="translate(60 52) scale(0.72) translate(-60 -46)">
        <Head mood="content" />
      </g>
      <ellipse
        cx="78.5"
        cy="44"
        rx="3.6"
        ry="2.8"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 78.5 44)"
      />
      <ellipse
        cx="40.5"
        cy="66.4"
        rx="3.4"
        ry="2.3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(-20 40.5 66.4)"
      />
    </g>
  );
}

// Tripping: a front paw slipping off the edge, the other flung up, a hind leg
// kicked up behind, tail flying, eyes wide.
function Stumbling() {
  return (
    <g>
      <path d="M83 66c4-4 6-12 4-20-1-3 2-4 3-2" fill="none" stroke={EDGE} strokeWidth="6" strokeLinecap="round" />
      <path d="M83 66c4-4 6-12 4-20-1-3 2-4 3-2" fill="none" stroke={FUR} strokeWidth="3.8" strokeLinecap="round" />
      <path d="M50 75 38 86" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M50 75 38 86" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <path d="M52 70 40 57" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M52 70 40 57" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <path d="M77 77l1 10" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M77 77l1 10" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <path d="M80 70l11-7" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M80 70l11-7" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <ellipse
        cx="37"
        cy="87.5"
        rx="3.4"
        ry="2.3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(-30 37 87.5)"
      />
      <ellipse
        cx="39"
        cy="55"
        rx="3.4"
        ry="2.3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(-40 39 55)"
      />
      <ellipse
        cx="78.5"
        cy="88"
        rx="3.4"
        ry="2.3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 78.5 88)"
      />
      <ellipse
        cx="92.5"
        cy="62"
        rx="3.4"
        ry="2.3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(30 92.5 62)"
      />
      <ellipse
        cx="64"
        cy="71"
        rx="20"
        ry="10"
        fill={FUR}
        stroke={EDGE}
        strokeWidth="1.6"
        transform="rotate(16 64 71)"
      />
      <path d="M64 61.5l1.6 3.8M71 64l1 4M77 67.5l-.4 3.8" stroke={STRIPE} strokeWidth="1.8" strokeLinecap="round" />
      <g transform="translate(42 66) rotate(14) scale(0.72) translate(-60 -46)">
        <Head mood="hungry" />
      </g>
    </g>
  );
}

// Tumbling through the air, curled in a ball, legs splayed, eyes screwed shut
// (spun round as it falls).
function Tumbling() {
  return (
    <g>
      <path d="M73 78c6 4 12 3 15-1" fill="none" stroke={EDGE} strokeWidth="6" strokeLinecap="round" />
      <path d="M73 78c6 4 12 3 15-1" fill="none" stroke={FUR} strokeWidth="3.8" strokeLinecap="round" />
      <path d="M52 61 43 53" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M52 61 43 53" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <path d="M68 61l9-8" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M68 61l9-8" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <path d="M51 80l-8 7" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M51 80l-8 7" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <path d="M69 80l8 7" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M69 80l8 7" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <ellipse
        cx="42"
        cy="52"
        rx="3.4"
        ry="2.3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(-45 42 52)"
      />
      <ellipse
        cx="78"
        cy="52"
        rx="3.4"
        ry="2.3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(45 78 52)"
      />
      <ellipse
        cx="42"
        cy="88"
        rx="3.4"
        ry="2.3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(45 42 88)"
      />
      <ellipse
        cx="78"
        cy="88"
        rx="3.4"
        ry="2.3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(-45 78 88)"
      />
      <circle cx="60" cy="70" r="15" fill={FUR} stroke={EDGE} strokeWidth="1.6" />
      <ellipse cx="60" cy="74" rx="8.5" ry="7.5" fill={BELLY} />
      <g transform="translate(60 59) scale(0.62) translate(-60 -46)">
        <Head mood="sneeze" />
      </g>
    </g>
  );
}

// Landed in a heap: flat on its tummy, legs sprawled, chin down, eyes screwed
// shut, stars going round its head.
function Splat() {
  return (
    <g>
      <path d="M82 84c6 0 11 1 15 4" fill="none" stroke={EDGE} strokeWidth="5.4" strokeLinecap="round" />
      <path d="M82 84c6 0 11 1 15 4" fill="none" stroke={FUR} strokeWidth="3.4" strokeLinecap="round" />
      <path d="M44 82 30 86" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M44 82 30 86" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <path d="M76 82l13 4" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M76 82l13 4" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <path d="M48 86l-11 3" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M48 86l-11 3" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <path d="M72 86l11 3" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
      <path d="M72 86l11 3" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
      <ellipse
        cx="28.5"
        cy="86.4"
        rx="3.4"
        ry="2.3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 28.5 86.4)"
      />
      <ellipse
        cx="90.5"
        cy="86.4"
        rx="3.4"
        ry="2.3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 90.5 86.4)"
      />
      <ellipse
        cx="35.5"
        cy="89.4"
        rx="3.4"
        ry="2.3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 35.5 89.4)"
      />
      <ellipse
        cx="84.5"
        cy="89.4"
        rx="3.4"
        ry="2.3"
        fill={BELLY}
        stroke={EDGE}
        strokeWidth="1.2"
        transform="rotate(0 84.5 89.4)"
      />
      <ellipse cx="60" cy="83" rx="24" ry="7" fill={FUR} stroke={EDGE} strokeWidth="1.6" />
      <path d="M66 77l1 3M73 77.6l.4 3M80 79l-.6 2.6" stroke={STRIPE} strokeWidth="1.7" strokeLinecap="round" />
      <g transform="translate(50 73) scale(0.66) translate(-60 -46)">
        <Head mood="sneeze" />
      </g>
      <g transform="translate(50 54)">
        <g className="motion-safe:animate-cat-dizzy" style={{ transformBox: 'view-box', transformOrigin: '0 0' }}>
          <path d="M-11 -4.8l1 2.4 2.4 1-2.4 1-1 2.4-1-2.4-2.4-1 2.4-1z" fill="#E3B655" />
          <path d="M10 -7.8l1 2.4 2.4 1-2.4 1-1 2.4-1-2.4-2.4-1 2.4-1z" fill="#E3B655" />
          <path d="M0 1.2000000000000002l1 2.4 2.4 1-2.4 1-1 2.4-1-2.4-2.4-1 2.4-1z" fill="#E3B655" />
        </g>
      </g>
    </g>
  );
}

// Begging: sat up tall on its haunches, front paws together under its chin,
// big hungry eyes, bobbing a little.
function Begging({ mood = 'hungry' }) {
  return (
    <g className="motion-safe:animate-cat-step" style={{ animationDuration: '1.4s' }}>
      <path d="M74 86c12 0 17-6 14-13" fill="none" stroke={EDGE} strokeWidth="6" strokeLinecap="round" />
      <path d="M74 86c12 0 17-6 14-13" fill="none" stroke={FUR} strokeWidth="3.8" strokeLinecap="round" />
      <path
        d="M47 89c-5 0-7-5-6-12 1.5-12 7-21 19-21s17.5 9 19 21c1 7-1 12-6 12z"
        fill={FUR}
        stroke={EDGE}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M53 88c-3-5-3-17 7-21 10 4 10 16 7 21z" fill={BELLY} />
      <ellipse cx="52" cy="88.5" rx="5.2" ry="3" fill={BELLY} stroke={EDGE} strokeWidth="1.4" />
      <ellipse cx="68" cy="88.5" rx="5.2" ry="3" fill={BELLY} stroke={EDGE} strokeWidth="1.4" />
      <g transform="translate(60 44) scale(0.92) translate(-60 -46)">
        <Head mood={mood} />
      </g>
      <ellipse cx="55.5" cy="64" rx="4" ry="3.2" fill={BELLY} stroke={EDGE} strokeWidth="1.3" />
      <ellipse cx="64.5" cy="64" rx="4" ry="3.2" fill={BELLY} stroke={EDGE} strokeWidth="1.3" />
    </g>
  );
}

// Grooming: sitting, eyes shut, a paw up at its cheek, washing in strokes.
function Grooming() {
  return (
    <g>
      <Sitting mood="purring" stage={STAGES[2]} raised />
      <g className="motion-safe:animate-cat-step" style={{ animationDuration: '0.7s' }}>
        <path d="M47 74Q42 64 48 57" fill="none" stroke={EDGE} strokeWidth="6.6" strokeLinecap="round" />
        <path d="M47 74Q42 64 48 57" fill="none" stroke={FUR} strokeWidth="4.2" strokeLinecap="round" />
        <ellipse
          cx="49"
          cy="55.5"
          rx="4.4"
          ry="3.4"
          fill={BELLY}
          stroke={EDGE}
          strokeWidth="1.3"
          transform="rotate(-25 49 55.5)"
        />
      </g>
    </g>
  );
}

// Belly-up: lying back with its belly to the sky, head tipped back, front
// paws curled at its chest and back legs loose in the air.
function BellyUp({ asleep = false }) {
  return (
    <g>
      <path d="M83 85c6 1 10-1 12-4" fill="none" stroke={EDGE} strokeWidth="5.4" strokeLinecap="round" />
      <path d="M83 85c6 1 10-1 12-4" fill="none" stroke={FUR} strokeWidth="3.4" strokeLinecap="round" />
      <g className="motion-safe:animate-cat-step" style={{ animationDuration: asleep ? '3.4s' : '1.6s' }}>
        <path d="M73 76l5-8" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
        <path d="M73 76l5-8" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
        <path d="M78 78l8-5" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
        <path d="M78 78l8-5" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
        <ellipse
          cx="79"
          cy="66.5"
          rx="3.5"
          ry="2.4"
          fill={BELLY}
          stroke={EDGE}
          strokeWidth="1.2"
          transform="rotate(30 79 66.5)"
        />
        <ellipse
          cx="87.5"
          cy="72"
          rx="3.5"
          ry="2.4"
          fill={BELLY}
          stroke={EDGE}
          strokeWidth="1.2"
          transform="rotate(55 87.5 72)"
        />
      </g>
      <ellipse cx="62" cy="80" rx="22" ry="8.6" fill={FUR} stroke={EDGE} strokeWidth="1.6" />
      <ellipse cx="63" cy="77.2" rx="15" ry="5" fill={BELLY} />
      <g transform="translate(39 76) rotate(-22) scale(0.66) translate(-60 -46)">
        <Head mood={asleep ? 'asleep' : 'purring'} />
      </g>
      <g>
        <path d="M50 75q-1-6 3-9" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
        <path d="M50 75q-1-6 3-9" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
        <path d="M56 74q1-6 5-8" fill="none" stroke={EDGE} strokeWidth="6.2" strokeLinecap="round" />
        <path d="M56 74q1-6 5-8" fill="none" stroke={FUR} strokeWidth="3.9" strokeLinecap="round" />
        <ellipse
          cx="54"
          cy="65.5"
          rx="3.5"
          ry="2.4"
          fill={BELLY}
          stroke={EDGE}
          strokeWidth="1.2"
          transform="rotate(-20 54 65.5)"
        />
        <ellipse
          cx="61.5"
          cy="65"
          rx="3.5"
          ry="2.4"
          fill={BELLY}
          stroke={EDGE}
          strokeWidth="1.2"
          transform="rotate(-10 61.5 65)"
        />
      </g>
    </g>
  );
}

// Where the parts of the cat are in its everyday poses, to move between them:
// its head (centre, size, tilt), its body and belly (as ellipses: centre and
// radii), its front paws (centre and radii, or none), and its tail.
const SHAPES = {
  sit: {
    head: [60, 46, 1, 0],
    body: [60, 72.5, 23, 17],
    belly: [60, 81, 8, 8],
    paws: [
      [52, 88.5, 5.6, 3.4],
      [68, 88.5, 5.6, 3.4],
    ],
    tail: 'sit',
  },
  rest: {
    head: [60, 69, 0.7, 0],
    body: [60, 77.5, 28, 11],
    belly: [60, 84, 6, 3],
    paws: [
      [54.5, 87, 3.8, 2.1],
      [65.5, 87, 3.8, 2.1],
    ],
    tail: 'rest',
  },
  sleep: {
    head: [45, 75, 0.66, -10],
    body: [60, 78.5, 30, 10],
    belly: [58, 84, 6, 2],
    paws: [
      [52, 87, 1, 0.6],
      [60, 87, 1, 0.6],
    ],
    tail: 'sleep',
  },
  peek: {
    head: [60, 79, 0.85, 0],
    body: [60, 104, 19, 12],
    belly: [60, 106, 6, 6],
    paws: [
      [48.5, 86.6, 4.8, 2.8],
      [71.5, 86.6, 4.8, 2.8],
    ],
    tail: null,
    // Cut off at the edge it peeks over.
    edge: 88,
  },
};
SHAPES.emerge = { ...SHAPES.peek, head: [60, 88, 0.85, 0], paws: SHAPES.sleep.paws };
SHAPES.lurk = SHAPES.emerge;
const TAILS = {
  sit: ['M76 84c14 1 20-8 15-17-2-4-6-4-7 0', 7.4, 5],
  rest: ['M86 84c-2 3.5-9 4.5-14 3.6', 5, 3],
  sleep: ['M88 83c-3 5-24 6-36 4', 5.4, 3.2],
};
export const MORPH_MS = 520;

// In-between drawings for its commonest moves, so that it goes from one pose
// to the next through them instead of fading: lying down from sitting up,
// through "lowering" (head and chest going down first, paws coming forward,
// tail coming round), or from a walk, through "settling" (legs folding, body
// sinking, head turning to the front, tail down); and the same back again,
// sitting up or getting up to walk off. Each pose here is the same handful of
// parts, in step with its own drawing (its body as five curves, from its lower
// left round to its lower right and back along the bottom; its tail as two;
// its head; its front paws; its legs and hind paws; and the touches that come
// and go, as how much of each shows), so every drawing in between can be
// worked out part by part, and the first and last are the poses' own.
const clamp01 = (value) => Math.max(0, Math.min(1, value));
const smooth = (k) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
function ellipseOutline(cx, cy, rx, ry) {
  const at = (deg) => [cx + rx * Math.cos((deg * Math.PI) / 180), cy + ry * Math.sin((deg * Math.PI) / 180)];
  const along = (deg) => [-rx * Math.sin((deg * Math.PI) / 180), ry * Math.cos((deg * Math.PI) / 180)];
  const arc = (from, to) => {
    const reach = (4 / 3) * Math.tan(((to - from) * Math.PI) / 720);
    const [start, end, out, back] = [at(from), at(to), along(from), along(to)];
    return [
      start[0] + reach * out[0],
      start[1] + reach * out[1],
      end[0] - reach * back[0],
      end[1] - reach * back[1],
      ...end,
    ];
  };
  return [...at(135), ...arc(135, 180), ...arc(180, 270), ...arc(270, 360), ...arc(0, 45), ...arc(45, 135)];
}
const OUTLINES = {
  sit: {
    body: [
      44, 89, 38, 89, 35, 83, 36.5, 75, 38.5, 62, 45, 55, 60, 55, 75, 55, 81.5, 62, 83.5, 75, 85, 83, 82, 89, 76, 89,
      65.33, 89, 54.67, 89, 44, 89,
    ],
    tail: [76, 84, 90, 85, 96, 76, 91, 67, 89, 63, 85, 63, 84, 67],
    widths: [7.4, 5],
    front: false,
    head: [60, 46, 1, 0],
    paws: [52, 88.5, 5.6, 3.4, 68, 88.5, 5.6, 3.4, 1.4],
    legs: [0, 68, 76],
    shows: { chest: 1 },
  },
  lowering: {
    body: [
      41, 88.6, 36, 88.6, 33.5, 84, 34.2, 77.5, 35.6, 66, 44, 60, 60, 60, 76, 60, 84.4, 66, 85.8, 77.5, 86.5, 84, 84,
      88.6, 79, 88.6, 66.3, 88.6, 53.7, 88.6, 41, 88.6,
    ],
    tail: [81, 84.5, 91.5, 87, 96, 82, 94, 76, 92.5, 72.5, 89, 72.5, 88, 75.5],
    widths: [6.2, 4],
    front: false,
    head: [60, 59.5, 0.84, 0],
    paws: [52.5, 88.8, 5, 2.9, 67.5, 88.8, 5, 2.9, 1.3],
    legs: [0, 68, 76],
    shows: { chest: 0.4, stripes: 0.15 },
  },
  rest: {
    body: [
      38, 88, 34, 88, 32, 85.5, 32, 81.5, 32, 71.5, 43, 64.5, 60, 64.5, 77, 64.5, 88, 71.5, 88, 81.5, 88, 85.5, 86, 88,
      82, 88, 67.33, 88, 52.67, 88, 38, 88,
    ],
    tail: [86, 84, 85, 85.75, 82.75, 86.875, 80.125, 87.45, 77.5, 88.025, 74.5, 88.05, 72, 87.6],
    widths: [5, 3],
    front: true,
    head: [60, 69, 0.7, 0],
    paws: [54.5, 87, 3.8, 2.1, 65.5, 87, 3.8, 2.1, 1.2],
    legs: [0, 68, 76],
    shows: { stripes: 1 },
  },
  // Curled up asleep (its own drawing, Curled): head tucked down and tipped,
  // tail along the front, paws hidden.
  sleep: {
    body: [
      34, 88, 30, 88, 28, 86, 28, 82.5, 28, 73.5, 40, 67.5, 59, 67.5, 78, 67.5, 90, 73.5, 90, 82.5, 90, 86, 88, 88, 84,
      88, 67.33, 88, 50.67, 88, 34, 88,
    ],
    tail: [88, 83, 86.5, 85.5, 80.5, 87, 73.375, 87.625, 66.25, 88.25, 58, 88, 52, 87],
    widths: [5.4, 3.2],
    front: true,
    head: [45, 75, 0.66, -10],
    paws: [56, 87.4, 0, 0, 62, 87.4, 0, 0, 1.2],
    legs: [0, 68, 76],
    shows: { curl: 1 },
  },
  settling: {
    body: ellipseOutline(61.5, 77, 23.5, 10),
    tail: [85, 80, 90, 79.5, 95.5, 80.5, 97, 84, 98.5, 87.5, 93, 89.2, 88, 88.6],
    widths: [5.5, 3.4],
    front: false,
    head: [52, 66, 0.72, 0],
    paws: [49.5, 87, 3.7, 2.15, 58.5, 87, 3.7, 2.15, 1.2],
    legs: [5, 70, 77],
    shows: { walkBelly: 0.35, walkStripes: 0.35, stripes: 0.2 },
  },
  // Nodding off where it sits: head drooped low, shoulders slumped a little.
  nod: {
    body: [
      44, 89, 38, 89, 35, 83, 36.5, 75.5, 38.5, 63, 45, 56.5, 60, 56.5, 75, 56.5, 81.5, 63, 83.5, 75.5, 85, 83, 82, 89,
      76, 89, 65.33, 89, 54.67, 89, 44, 89,
    ],
    tail: [76, 84, 90, 85, 96, 76, 91, 67, 89, 63, 85, 63, 84, 67],
    widths: [7.4, 5],
    front: false,
    head: [60, 52.5, 0.97, 0],
    paws: [52, 88.5, 5.6, 3.4, 68, 88.5, 5.6, 3.4, 1.4],
    legs: [0, 68, 76],
    shows: { chest: 1 },
  },
  walk: {
    body: ellipseOutline(63, 72, 21, 11.5),
    tail: [81, 70, 89, 69, 92, 61, 89, 53, 88, 50, 84, 50, 84, 53],
    widths: [6, 3.8],
    front: false,
    head: [45, 59, 0.74, 0],
    paws: [46, 86.4, 3.6, 2.2, 54, 86.4, 3.6, 2.2, 1.2],
    legs: [10, 68, 76],
    shows: { walkBelly: 1, walkStripes: 1 },
  },
};
// The moves drawn through in-betweens: the poses they pass through, how long
// they take, and when (as parts of the whole, from-to) each part makes its
// move: the head, the top of the body and its base (the top leading, down or
// up), the paws, the tail and the legs; and a little dip (or lift) of the head
// and shoulders as it settles at the end.
export const SETTLES = {
  'sit>rest': {
    keys: ['sit', 'lowering', 'rest'],
    ms: 820,
    head: [0, 0.8],
    top: [0, 0.75],
    base: [0.15, 1],
    paws: [0.1, 1],
    tail: [0.2, 1],
    legs: [0, 1],
    dip: 2,
  },
  'rest>sit': {
    keys: ['rest', 'lowering', 'sit'],
    ms: 680,
    head: [0, 0.85],
    top: [0, 0.8],
    base: [0.1, 1],
    paws: [0, 0.8],
    tail: [0, 0.85],
    legs: [0, 1],
    dip: -1.6,
  },
  'walk>rest': {
    keys: ['walk', 'settling', 'rest'],
    ms: 760,
    head: [0.05, 0.9],
    top: [0, 0.9],
    base: [0, 0.9],
    paws: [0.1, 0.95],
    tail: [0.15, 1],
    legs: [0, 0.8],
    dip: 1.6,
  },
  // Nodding off (slowly), jerking awake (quickly), and giving in, lying down.
  'sit>nod': {
    keys: ['sit', 'nod'],
    ms: 900,
    head: [0, 1],
    top: [0.1, 1],
    base: [0.1, 1],
    paws: [0, 1],
    tail: [0, 1],
    legs: [0, 1],
    dip: 1,
  },
  'nod>sit': {
    keys: ['nod', 'sit'],
    ms: 240,
    head: [0, 1],
    top: [0, 1],
    base: [0, 1],
    paws: [0, 1],
    tail: [0, 1],
    legs: [0, 1],
    dip: -1.4,
  },
  'nod>rest': {
    keys: ['nod', 'lowering', 'rest'],
    ms: 900,
    head: [0, 0.85],
    top: [0, 0.8],
    base: [0.15, 1],
    paws: [0.1, 1],
    tail: [0.2, 1],
    legs: [0, 1],
    dip: 1.6,
  },
  // Curling up to sleep from a loaf: paws tucked away first, the body
  // stretching long and low, the tail along the front, the head last, tucked
  // down and tipped.
  'rest>sleep': {
    keys: ['rest', 'sleep'],
    ms: 900,
    head: [0.2, 1],
    top: [0, 0.85],
    base: [0, 0.85],
    paws: [0, 0.45],
    tail: [0.1, 0.9],
    legs: [0, 1],
    dip: 1,
  },
  'rest>walk': {
    keys: ['rest', 'settling', 'walk'],
    ms: 440,
    head: [0, 0.9],
    top: [0.05, 1],
    base: [0.05, 1],
    paws: [0, 0.9],
    tail: [0, 0.9],
    legs: [0.1, 1],
    dip: 0,
  },
};
// Where a part is along a run of poses, u going from 0 to 1 through them.
function through(values, u) {
  const last = values.length - 1;
  const at = Math.min(last - 1, Math.floor(u * last));
  const t = u * last - at;
  const [a, b] = [values[at], values[at + 1]];
  return { value: Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * t) : a + (b - a) * t, t, at };
}
// The parts k of the way through one of those moves.
function settleParts(plan, k) {
  const keys = plan.keys.map((name) => OUTLINES[name]);
  const when = ([from, to]) => smooth(clamp01((k - from) / (to - from)));
  // Points high on the body move with its top, low ones with its base, as
  // high and low go in the tallest of its poses.
  const tall = [keys[0], keys[keys.length - 1]].sort((a, b) => a.body[13] - b.body[13])[0].body;
  const [top, base] = [when(plan.top), when(plan.base)];
  const settle = Math.sin(Math.PI * clamp01((k - 0.55) / 0.45));
  const body = keys[0].body.map((_, index) => {
    const point = index - (index % 2);
    const low = clamp01((tall[point + 1] - tall[13]) / (tall[1] - tall[13]));
    const u = top + (base - top) * low;
    const value = through(
      keys.map((key) => key.body[index]),
      u,
    ).value;
    return index % 2 ? value + plan.dip * 0.6 * (1 - low) * settle : value;
  });
  const tailAt = through(
    keys.map((key) => key.tail),
    when(plan.tail),
  );
  const tailWidths = through(
    keys.map((key) => key.widths),
    when(plan.tail),
  ).value;
  const front = tailAt.t > 0.5 ? keys[tailAt.at + 1].front : keys[tailAt.at].front;
  const [hx, hy, , hr] = through(
    keys.map((key) => key.head),
    when(plan.head),
  ).value;
  const hs = through(
    keys.map((key) => key.head),
    when([Math.min(0.9, plan.head[0] + 0.12), Math.min(1, plan.head[1] + 0.1)]),
  ).value[2];
  const overall = smooth(k);
  const shows = {};
  for (const name of ['chest', 'stripes', 'walkBelly', 'walkStripes', 'curl']) {
    shows[name] = through(
      keys.map((key) => key.shows[name] ?? 0),
      overall,
    ).value;
  }
  return {
    body,
    tail: tailAt.value,
    widths: tailWidths,
    front,
    head: [hx, hy + plan.dip * settle, hs, hr],
    paws: through(
      keys.map((key) => key.paws),
      when(plan.paws),
    ).value,
    legs: through(
      keys.map((key) => key.legs),
      when(plan.legs),
    ).value,
    shows,
  };
}
// A pose drawn from its parts.
function OutlineCat({ parts, mood }) {
  const { body, tail, widths, front, head, paws, legs, shows } = parts;
  const curve = (points) => {
    let d = `M${points[0].toFixed(2)} ${points[1].toFixed(2)}`;
    for (let index = 2; index < points.length; index += 6) {
      d += `C${points
        .slice(index, index + 6)
        .map((value) => value.toFixed(2))
        .join(' ')}`;
    }
    return d;
  };
  const tailPath = curve(tail);
  const tailDrawn = (
    <>
      <path d={tailPath} fill="none" stroke={EDGE} strokeWidth={widths[0]} strokeLinecap="round" />
      <path d={tailPath} fill="none" stroke={FUR} strokeWidth={widths[1]} strokeLinecap="round" />
    </>
  );
  const [length, hindA, hindB] = legs;
  const leg = (x) =>
    length > 0.3 && (
      <g key={x}>
        <path
          d={`M${x.toFixed(2)} ${(85 - length).toFixed(2)}V85`}
          stroke={EDGE}
          strokeWidth="6.6"
          strokeLinecap="round"
        />
        <path
          d={`M${x.toFixed(2)} ${(85 - length).toFixed(2)}V85`}
          stroke={FUR}
          strokeWidth="4.2"
          strokeLinecap="round"
        />
      </g>
    );
  // Its hind paws, tucked away as its legs fold.
  const tucked = clamp01(length / 10);
  const paw = (x, y, rx, ry, width, key) => (
    <ellipse key={key} cx={x} cy={y} rx={rx} ry={ry} fill={BELLY} stroke={EDGE} strokeWidth={width} />
  );
  const [hx, hy, hs, hr = 0] = head;
  // The walk's stripes and belly ride along on its back and underside as the
  // body sinks and rounds.
  const back = `translate(${(body[12] - 63).toFixed(2)} ${(body[13] - 60.5).toFixed(2)})`;
  const under = `translate(${(body[12] - 63).toFixed(2)} ${(body[1] - 80.13).toFixed(2)})`;
  return (
    <g>
      {!front && tailDrawn}
      {leg(paws[0])}
      {leg(paws[4])}
      {leg(hindA)}
      {leg(hindB)}
      {tucked > 0.02 && (
        <g opacity={tucked}>
          {paw(hindA, 86.4, 3.6 * (0.5 + 0.5 * tucked), 2.2 * (0.5 + 0.5 * tucked), 1.2, 'a')}
          {paw(hindB, 86.4, 3.6 * (0.5 + 0.5 * tucked), 2.2 * (0.5 + 0.5 * tucked), 1.2, 'b')}
        </g>
      )}
      <path d={`${curve(body)}z`} fill={FUR} stroke={EDGE} strokeWidth="1.6" strokeLinejoin="round" />
      {shows.walkBelly > 0.01 && (
        <ellipse cx="61" cy="77.5" rx="12" ry="4" fill={BELLY} opacity={shows.walkBelly} transform={under} />
      )}
      {shows.walkStripes > 0.01 && (
        <path
          d="M63 61.5l1 4M70 62l.5 4M77 64l-1 3.5"
          stroke={STRIPE}
          strokeWidth="1.8"
          strokeLinecap="round"
          opacity={shows.walkStripes}
          transform={back}
        />
      )}
      {shows.chest > 0.01 && (
        <path
          d="M52 89c-3-4-3-14 8-17 11 3 11 13 8 17z"
          fill={BELLY}
          opacity={shows.chest}
          transform={`translate(60 89) scale(1 ${0.4 + 0.6 * shows.chest}) translate(-60 -89)`}
        />
      )}
      {shows.curl > 0.01 && (
        <path
          d="M64 70l1.5 3.5M72 70.5l.5 3.5M80 72.5l-1 3"
          stroke={STRIPE}
          strokeWidth="1.8"
          strokeLinecap="round"
          opacity={shows.curl}
        />
      )}
      {shows.stripes > 0.01 && (
        <path
          d="M37 75l4 2M36 81l4 1M83 75l-4 2M84 81l-4 1"
          stroke={STRIPE}
          strokeWidth="1.7"
          strokeLinecap="round"
          opacity={shows.stripes}
        />
      )}
      {front && tailDrawn}
      {paws[2] > 0.6 && paw(paws[0], paws[1], paws[2], paws[3], paws[8], 'left')}
      {paws[6] > 0.6 && paw(paws[4], paws[5], paws[6], paws[7], paws[8], 'right')}
      <g
        transform={`translate(${hx.toFixed(2)} ${hy.toFixed(2)}) rotate(${hr.toFixed(2)}) scale(${hs.toFixed(3)}) translate(-60 -46)`}
      >
        <Head mood={mood} />
      </g>
    </g>
  );
}
// One drawing k of the way through one of those moves (for looking them over).
export function SettleFrame({ move, k, mood = 'content' }) {
  return <OutlineCat parts={settleParts(SETTLES[move], k)} mood={mood} />;
}
// Drawn through its in-betweens, its face changing halfway.
function Settling({ from, to, fromMood = 'content', toMood = 'content', settled = false }) {
  const plan = SETTLES[`${from}>${to}`];
  const [k, setK] = useState(settled ? 1 : 0);
  useEffect(() => {
    if (settled) return undefined;
    const started = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const next = Math.min(1, (now - started) / plan.ms);
      setK(next);
      if (next < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [settled, plan]);
  return <OutlineCat parts={settleParts(plan, k)} mood={k < 0.5 ? fromMood : toMood} />;
}
// The in-betweens on their own.
Object.assign(ROAM_POSES, {
  lowering: () => <OutlineCat parts={OUTLINES.lowering} mood="content" />,
  settling: () => <OutlineCat parts={OUTLINES.settling} mood="content" />,
  // Nodding off, eyes shut.
  nod: ({ mood }) => <OutlineCat parts={OUTLINES.nod} mood={mood} />,
});

// On the move from one everyday pose to another: through its in-betweens
// where it has them (see SETTLES), else gliding.
function Morph(props) {
  return SETTLES[`${props.from}>${props.to}`] ? <Settling {...props} /> : <Gliding {...props} />;
}

// Gliding from one everyday pose to another (sitting, lying down as a loaf,
// curled asleep, peeking over an edge): its head, body, paws and tail glide
// from where they were to where they will be, the head sinking or rising, the
// body settling or straightening, its face changing halfway.
function Gliding({ from, to, fromMood = 'content', toMood = 'content', settled = false }) {
  const [arrived, setArrived] = useState(settled);
  const [halfway, setHalfway] = useState(settled);
  useEffect(() => {
    if (settled) return undefined;
    // Drawn where it was first, then let glide; its face changes halfway.
    let frame = requestAnimationFrame(() => (frame = requestAnimationFrame(() => setArrived(true))));
    const timer = setTimeout(() => setHalfway(true), MORPH_MS / 2);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [settled]);
  const a = SHAPES[from] ?? SHAPES.sit;
  const b = SHAPES[to] ?? SHAPES.sit;
  const at = arrived ? b : a;
  const glide = { transition: `transform ${MORPH_MS}ms ease-in-out, opacity ${MORPH_MS / 2}ms ease-in-out` };
  const blob = ([cx, cy, rx, ry], unit = 10) => ({
    ...glide,
    transform: `translate(${cx}px, ${cy}px) scale(${rx / unit}, ${ry / unit})`,
  });
  const [hx, hy, hs, hr] = at.head;
  const tails = [a.tail, b.tail].filter((tail, index, all) => tail && all.indexOf(tail) === index);
  return (
    <g>
      <clipPath id="cat-morph-edge">
        <rect x="0" y="0" width="120" style={{ ...glide, height: `${at.edge ?? 92}px` }} />
      </clipPath>
      <g clipPath="url(#cat-morph-edge)">
        {tails.map((tail) => (
          <g key={tail} style={{ ...glide, opacity: at.tail === tail ? 1 : 0 }}>
            <path d={TAILS[tail][0]} fill="none" stroke={EDGE} strokeWidth={TAILS[tail][1]} strokeLinecap="round" />
            <path d={TAILS[tail][0]} fill="none" stroke={FUR} strokeWidth={TAILS[tail][2]} strokeLinecap="round" />
          </g>
        ))}
        <ellipse
          rx="10"
          ry="10"
          fill={FUR}
          stroke={EDGE}
          strokeWidth="1.6"
          vectorEffect="non-scaling-stroke"
          style={blob(at.body)}
        />
        <ellipse rx="10" ry="10" fill={BELLY} style={blob(at.belly)} />
        <g style={{ ...glide, transform: `translate(${hx}px, ${hy}px) rotate(${hr}deg) scale(${hs})` }}>
          <g transform="translate(-60 -46)">
            <Head mood={halfway ? toMood : fromMood} />
          </g>
        </g>
        {at.paws.map((paw, index) => (
          <ellipse
            key={index}
            rx="5"
            ry="3"
            fill={BELLY}
            stroke={EDGE}
            strokeWidth="1.4"
            vectorEffect="non-scaling-stroke"
            style={{
              ...blob(paw, 1),
              transform: `translate(${paw[0]}px, ${paw[1]}px) scale(${paw[2] / 5}, ${paw[3] / 3})`,
              // Tucked away out of sight when lying asleep or coming up from behind an edge.
              opacity: paw[2] < 1.5 ? 0 : 1,
            }}
          />
        ))}
      </g>
    </g>
  );
}

export { Bowl };
