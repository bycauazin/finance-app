import { useEffect, useRef } from "react";

// Node colors: lime (the accent) leads, teal and sky add variety, the rest is creme.
const PALETTE = [
  { rgb: "244,237,224", share: 0 }, // 0 = creme (everything not picked below)
  { rgb: "200,242,90", share: 0.2 }, // lime
  { rgb: "60,201,176", share: 0.1 }, // teal
  { rgb: "90,180,240", share: 0.07 }, // sky
];
const LIME = 1;
const BUCKETS = 6; // line opacities are grouped in a few steps so each group is ONE stroke call

function pickColor() {
  let r = Math.random();
  for (let i = 1; i < PALETTE.length; i++) {
    if (r < PALETTE[i].share) return i;
    r -= PALETTE[i].share;
  }
  return 0;
}

/** A soft round glow drawn once on a small canvas, then stamped with drawImage (much cheaper than gradients/arcs per frame). */
function makeGlow(rgb, size, alpha) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, `rgba(${rgb},${alpha})`);
  grad.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

/**
 * A "neural network" of points that link when they get close. Colored nodes
 * glow softly; the pointer (mouse or finger) pulls nearby points a little and
 * links to them, with no glow: the movement is the effect. With no pointer for
 * a while (on a phone, for example) a ghost pointer drifts on its own.
 *
 * Performance: squared distances (no sqrt in the pair loop), lines batched
 * by color and opacity step (~20 strokes per frame instead of hundreds),
 * node glows pre-rendered as sprites, the canvas position cached (no layout read
 * on every mouse move), resolution capped at 1.5×, and the loop stops when
 * the canvas is off-screen or the tab is hidden. The motion only starts once
 * the page has finished loading and the browser is idle (it fades in), moves
 * by elapsed time (a late frame does not stutter), and drops points by itself
 * on a slow device. The pointer is read from the whole window, so it also
 * works when the canvas sits behind other content (sign-in screens).
 */
