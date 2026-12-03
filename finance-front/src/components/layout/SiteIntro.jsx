import { useEffect, useState } from "react";
import { BrandMark, BrandSignature, BrandWord } from "./Brand";
import "./site-intro.css";

/**
 * Opening of the app, ported from the landing page (../landing-page/app/components/site-intro.js):
 * the logo spins in, "Cacau" is typed, the <bycauazin/> signature appears and the curtain lifts.
 * Runs only when the inline script in index.html set data-intro="on" (once per browser session,
 * never with prefers-reduced-motion; ?intro in the address forces it). A click or any key skips.
 * Always dark (charcoal, olive glow, cacau wordmark, green caret), whatever the page theme.
 */
export const INTRO_KEY = "cacau-intro";

// Each frame reveals one more letter of the wordmark.
const LETTER_TIMES = [760, 870, 980, 1090, 1200];
const TYPE_AT = 620; // the logo moves up and the typing line appears
const DONE_AT = 1500; // word complete: the signature comes in
const LIFT_AT = 2500; // the curtain starts to lift (waits for the page load if it has not finished)
const LIFT_MS = 900; // same as the transition of .intro[data-phase="lift"]

export function SiteIntro() {
  const [phase, setPhase] = useState("logo");
  const [letterCount, setLetterCount] = useState(0);
  const [gone, setGone] = useState(() => document.documentElement.getAttribute("data-intro") !== "on");

  useEffect(() => {
    const root = document.documentElement;
    if (root.getAttribute("data-intro") !== "on") return undefined;

    const timers = [];
    const at = (ms, fn) => timers.push(setTimeout(fn, ms));
    let lifted = false;

    const lift = () => {
      if (lifted) return;
      lifted = true;
      timers.forEach(clearTimeout);
      setLetterCount(LETTER_TIMES.length);
      setPhase("lift");
      try {
        sessionStorage.setItem(INTRO_KEY, "1");
      } catch {
        /* private mode: the intro may play again, that's all */
      }
      root.setAttribute("data-intro", "reveal");
      setTimeout(() => {
        root.removeAttribute("data-intro");
        setGone(true);
      }, LIFT_MS + 60);
    };

    at(TYPE_AT, () => setPhase("type"));
    LETTER_TIMES.forEach((ms, index) => at(ms, () => setLetterCount(index + 1)));
    at(DONE_AT, () => setPhase("done"));
    at(LIFT_AT, () => {
      if (document.readyState === "complete") lift();
      else window.addEventListener("load", lift, { once: true });
    });

    const skip = (event) => {
      if (event.type === "keydown" && ["Shift", "Control", "Alt", "Meta"].includes(event.key)) return;
      lift();
    };
    window.addEventListener("pointerdown", skip);
    window.addEventListener("keydown", skip);
    return () => {
      timers.forEach(clearTimeout);
      window.removeEventListener("load", lift);
      window.removeEventListener("pointerdown", skip);
      window.removeEventListener("keydown", skip);
    };
  }, []);

  if (gone) return null;

  return (
    <div className="intro" data-phase={phase} aria-hidden="true">
      <span className="intro-corner">~/cacau</span>
      <div className="intro-stack">
        <div className="intro-mark-wrap">
          <BrandMark onBrand className="intro-mark h-[132px]" />
        </div>
        <p className="intro-word">
          <BrandWord onBrand className="intro-name" letterCount={letterCount} />
          <span className="intro-caret" />
        </p>
        <p className="intro-tagline">
          <BrandSignature />
        </p>
      </div>
      <span className="intro-hint">clique para pular</span>
      <span className="intro-progress" />
    </div>
  );
}
