// A small Santa hat, leaning to its right.
export default function SantaHat(props) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" {...props}>
      <path
        d="M4 17 C5.5 10.5 9.5 5 15 4.6 C18.6 4.3 21 6.6 21 9.6 C19.3 8.6 17.4 9 16.4 10.6 C15.6 12 16.8 14.8 19 17 Z"
        fill="#B5545C"
      />
      <rect x="2.5" y="15.6" width="18.5" height="4.6" rx="2.3" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="0.8" />
      <circle cx="21" cy="10.2" r="2.5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="0.8" />
    </svg>
  );
}
