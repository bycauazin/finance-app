import { Fragment, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { useResolvedTheme } from "@/lib/theme";
import { BOX_H, BOX_W, BOX_X, BOX_Y, VALUES, drawSprite, paletteFor } from "./note-sprite";

// Green lines only; the face is filled with the page color so section lines behind it do not show through.
const BAND = { stroke: "var(--accent)" };
const FACE = { fill: "var(--bg)", stroke: "var(--accent)" };
const TICKS = Array.from({ length: 36 }, (_, i) => (i / 36) * Math.PI * 2);

/** A coin seen from the front: face, milled band, inner ring and a big $ sign, in the colors of the theme. */
export function Coin({ className }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden>
      <circle cx="20" cy="20" r="18.6" style={FACE} strokeWidth="1.6" />
      <g style={BAND} strokeWidth="1.3" strokeLinecap="round">
        {TICKS.map((a) => (
          <line key={a} x1={20 + Math.cos(a) * 14.6} y1={20 + Math.sin(a) * 14.6} x2={20 + Math.cos(a) * 16.8} y2={20 + Math.sin(a) * 16.8} />
        ))}
      </g>
      <circle cx="20" cy="20" r="13" fill="none" style={BAND} strokeWidth="1.4" />
      <text x="20" y="21" textAnchor="middle" dominantBaseline="middle" fontSize="17" fontWeight="800" style={{ fill: "var(--accent)" }} fontFamily="system-ui, sans-serif">
        $
      </text>
    </svg>
  );
}

// Coins that pop off while the big one passes: a little mess, some jump up, most fall down.
// Fixed pseudo-random values (same on every visit): where, how far sideways and up/down, size, tilt.
const rnd = (i, n) => {
  const v = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453;
  return v - Math.floor(v);
};
const DROPS = Array.from({ length: 22 }, (_, i) => {
  const up = rnd(i, 1) < 0.38;
  return {
    x: Math.min(0.97, Math.max(0.03, (i + 0.5) / 22 + (rnd(i, 2) - 0.5) * 0.05)),
    dx: Math.round((rnd(i, 3) - 0.5) * 60),
    dy: Math.round(up ? -(28 + rnd(i, 4) * 50) : 40 + rnd(i, 4) * 80),
    tilt: Math.round((rnd(i, 5) - 0.5) * 40), // small, so the $ stays readable
    size: 14 + Math.round(rnd(i, 6) * 9),
    lag: (rnd(i, 7) * 0.12).toFixed(2),
  };
});

/**
 * Between two sections: when it scrolls into view, a coin slides from left to
 * right along the line that separates them (no spin, so the $ reads), drawing
 * a lime trail and throwing off small coins that jump up or fall down and fade.
 * Runs once; skipped with reduced motion. The slide is linear so each coin
 * pops exactly as the big one passes.
 */
export function CoinRun({ className }) {
  const ref = useRef(null);
  const [run, setRun] = useState(0); // how many times it played (the key restarts the animation)
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    let last = 0;
    // Fires when the line reaches the upper 60% of the screen (where the eye is, above the
    // floating buttons on a phone), and again each time you come back to it.
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting || performance.now() - last < 5000) return;
        last = performance.now();
        setRun((n) => n + 1);
      },
      { rootMargin: "0px 0px -40% 0px", threshold: 0 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={cn("coin-run", run > 0 && "is-running", className)} aria-hidden>
      {/* New key on each play: the pieces are recreated, so their animations start over. */}
      <Fragment key={run}>
        <span className="coin-run-line" />
        {DROPS.map((d) => (
          <span
            key={d.x}
            className="coin-drop"
            style={{ "--x": d.x, "--dx": `${d.dx}px`, "--dy": `${d.dy}px`, "--tilt": `${d.tilt}deg`, "--s": `${d.size}px`, "--lag": `${d.lag}s` }}
          >
            <Coin className="block size-full" />
          </span>
        ))}
        <span className="coin-run-track">
          <Coin className="coin-run-coin" />
        </span>
      </Fragment>
    </div>
  );
}

/**
 * Cursor: with a mouse, a small lime dot follows the pointer and, while it
 * moves, a light rain of neutral banknotes falls from it, fluttering, and
 * fades fast. On a phone the notes fall from the finger as it slides (no dot). Not over elements marked [data-no-trail] (the hero already has
 * its notes). Stops when the mouse stops; the system cursor stays. The loop
 * only runs while there is something to draw.
 * With `onlyOver` (a CSS selector), notes fall only while the pointer is over a matching element
 * (the sign-in window) and are drawn only inside it, vanishing at its edges; the dot still follows
 * the pointer everywhere. `solid`: notes with an opaque paper, so they show over the green button
 * of the sign-in window (on the landing they stay translucent).
 */
