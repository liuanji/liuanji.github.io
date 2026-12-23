import { Check, Palette, Snowflake, Sunrise } from 'lucide-react';
import { Switch } from '@/components/ui/labelled-switch';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import SantaHat from './SantaHat';
import { THEMES, setMotion, setTheme, useMotion, useTheme } from './theme';

// What stands for each theme on the button that opens the picker, and the colour
// of its switch for moving parts.
const SIGNS = {
  classic: [Palette, 'text-data-grey hover:text-inkwell'],
  snow: [Snowflake, 'text-[#6F93BF]', 'bg-[#6F93BF]'],
  newyear: [Sunrise, 'text-[#C39B76]', 'bg-[#C39B76]'],
};

const GROUND = { classic: '#FAFAFA', snow: '#EEF3F8', newyear: '#FBF7F2' };
const FLAKES = [
  [8, 10],
  [30, 6],
  [50, 13],
  [70, 7],
  [97, 11],
  [105, 40],
  [6, 48],
  [84, 27],
];

// A theme in miniature: a card on its page, under snow and a hat at Christmas,
// and before a sunrise at New Year.
function Preview({ id }) {
  return (
    <svg viewBox="0 0 112 64" className="h-auto w-full rounded-lg" aria-hidden="true">
      <rect width="112" height="64" fill={GROUND[id]} />
      {id === 'newyear' && (
        <>
          <circle cx="84" cy="15" r="6" fill="#FBE2C8" />
          <path d="M0 40 L12 35 24 38 40 30 56 39 70 35 88 39 102 32 112 36 V64 H0 Z" fill="#E8ECF0" />
          <path d="M0 50 L10 46 26 52 44 47 70 53 92 48 104 43 112 47 V64 H0 Z" fill="#DDE4EA" />
          <path d="M0 59 L14 56 40 60 70 57 100 61 112 56 V64 H0 Z" fill="#CFD9E1" />
        </>
      )}
      <rect x="14" y="20" width="84" height="34" rx="5" fill="#FFFFFF" stroke="#E2E8F0" />
      <rect x="22" y="30" width="14" height="2.5" rx="1.25" fill="#2563EB" />
      <rect x="22" y="37" width="58" height="2" rx="1" fill="#CBD5E1" />
      <rect x="22" y="42" width="42" height="2" rx="1" fill="#E2E8F0" />
      {id === 'snow' && (
        <>
          <path
            d="M17 20 C21 16 28 15.6 36 16.4 S50 14.4 60 15.4 74 17 82 15.6 93 17 95 20 C92 21.8 86 20.6 80 21.6 S74 24.4 71 23.4 66 20.8 58 21.4 44 22.8 38 21.4 32 24.2 29 22.6 21 21.6 17 20 Z"
            fill="#FFFFFF"
            stroke="#B9C9DB"
            strokeWidth="0.8"
          />
          {FLAKES.map(([x, y]) => (
            <circle key={x} cx={x} cy={y} r="1.6" fill="#B0C5DE" />
          ))}
          <SantaHat x="80" y="2" width="19" height="19" transform="rotate(14 89 12)" />
        </>
      )}
    </svg>
  );
}

// The button in the navigation bar that opens the themes to pick from. The box
// stays open after a pick, to try one after the other. A theme with moving parts
// brings a switch that takes them away.
export default function ThemePicker() {
  const theme = useTheme();
  const motion = useMotion();
  const { moves } = THEMES.find(({ id }) => id === theme);
  const [Sign, tone, tint] = SIGNS[theme];
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Choose a theme"
          title="Theme"
          className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inkwell/20 data-[state=open]:bg-slate-100 ${tone}`}
        >
          <Sign size={17} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={12}
        collisionPadding={16}
        className="w-[368px] rounded-2xl border-border-light bg-white p-4 shadow-xl"
      >
        <div className="mb-2.5 flex min-h-6 items-center justify-between gap-4">
          <div className="font-mono text-[11px] uppercase tracking-widest text-data-grey/70">Theme</div>
          {moves && <Switch small label="Motion" checked={motion} onChange={setMotion} tint={tint} />}
        </div>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {THEMES.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={theme === id}
              onClick={() => setTheme(id)}
              className={`rounded-xl border p-1 text-left sm:p-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inkwell/20 ${
                theme === id ? 'border-inkwell/30 bg-slate-50' : 'border-border-light hover:border-inkwell/20'
              }`}
            >
              <Preview id={id} />
              <span className="mt-1.5 flex h-4 items-center justify-between px-0.5 text-xs font-medium text-inkwell">
                {label}
                {theme === id && <Check size={13} className="max-[359px]:hidden" aria-hidden="true" />}
              </span>
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
