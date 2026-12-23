// The site's on/off switch, its label in front of it. The small one is for a
// little box (its tap area reaches further on phones); tint is the colour of a
// switch that is on, as a class.
export function Switch({ label, checked, onChange, small = false, tint = 'bg-inkwell' }) {
  const moved = small ? 'translate-x-3' : 'translate-x-4';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`group inline-flex items-center rounded-full font-mono text-data-grey transition-colors hover:text-inkwell focus-visible:outline-none ${
        small ? 'gap-2 py-1 text-[11px] leading-4 max-sm:-my-1.5 max-sm:py-2.5' : 'gap-2.5 py-0.5 text-xs'
      }`}
    >
      {label}
      <span
        className={`relative inline-flex flex-shrink-0 rounded-full transition-colors duration-200 group-focus-visible:ring-2 group-focus-visible:ring-inkwell/30 group-focus-visible:ring-offset-2 ${
          small ? 'h-4 w-7' : 'h-5 w-9'
        } ${checked ? tint : 'bg-border-light group-hover:bg-data-grey/30'}`}
        aria-hidden="true"
      >
        <span
          className={`absolute left-0.5 top-0.5 rounded-full bg-white shadow-sm transition-transform duration-200 ease-out ${
            small ? 'h-3 w-3' : 'h-4 w-4'
          } ${checked ? moved : 'translate-x-0'}`}
        />
      </span>
    </button>
  );
}
