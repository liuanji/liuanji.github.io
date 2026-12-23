// A small sun, half risen.
export default function RisingSun(props) {
  return (
    <svg viewBox="0 0 24 14" aria-hidden="true" {...props}>
      <path d="M5 14 a7 7 0 0 1 14 0 Z" fill="#F8DCBE" />
      <path
        d="M12 4 V1 M5.2 7 L3 4.8 M18.8 7 L21 4.8 M2.8 12.6 H0.4 M21.2 12.6 H23.6"
        stroke="#EBC6A0"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
