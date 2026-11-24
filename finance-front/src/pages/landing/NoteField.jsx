import { useEffect, useRef } from "react";
import { useResolvedTheme } from "@/lib/theme";
import { BOX_H, BOX_W, BOX_X, BOX_Y, LEVELS, VALUES, blurred, drawSprite, paletteFor } from "./note-sprite";

const CALM_EDGE = 56; // how far from the text a note starts to blur
// Steady pace on fast screens: at 120/144/165 Hz draw every other refresh (60–82 fps).
// An even rhythm looks smoother than trying every refresh and missing some.
const MIN_GAP = 1000 / 90;
// The notes are drawn at 1 canvas pixel per screen point (no extra density): they sit behind
// the content and blur under it, so sharper pixels are not worth the GPU time on big screens.
const MAX_PIXELS = 2.4e6;

/**
 * Banknotes floating like paper in the air, drifting slowly; the pointer
 * (mouse or finger) blows them away and the ones near it turn to face you and
 * light up lime. With no pointer for a while a ghost pointer wanders.
 *
 * Layout: scattered at random with different speeds, so they drift past and
 * over each other. Notes passing under elements marked [data-calm] in the
 * same panel (headline, buttons, app screens) blur heavily, so the text stays
 * easy to read.
 *
 * Performance: each note look (value × brightness) is drawn once into a small
 * image (plus a blurred copy); a frame only places images. Fast screens draw
 * at a steady 60–90 fps, very wide canvases get a capped resolution. Motion
 * follows elapsed time, the loop starts after the page loads and the browser
 * is idle (then fades in), pauses off-screen or in a hidden tab, and the
 * pointer is read from the whole window.
 *
 * `calm`: the notes only float (no pointer pushing or lighting them, no ghost pointer). Used
 * behind the sign-in window, where only the window itself reacts to the mouse.
 */
