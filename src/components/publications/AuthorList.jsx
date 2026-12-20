import { useLayoutEffect, useMemo, useRef, useState } from 'react';

const MY_NAME = 'Anji Liu';
const PHONE = '(max-width: 639px)';

// The authors in the order they are worth keeping when there is no room for
// all: Anji, the first and last, anyone sharing first authorship, the last
// three if Anji is among them (so no gap hides a single name there), then the
// rest from the front.
function byImportance(authors, equal) {
  const me = authors.findIndex((author) => author.includes(MY_NAME));
  const last = authors.length - 1;
  const all = authors.map((_, index) => index);
  const end = me >= last - 2 ? [last - 1, last - 2].filter((index) => index > 0) : [];
  return [...new Set([...(me < 0 ? [] : [me]), 0, last, ...all.slice(0, equal), ...end, ...all])];
}

// The list as words that never break: each name with the mark and comma after
// it, and an ellipsis wherever names are left out.
function wordsFor(shown, count) {
  const words = [];
  shown.forEach((index, at) => {
    if (index > (at ? shown[at - 1] + 1 : 0)) words.push({ gap: true, comma: true });
    words.push({ index, comma: index < count - 1 });
  });
  if (shown[shown.length - 1] < count - 1) words.push({ gap: true, comma: false });
  return words;
}

function linesNeeded(words, widths, room) {
  let lines = 1;
  let used = 0;
  for (const word of words) {
    const width = (word.gap ? widths.gap : widths.names[word.index]) + (word.comma ? widths.comma : 0);
    if (used && used + widths.space + width > room) {
      lines += 1;
      used = width;
    } else {
      used += (used ? widths.space : 0) + width;
    }
    if (used > room) return Infinity;
  }
  return lines;
}

function Name({ author, equal }) {
  return (
    <span className={author.includes(MY_NAME) ? 'font-semibold text-synapse' : undefined}>
      {author}
      {equal && (
        <sup title="Equal contribution" className="ml-px text-[0.8em] leading-none">
          *
        </sup>
      )}
    </span>
  );
}

// What the asterisks mean, for a list that has any.
export function EqualNote({ publications, className = '' }) {
  if (!publications.some((pub) => pub.equal > 1)) return null;
  return <p className={`font-mono text-xs text-data-grey ${className}`}>* Equal contribution</p>;
}

// A paper's authors on one line, or two on phones, as many as fit; Anji always
// shows. The first `equal` of them contributed equally and carry an asterisk
// (explained by EqualNote).
export function AuthorList({ authors: text, equal = 0 }) {
  const authors = useMemo(() => text.split(',').map((author) => author.trim()), [text]);
  const order = useMemo(() => byImportance(authors, equal), [authors, equal]);
  const box = useRef(null);
  const ruler = useRef(null);
  const [kept, setKept] = useState(authors.length);

  useLayoutEffect(() => {
    const fit = () => {
      const [gap, comma, spaced, ...names] = [...ruler.current.children].map((el) => el.getBoundingClientRect().width);
      const widths = { gap, comma, space: spaced - 2 * comma, names };
      const lines = window.matchMedia(PHONE).matches ? 2 : 1;
      let count = authors.length;
      const fits = () =>
        linesNeeded(wordsFor(order.slice(0, count).sort((a, b) => a - b), authors.length), widths, box.current.clientWidth) <= lines;
      while (count > 1 && !fits()) count -= 1;
      setKept(count);
    };
    fit();
    // The box changes with the screen, the ruler when the font arrives.
    const observer = new ResizeObserver(fit);
    observer.observe(box.current);
    observer.observe(ruler.current);
    return () => observer.disconnect();
  }, [authors, order]);

  const words = wordsFor(order.slice(0, kept).sort((a, b) => a - b), authors.length);
  return (
    <div ref={box} className="relative text-sm text-data-grey">
      <div className="h-0 overflow-hidden" aria-hidden="true">
        <div ref={ruler} className="invisible flex w-max whitespace-pre">
          <span>...</span>
          <span>,</span>
          <span>, ,</span>
          {authors.map((author, index) => (
            <Name key={index} author={author} equal={equal > 1 && index < equal} />
          ))}
        </div>
      </div>
      <div data-authors title={kept < authors.length ? authors.join(', ') : undefined}>
        {words.map((word, at) => (
          <span key={word.gap ? `gap-${at}` : word.index}>
            {at > 0 && ' '}
            <span className="whitespace-nowrap">
              {word.gap ? '...' : <Name author={authors[word.index]} equal={equal > 1 && word.index < equal} />}
              {word.comma && ','}
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}
