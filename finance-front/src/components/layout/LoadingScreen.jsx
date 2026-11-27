/**
 * Full-screen loading: the logo inside a turning green ring and three seeds
 * that sprout in turn. Same markup as the static copy in index.html (shown
 * before the bundle runs), whose <style> holds the .boot-* rules.
 */
export function LoadingScreen({ label = "Carregando o Cacau…" }) {
  return (
    <div className="boot" role="status">
      <div className="boot-stack">
        <div className="boot-ring">
          <svg viewBox="0 0 124 124" aria-hidden="true">
            <circle className="boot-track" cx="62" cy="62" r="52" fill="none" strokeWidth="3" />
            <circle className="boot-arc" cx="62" cy="62" r="52" fill="none" strokeWidth="3" strokeLinecap="round" />
          </svg>
          <img className="boot-logo is-light" src="/logo-sticker-light.svg?v=6" alt="" width={30} height={64} />
          <img className="boot-logo is-dark" src="/logo-sticker.svg?v=6" alt="" width={30} height={64} />
        </div>
        <div className="boot-seeds" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <span className="boot-sr">{label}</span>
      </div>
    </div>
  );
}
