// (no-inline: fetched when the theme is on, not carried in every visitor's script.)
import far from './hills-far.svg?no-inline';
import near from './hills-near.svg?no-inline';

// Where each bird of the flock flies, and its size.
const FLOCK = [
  [0, 0, 1],
  [20, 9, 0.86],
  [-19, 8, 0.9],
  [39, 20, 0.74],
  [-37, 19, 0.78],
  [60, 28, 0.66],
];

// The view at New Year, behind every page: the year's first sunrise over misty
// hills along the foot of the window, and a flock that crosses the sky now and
// then. How it looks and moves is in newyear.css.
export default function FirstLight() {
  return (
    <div className="first-light print:hidden" aria-hidden="true">
      <div className="first-light-land">
        <img src={far} alt="" />
        <div className="first-light-mist" />
        <img src={near} alt="" />
      </div>
      <svg className="first-light-flock" viewBox="-50 -10 130 44">
        {FLOCK.map(([x, y, size], i) => (
          <g key={x} transform={`translate(${x} ${y}) scale(${size})`}>
            <path d="M-7.4 -1.6Q-3.8 -4.8 0 0Q3.8 -4.8 7.4 -1.6" style={{ animationDelay: `${-0.37 * i}s` }} />
          </g>
        ))}
      </svg>
    </div>
  );
}
