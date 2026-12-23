import { Check, Snowflake } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import SantaHat from './SantaHat';
import { THEMES, setTheme, useTheme } from './theme';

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

// A theme in miniature: a card on its page, under snow and a hat at Christmas.
function Preview({ id }) {
  const christmas = id === 'snow';
  return (
    <svg viewBox="0 0 112 64" className="h-auto w-full rounded-lg" aria-hidden="true">
      <rect width="112" height="64" fill={christmas ? '#EEF3F8' : '#FAFAFA'} />
      <rect x="14" y="20" width="84" height="34" rx="5" fill="#FFFFFF" stroke="#E2E8F0" />
      <rect x="22" y="30" width="14" height="2.5" rx="1.25" fill="#2563EB" />
      <rect x="22" y="37" width="58" height="2" rx="1" fill="#CBD5E1" />
      <rect x="22" y="42" width="42" height="2" rx="1" fill="#E2E8F0" />
      {christmas && (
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

// The snowflake in the navigation bar, which opens the themes to pick from. The
// box stays open after a pick, to try one after the other.
export default function ThemePicker() {
  const theme = useTheme();
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Choose a theme"
          title="Theme"
          className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inkwell/20 data-[state=open]:bg-slate-100 ${
            theme === 'snow' ? 'text-[#6F93BF]' : 'text-data-grey hover:text-inkwell'
          }`}
        >
          <Snowflake size={17} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={12}
        collisionPadding={16}
        className="w-[276px] rounded-2xl border-border-light bg-white p-4 shadow-xl"
      >
        <div className="mb-3 font-mono text-[11px] uppercase tracking-widest text-data-grey/70">Theme</div>
        <div className="grid grid-cols-2 gap-3">
          {THEMES.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={theme === id}
              onClick={() => setTheme(id)}
              className={`rounded-xl border p-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inkwell/20 ${
                theme === id ? 'border-inkwell/30 bg-slate-50' : 'border-border-light hover:border-inkwell/20'
              }`}
            >
              <Preview id={id} />
              <span className="mt-1.5 flex h-4 items-center justify-between px-0.5 text-xs font-medium text-inkwell">
                {label}
                {theme === id && <Check size={13} aria-hidden="true" />}
              </span>
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