export function MoneyTrail({ onlyOver, solid = false, mouseOnly = false } = {}) {
  const theme = useResolvedTheme();
  const dotRef = useRef(null);
  const canvasRef = useRef(null);
  useEffect(() => {
    const dot = dotRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!dot || !ctx || still) return undefined;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    // neutral notes (the resting look of the hero notes), drawn once
    const notes = VALUES.map((v) => drawSprite(v, 0, dpr * 0.9, paletteFor(canvas), solid));
    const size = () => {
      canvas.width = Math.round(window.innerWidth * dpr);
      canvas.height = Math.round(window.innerHeight * dpr);
    };
    size();
    const goal = { x: -100, y: -100 };
    const pos = { x: -100, y: -100 };
    let flying = [];
    let frame = 0;
    let lastTime = 0;
    let sinceDrop = 0;
    let shown = false;
    let blocked = false; // pointer over the hero
    let touching = false; // a finger sliding on the screen
    const noTrail = (el) => (onlyOver ? !el.closest?.(onlyOver) : Boolean(el.closest?.("[data-no-trail]")));

    const tick = (now) => {
      const k = lastTime ? Math.min(3, (now - lastTime) / 16.7) : 1;
      lastTime = now;
      const px = pos.x;
      const py = pos.y;
      const ease = 1 - Math.pow(0.5, k);
      pos.x += (goal.x - pos.x) * ease;
      pos.y += (goal.y - pos.y) * ease;
      dot.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0)`;
      const vx = (pos.x - px) / k;
      const speed = Math.hypot(vx, (pos.y - py) / k);
      // a note every ~7 frames while the mouse moves (a few in the air at once)
      sinceDrop += k;
      if ((shown || touching) && !blocked && speed > 2 && sinceDrop >= 7 && flying.length < 14) {
        sinceDrop = 0;
        flying.push({
          x: pos.x,
          y: pos.y,
          vx: -vx * 0.08 + (Math.random() - 0.5) * 1,
          vy: 1 + Math.random() * 1.5, // already falling
          rot: (Math.random() - 0.5) * 1.2,
          spin: (Math.random() - 0.5) * 0.04,
          ph: Math.random() * 6.28,
          sp: 0.12 + Math.random() * 0.08,
          s: 0.5 + Math.random() * 0.25,
          img: notes[Math.floor(Math.random() * notes.length)],
          life: 1,
        });
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      // onlyOver: the notes stay inside the window (cut at its rounded edges)
      const area = onlyOver ? document.querySelector(onlyOver) : null;
      if (area) {
        const r = area.getBoundingClientRect();
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(r.left * dpr, r.top * dpr, r.width * dpr, r.height * dpr, 26 * dpr);
        ctx.clip();
      }
      for (const n of flying) {
        n.vy = Math.min(n.vy + 0.3 * k, 7); // falls fast, like rain
        n.vx *= Math.pow(0.985, k);
        n.x += (n.vx + Math.sin(n.ph) * 0.5) * k; // sways side to side while falling
        n.y += n.vy * k;
        n.ph += n.sp * k;
        n.rot += n.spin * k;
        n.life -= 0.022 * k;
        const flip = Math.max(0.15, Math.abs(Math.cos(n.ph))); // flutter
        const c = Math.cos(n.rot) * n.s * dpr;
        const sn = Math.sin(n.rot) * n.s * dpr;
        ctx.globalAlpha = Math.max(0, Math.min(1, n.life * 1.6));
        ctx.setTransform(c, sn, -sn * flip, c * flip, n.x * dpr, n.y * dpr);
        ctx.drawImage(n.img, BOX_X, BOX_Y, BOX_W, BOX_H);
      }
      ctx.globalAlpha = 1;
      if (area) ctx.restore();
      flying = flying.filter((n) => n.life > 0 && n.y < window.innerHeight + 40);
      const moving = Math.abs(goal.x - pos.x) + Math.abs(goal.y - pos.y) > 0.3;
      frame = moving || flying.length ? requestAnimationFrame(tick) : 0;
      if (!frame) lastTime = 0;
    };
    const onMove = (e) => {
      if (e.pointerType && e.pointerType !== "mouse") return; // fingers: see onTouch
      goal.x = e.clientX;
      goal.y = e.clientY;
      blocked = noTrail(e.target);
      if (!shown) {
        pos.x = goal.x;
        pos.y = goal.y;
        shown = true;
        dot.dataset.shown = "true";
      }
      if (!frame) frame = requestAnimationFrame(tick);
    };
    const onTouch = (e) => {
      const t = e.touches[0];
      if (!t) return;
      if (!touching) {
        pos.x = t.clientX;
        pos.y = t.clientY;
        touching = true;
      }
      goal.x = t.clientX;
      goal.y = t.clientY;
      blocked = noTrail(e.target);
      if (!frame) frame = requestAnimationFrame(tick);
    };
    const onTouchEnd = () => {
      touching = false;
    };
    const onLeave = () => {
      shown = false;
      dot.dataset.shown = "false";
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    if (!mouseOnly) {
      window.addEventListener("touchstart", onTouch, { passive: true });
      window.addEventListener("touchmove", onTouch, { passive: true });
    }
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", onTouchEnd, { passive: true });
    window.addEventListener("resize", size);
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("touchstart", onTouch);
      window.removeEventListener("touchmove", onTouch);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchEnd);
      window.removeEventListener("resize", size);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, [theme, onlyOver, solid, mouseOnly]);
  return (
    <>
      <canvas ref={canvasRef} className="money-trail" aria-hidden />
      <div ref={dotRef} className="money-trail-dot" aria-hidden />
    </>
  );
}