export function NeuralField({ className, density = 0.00009 }) {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d", { alpha: true });
    if (!ctx) return undefined;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const target = { x: -9999, y: -9999 };
    const pointer = { x: -9999, y: -9999 };
    let lastReal = -1e9;
    let nodes = [];
    let w = 0;
    let h = 0;
    let frame = 0;
    let visible = false;
    let t = 0;
    let k = 1; // elapsed time in "60 fps frames" (1 = 16.7 ms)
    let lastTime = 0;
    let ready = false; // set once the page is loaded and the browser is idle
    let slowFrames = 0;
    let idleId = 0;
    let rect = canvas.getBoundingClientRect();

    const link = Math.min(140, Math.max(110, window.innerWidth / 10));
    const link2 = link * link;
    const reach = link * 1.5;
    const reach2 = reach * reach;
    const glows = PALETTE.map((p) => makeGlow(p.rgb, 32, 0.28));
    // one list of segments per (color, opacity step); reused every frame
    const lineBuckets = PALETTE.map(() => Array.from({ length: BUCKETS }, () => []));
    const pointerBuckets = PALETTE.map(() => Array.from({ length: BUCKETS }, () => []));

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      rect = canvas.getBoundingClientRect();
      const count = Math.max(28, Math.min(90, Math.round(w * h * density)));
      nodes = Array.from({ length: count }, () => {
        const color = pickColor();
        return {
          x: Math.random() * w,
          y: Math.random() * h,
          vx: (Math.random() - 0.5) * 0.28,
          vy: (Math.random() - 0.5) * 0.28,
          r: Math.random() * 1.2 + (color ? 1.3 : 0.9),
          color,
          phase: Math.random() * Math.PI * 2,
        };
      });
    };

    const strokeBuckets = (buckets, maxAlpha, width) => {
      ctx.lineWidth = width;
      for (let c = 0; c < buckets.length; c++) {
        for (let b = 0; b < BUCKETS; b++) {
          const segs = buckets[c][b];
          if (!segs.length) continue;
          ctx.strokeStyle = `rgba(${PALETTE[c].rgb},${(((b + 1) / BUCKETS) * maxAlpha[c]).toFixed(3)})`;
          ctx.beginPath();
          for (let i = 0; i < segs.length; i += 4) {
            ctx.moveTo(segs[i], segs[i + 1]);
            ctx.lineTo(segs[i + 2], segs[i + 3]);
          }
          ctx.stroke();
          segs.length = 0;
        }
      }
    };

    const draw = () => {
      t += k;
      ctx.clearRect(0, 0, w, h);

      // Ghost pointer when nobody moved for 2.5 s: a slow figure-eight.
      if (!still && performance.now() - lastReal > 2500) {
        target.x = w * (0.62 + 0.3 * Math.sin(t / 260));
        target.y = h * (0.5 + 0.32 * Math.sin(t / 170));
      }
      if (Math.abs(target.x - pointer.x) > w) {
        pointer.x = target.x;
        pointer.y = target.y;
      } else {
        const ease = 1 - Math.pow(0.88, k);
        pointer.x += (target.x - pointer.x) * ease;
        pointer.y += (target.y - pointer.y) * ease;
      }
      const px = pointer.x;
      const py = pointer.y;
      const hasPointer = px > -1000;

      if (!still) {
        for (const n of nodes) {
          const dx = px - n.x;
          const dy = py - n.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < reach2 && d2 > 400) {
            const inv = (0.12 * k) / Math.sqrt(d2);
            n.x += dx * inv;
            n.y += dy * inv;
          }
          n.x += n.vx * k;
          n.y += n.vy * k;
          if (n.x < -20) n.x = w + 20;
          else if (n.x > w + 20) n.x = -20;
          if (n.y < -20) n.y = h + 20;
          else if (n.y > h + 20) n.y = -20;
        }
      }

      // Collect segments into buckets (no drawing inside the pair loop).
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = a.x - b.x;
          if (dx > link || dx < -link) continue;
          const dy = a.y - b.y;
          if (dy > link || dy < -link) continue;
          const d2 = dx * dx + dy * dy;
          if (d2 >= link2) continue;
          const step = Math.min(BUCKETS - 1, Math.floor((1 - d2 / link2) * BUCKETS));
          lineBuckets[a.color || b.color][step].push(a.x, a.y, b.x, b.y);
        }
        if (hasPointer) {
          const dx = a.x - px;
          const dy = a.y - py;
          const d2 = dx * dx + dy * dy;
          if (d2 < reach2) {
            const step = Math.min(BUCKETS - 1, Math.floor((1 - d2 / reach2) * BUCKETS));
            pointerBuckets[a.color || LIME][step].push(a.x, a.y, px, py);
          }
        }
      }
      strokeBuckets(lineBuckets, [0.14, 0.32, 0.32, 0.32], 1);
      // lines to the pointer: just a little stronger than the rest (movement does the effect, no glow)
      strokeBuckets(pointerBuckets, [0.24, 0.24, 0.24, 0.24], 1);

      // Nodes: glow sprites for colored ones, then all cores in one path per color.
      for (const n of nodes) {
        if (!n.color) continue;
        const pulse = 1 + 0.15 * Math.sin(t / 30 + n.phase);
        const s = n.r * pulse * 6;
        ctx.drawImage(glows[n.color], n.x - s / 2, n.y - s / 2, s, s);
      }
      for (let c = 0; c < PALETTE.length; c++) {
        ctx.fillStyle = c === 0 ? "rgba(244,237,224,0.5)" : `rgba(${PALETTE[c].rgb},0.8)`;
        ctx.beginPath();
        for (const n of nodes) {
          if (n.color !== c) continue;
          ctx.moveTo(n.x + n.r, n.y);
          ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        }
        ctx.fill();
      }

    };

    const loop = (now = performance.now()) => {
      k = lastTime ? Math.min(3, Math.max(0.5, (now - lastTime) / 16.7)) : 1;
      lastTime = now;
      const began = performance.now();
      draw();
      // A slow device: if drawing keeps costing too much, use fewer points.
      if (performance.now() - began > 6) slowFrames += 1;
      else slowFrames = Math.max(0, slowFrames - 1);
      if (slowFrames > 30 && nodes.length > 24) {
        nodes.length = Math.floor(nodes.length * 0.8);
        slowFrames = 0;
      }
      frame = !still && visible && ready && !document.hidden ? requestAnimationFrame(loop) : 0;
    };
    const restart = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      lastTime = 0;
      if (visible && ready && !document.hidden) loop();
    };
    // Start only after the page finished loading and the browser is idle, then fade in.
    const start = () => {
      ready = true;
      canvas.style.opacity = "1";
      restart();
    };
    const whenIdle = () => {
      idleId = "requestIdleCallback" in window ? window.requestIdleCallback(start, { timeout: 1500 }) : window.setTimeout(start, 300);
    };
    if (document.readyState === "complete") whenIdle();
    else window.addEventListener("load", whenIdle, { once: true });

    resize();
    draw(); // first still frame right away; the loop starts when it is on screen
    const ro = new ResizeObserver(() => {
      resize();
      if (!frame) draw();
    });
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      restart();
    });
    io.observe(canvas);

    // The canvas moves on scroll: refresh the cached position then, not on every mouse move.
    let rectQueued = false;
    const onScroll = () => {
      if (rectQueued) return;
      rectQueued = true;
      requestAnimationFrame(() => {
        rect = canvas.getBoundingClientRect();
        rectQueued = false;
      });
    };
    const setFrom = (clientX, clientY) => {
      target.x = clientX - rect.left;
      target.y = clientY - rect.top;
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
  }, [density]);

  // Hidden until the motion starts, then a soft fade in (see start()).
  return <canvas ref={ref} className={className} style={{ opacity: 0, transition: "opacity 900ms ease" }} aria-hidden />;
}
