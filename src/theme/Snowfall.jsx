import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { FADE } from './theme';

// Flakes per 10,000 px² of screen, the radius of the smallest and nearest (px),
// and how many in a hundred are crystals rather than soft dots.
const DENSITY = 0.5;
const RADIUS = [1, 3.4];
const CRYSTALS = 0.06;
// Slow enough to sit behind reading: px a second, far and near.
const FALL = [14, 46];
// Half a screen's usual 60 frames a second are plenty for snow this slow.
const FRAME_MS = 32;
// However large or sharp the screen, the canvas holds no more pixels a side.
const MAX_PIXELS = 4096;

const between = ([from, to], share) => from + (to - from) * share;

// A soft, icy blue dot (white would vanish on the light pages), drawn once per
// size and stamped from then on.
const SIZES = 6;
function dot(radius, scale) {
  const canvas = document.createElement('canvas');
  const size = Math.ceil((radius + 1.5) * 2 * scale);
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  const middle = size / 2;
  const fade = context.createRadialGradient(middle, middle, 0, middle, middle, middle);
  fade.addColorStop(0, 'rgba(176, 197, 222, 0.9)');
  fade.addColorStop(0.45, 'rgba(186, 205, 228, 0.8)');
  fade.addColorStop(0.72, 'rgba(200, 216, 234, 0.45)');
  fade.addColorStop(1, 'rgba(210, 222, 238, 0)');
  context.fillStyle = fade;
  context.fillRect(0, 0, size, size);
  return canvas;
}

// A crystal: six arms, each with a pair of branches.
function drawCrystal(context, x, y, radius, angle) {
  context.save();
  context.translate(x, y);
  context.rotate(angle);
  context.beginPath();
  for (let arm = 0; arm < 6; arm += 1) {
    context.rotate(Math.PI / 3);
    context.moveTo(0, 0);
    context.lineTo(radius, 0);
    for (const side of [-0.7, 0.7]) {
      context.moveTo(radius * 0.55, 0);
      context.lineTo(radius * (0.55 + 0.32 * Math.cos(side)), radius * 0.32 * Math.sin(side));
    }
  }
  context.stroke();
  context.restore();
}

// Light snow over the whole window, starting under the navigation bar. It takes
// no clicks. Without moving parts there is none at all (App.jsx): flakes hanging
// still only look like specks.
export default function Snowfall() {
  const canvasRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas.getContext('2d');
    const sharpness = Math.min(2, window.devicePixelRatio || 1);
    const dots = Array.from({ length: SIZES }, (_, index) => dot(between(RADIUS, index / (SIZES - 1)), sharpness));
    const flakes = [];
    let width = 0;
    let height = 0;

    // near runs from 0 (far off: small, faint, slow) to 1.
    const flake = (y) => {
      const near = Math.random();
      return {
        x: Math.random() * width,
        y,
        near,
        crystal: Math.random() < CRYSTALS,
        sway: 6 + Math.random() * 14,
        swaySpeed: 0.3 + Math.random() * 0.6,
        phase: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.6,
      };
    };

    // The canvas is as large as its box on the page, whose size must not depend
    // on the canvas: left to size itself it would grow with its own pixels.
    const fit = () => {
      const box = canvas.getBoundingClientRect();
      if (!box.width || !box.height) return;
      // A turned phone or a dragged window spreads the flakes out again; the
      // address bar sliding away on a phone changes the height alone, and leaves
      // them where they are.
      if (width && box.width !== width) {
        for (const item of flakes) {
          item.x *= box.width / width;
          item.y *= box.height / height;
        }
      }
      width = box.width;
      height = box.height;
      const scale = Math.min(sharpness, MAX_PIXELS / Math.max(width, height));
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      context.setTransform(scale, 0, 0, scale, 0, 0);
      const count = Math.round((width * height * DENSITY) / 10000);
      while (flakes.length < count) flakes.push(flake(Math.random() * height));
      flakes.length = count;
    };

    const draw = (seconds) => {
      context.clearRect(0, 0, width, height);
      context.strokeStyle = 'rgba(176, 197, 222, 0.85)';
      context.lineWidth = 1.5;
      context.lineCap = 'round';
      for (const item of flakes) {
        const x = item.x + Math.sin(seconds * item.swaySpeed + item.phase) * item.sway;
        context.globalAlpha = 0.55 + item.near * 0.45;
        if (item.crystal) {
          drawCrystal(context, x, item.y, 3 + item.near * 5, item.phase + seconds * item.spin);
        } else {
          const image = dots[Math.min(SIZES - 1, Math.floor(item.near * SIZES))];
          const size = image.width / sharpness;
          context.drawImage(image, x - size / 2, item.y - size / 2, size, size);
        }
      }
      context.globalAlpha = 1;
    };

    let last = performance.now();
    let request = 0;
    const frame = (now) => {
      request = requestAnimationFrame(frame);
      if (now - last < FRAME_MS) return;
      // (Browsers stop the frames of a hidden tab: it picks up where it was.)
      const elapsed = Math.min(0.1, (now - last) / 1000);
      last = now;
      flakes.forEach((item, index) => {
        item.y += between(FALL, item.near) * elapsed;
        if (item.y > height + 12) flakes[index] = flake(-12);
      });
      draw(now / 1000);
    };
    const refit = new ResizeObserver(() => {
      fit();
      draw(performance.now() / 1000);
    });
    refit.observe(canvas);
    request = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(request);
      refit.disconnect();
    };
  }, []);
  return (
    // In front of the page and its pop-up boxes (z-50), but not of the navigation bar.
    <motion.div
      {...FADE}
      className="pointer-events-none fixed inset-x-0 bottom-0 top-16 z-[60] print:hidden"
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
    </motion.div>
  );
}