export function NoteField({ className, calm: quiet = false }) {
  const ref = useRef(null);
  // redrawn in the colors of the theme (a panel forced to dark keeps the dark notes)
  const theme = useResolvedTheme();

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!ctx) return undefined;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Sprites at the size they are shown (screen density × the biggest note), not larger:
    // drawing a much bigger image scaled down on every frame is what costs the most.
    const spr = 1.25;
    const palette = paletteFor(canvas);
    const sprites = VALUES.map((v) => Array.from({ length: LEVELS + 1 }, (_, l) => drawSprite(v, l, spr, palette)));
    const soft = sprites.map((levels) => levels.map(blurred));
    let zones = []; // [data-calm] boxes, in canvas coordinates
    // [data-calm]: the boxes of its text lines, links and buttons (tight around what is written,
    // so the space between the text and the screens stays clear); [data-calm="box"]: the whole element.
    const measureZones = () => {
      const host = canvas.parentElement;
      if (!host) return;
      const boxes = [];
      const range = document.createRange();
      for (const el of host.querySelectorAll("[data-calm]")) {
        if (el.dataset.calm === "box") {
          boxes.push(el.getBoundingClientRect());
          continue;
        }
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (!node.textContent.trim()) continue;
          range.selectNodeContents(node);
          boxes.push(...range.getClientRects());
        }
        for (const b of el.querySelectorAll("a, button")) boxes.push(b.getBoundingClientRect());
      }
      zones = boxes
        .filter((r) => r.width > 0 && r.height > 0)
        .map((r) => ({ l: r.left - rect.left, t: r.top - rect.top, r: r.right - rect.left, b: r.bottom - rect.top }));
    };
    // 1 inside a calm box, fading to 0 over CALM_EDGE px outside it (smoothly).
    const calmAt = (x, y) => {
      let best = 0;
      for (const z of zones) {
        const dx = Math.max(z.l - x, 0, x - z.r);
        const dy = Math.max(z.t - y, 0, y - z.b);
        best = Math.max(best, 1 - Math.hypot(dx, dy) / CALM_EDGE);
      }
      return best <= 0 ? 0 : best * best * (3 - 2 * best);
    };
    const target = { x: -9999, y: -9999 };
    const pointer = { x: -9999, y: -9999 };
    let lastReal = -1e9;
    let notes = [];
    let w = 0;
    let h = 0;
    let dpr = 1;
    let t = 0;
    let k = 1;
    let lastTime = 0;
    let frame = 0;
    let visible = false;
    let ready = false;
    let idleId = 0;
    let rect = canvas.getBoundingClientRect();

    const resize = () => {
      const nw = canvas.clientWidth;
      const nh = canvas.clientHeight;
      dpr = Math.min(1, Math.sqrt(MAX_PIXELS / Math.max(1, nw * nh)));
      canvas.width = Math.round(nw * dpr);
      canvas.height = Math.round(nh * dpr);
      rect = canvas.getBoundingClientRect();
      measureZones();
      if (Math.abs(nw - w) < 2 && Math.abs(nh - h) < 2 && notes.length) return;
      w = nw;
      h = nh;
      const count = Math.min(90, Math.max(8, Math.round((w * h) / (w < 600 ? 11000 : 19000))));
      notes = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: 0.15 + Math.random() * 0.25,
        vy: 0.1 + Math.random() * 0.2,
        rot: 0,
        tilt: (Math.random() - 0.5) * 0.8, // resting angle; the note only rocks around it
        rock: 0.006 + Math.random() * 0.006,
        rph: Math.random() * 6.28,
        ph: Math.random() * 6.28,
        sp: 0.015 + Math.random() * 0.02,
        lit: 0,
        v: Math.floor(Math.random() * VALUES.length),
        s: 0.85 + Math.random() * 0.4,
      }));
      for (const n of notes) n.rot = n.tilt;
    };

    const step = () => {
      if (!still && performance.now() - lastReal > 2500) {
        target.x = w * (0.62 + 0.3 * Math.sin(t / 260));
        target.y = h * (0.5 + 0.3 * Math.sin(t / 170));
      }
      if (pointer.x < -1000) {
        pointer.x = target.x;
        pointer.y = target.y;
      }
      const ease = 1 - Math.pow(0.88, k);
      pointer.x += (target.x - pointer.x) * ease;
      pointer.y += (target.y - pointer.y) * ease;
      const reach = Math.min(w, h) * 0.3;
      for (const n of notes) {
        const dx = n.x - pointer.x;
        const dy = n.y - pointer.y;
        const d = Math.hypot(dx, dy) || 1;
        const near = quiet ? 0 : Math.max(0, 1 - d / reach);
        n.lit += (near - n.lit) * Math.min(1, 0.12 * k);
        // drift down-right; the pointer blows them away
        const push = near * near * 1.6;
        n.x += (n.vx + (dx / d) * push) * k;
        n.y += (n.vy + (dy / d) * push) * k;
        // paper flutter; near the pointer it slows and settles facing you
        n.ph += n.sp * k * (1 - n.lit * 0.85);
        if (n.lit > 0.2) n.ph += (Math.round(n.ph / Math.PI) * Math.PI - n.ph) * 0.08 * n.lit * k;
        n.rot = n.tilt + Math.sin(t * n.rock + n.rph) * 0.22;
        if (n.x > w + 50) n.x = -50;
        else if (n.x < -50) n.x = w + 50;
        if (n.y > h + 40) n.y = -40;
        else if (n.y < -40) n.y = h + 40;
      }
    };

    const place = (n) => {
      const lv = n.lit > 0.06 ? Math.min(LEVELS, 1 + Math.floor(n.lit * LEVELS)) : 0;
      const calm = calmAt(n.x, n.y);
      const flip = Math.max(0.08, Math.abs(Math.cos(n.ph)));
      const c = Math.cos(n.rot) * n.s;
      const s = Math.sin(n.rot) * n.s;
      // translate · rotate · scale(s, s·flip), all in one transform
      ctx.setTransform(dpr * c, dpr * s, -dpr * s * flip, dpr * c * flip, dpr * n.x, dpr * n.y);
      // under text and cards the note cross-fades into its blurred copy
      if (calm < 0.98) {
        ctx.globalAlpha = 1 - calm;
        ctx.drawImage(sprites[n.v][lv], BOX_X, BOX_Y, BOX_W, BOX_H);
      }
      if (calm > 0.02) {
        ctx.globalAlpha = calm;
        ctx.drawImage(soft[n.v][lv], BOX_X, BOX_Y, BOX_W, BOX_H);
      }
      ctx.globalAlpha = 1;
    };

    const draw = () => {
      t += k;
      if (!still) step();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      // idle notes first, lit ones on top
      for (const n of notes) if (n.lit <= 0.06) place(n);
      for (const n of notes) if (n.lit > 0.06) place(n);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    };

    const loop = (now = performance.now()) => {
      if (lastTime && now - lastTime < MIN_GAP - 1) {
        frame = requestAnimationFrame(loop);
        return;
      }
      k = lastTime ? Math.min(3, Math.max(0.5, (now - lastTime) / 16.7)) : 1;
      lastTime = now;
      draw();
      frame = !still && visible && ready && !document.hidden ? requestAnimationFrame(loop) : 0;
    };
    const restart = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      lastTime = 0;
      if (visible && ready && !document.hidden) loop();
    };
    const start = () => {
      ready = true;
      measureZones(); // the entrance animations have settled by now
      canvas.style.opacity = "1";
      restart();
    };
    const whenIdle = () => {
      idleId = "requestIdleCallback" in window ? window.requestIdleCallback(start, { timeout: 1500 }) : window.setTimeout(start, 300);
    };
    if (document.readyState === "complete") whenIdle();
    else window.addEventListener("load", whenIdle, { once: true });

    resize();
    k = 0;
    draw();
    k = 1;
    const ro = new ResizeObserver(() => {
      resize();
      if (!frame) {
        k = 0;
        draw();
        k = 1;
      }
    });
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      restart();
    });
    io.observe(canvas);

    let rectQueued = false;
    const onScroll = () => {
      if (rectQueued) return;
      rectQueued = true;
      requestAnimationFrame(() => {
        rect = canvas.getBoundingClientRect();
        rectQueued = false;
      });
    };
    const setFrom = (x, y) => {
      target.x = x - rect.left;
      target.y = y - rect.top;
      lastReal = performance.now();
    };
    const onPointer = (e) => setFrom(e.clientX, e.clientY);
    const onTouch = (e) => e.touches[0] && setFrom(e.touches[0].clientX, e.touches[0].clientY);
    window.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener("pointerdown", onPointer, { passive: true });
    window.addEventListener("touchstart", onTouch, { passive: true });
    window.addEventListener("touchmove", onTouch, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", restart);
    return () => {
      cancelAnimationFrame(frame);
      if ("cancelIdleCallback" in window) window.cancelIdleCallback(idleId);
      window.clearTimeout(idleId);
      window.removeEventListener("load", whenIdle);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("touchstart", onTouch);
      window.removeEventListener("touchmove", onTouch);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", restart);
    };
  }, [theme, quiet]);

  // Hidden until the motion starts, then a soft fade in.
  return <canvas ref={ref} className={className} style={{ opacity: 0, transition: "opacity 900ms ease" }} aria-hidden />;
}
