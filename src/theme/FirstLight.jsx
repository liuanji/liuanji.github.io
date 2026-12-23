import { AnimatePresence, motion } from 'framer-motion';
// (no-inline: fetched when the theme is on, not carried in every visitor's script.)
import far from './hills-far.svg?no-inline';
import near from './hills-near.svg?no-inline';
import { FADE } from './theme';

// A wing, drawn from the shoulder; the other one is its mirror image.
const WING = 'M0 0Q3.8 -4.8 7.4 -1.6';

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
// then. How it looks and moves is in newyear.css. Without moving parts the mist
// stays where it is and there is no flock.
export default function FirstLight({ moving }) {
  return (
    <div className="first-light print:hidden" aria-hidden="true">
      <div className="first-light-land">
        <img src={far} alt="" />
        <div className="first-light-mist" style={{ animationPlayState: moving ? 'running' : 'paused' }} />
        <img src={near} alt="" />
      </div>
      <AnimatePresence>
        {moving && (
          <motion.svg key="flock" {...FADE} className="first-light-flock" viewBox="-50 -10 130 44">
            {FLOCK.map(([x, y, size], i) => (
              <g key={x} transform={`translate(${x} ${y}) scale(${size})`}>
                {[1, -1].map((side) => (
                  <g key={side} transform={`scale(${side} 1)`}>
                    <path d={WING} style={{ animationDelay: `${-0.37 * i}s` }} />
                  </g>
                ))}
              </g>
            ))}
          </motion.svg>
        )}
      </AnimatePresence>
    </div>
  );
}
