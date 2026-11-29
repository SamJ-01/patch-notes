// Data moving along wires (29 Nov, the owner: "more animations ... data travelling through wires").
// One small helper any diagram can use: give it an SVG <path> (the wire) and some SVG elements (bits, packets,
// frames), and it moves them along the wire one after another, frame by frame. Frame by frame because an
// <animateMotion> added after the page loads starts "in the past" in Safari and jumps to its end.
// Pure timing (ease, streamPos, streamLength) is tested in tests/wire.test.mjs; stream() draws.

export const ease = t => t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
export const reducedMotion = () => !!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// How far along the wire item i is at time t (ms): null before it sets off, 0..1 on the way, 1 once it has arrived.
// Items leave `gap` ms apart and each takes `ms` to cross.
export function streamPos(i, t, { ms = 900, gap = 160 } = {}) {
  const k = (t - i * gap) / ms;
  return k < 0 ? null : Math.min(1, k);
}
// How long a stream of n items takes from the first leaving to the last arriving.
export const streamLength = (n, { ms = 900, gap = 160 } = {}) => n ? (n - 1) * gap + ms : 0;

// Move each element along the path, in order. onArrive(i) fires as each one reaches the far end, and the element is
// removed unless keep is set. With reduced motion the items appear at the far end one at a time, no travel.
// Resolves when the last item arrives, or early if the wire leaves the page (the learner moved on).
export function stream(path, els, { ms = 900, gap = 160, onArrive = () => {}, keep = false, reduced = reducedMotion() } = {}) {
  return new Promise(resolve => {
    if (!els.length) return resolve();
    const len = path.getTotalLength(), arrived = new Set();
    const place = (el, k) => { const p = path.getPointAtLength(len * k); el.setAttribute("transform", `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`); };
    const arrive = i => { if (arrived.has(i)) return; arrived.add(i); onArrive(i); if (!keep) els[i].remove(); };
    if (reduced) {
      let i = 0;
      const next = () => {
        if (!path.isConnected) return resolve();
        if (i >= els.length) return resolve();
        place(els[i], 1); els[i].style.opacity = 1; arrive(i); i++;
        setTimeout(next, Math.min(gap, 120));
      };
      els.forEach(el => { el.style.opacity = 0; });
      return next();
    }
    els.forEach(el => { el.style.opacity = 0; });
    let t0 = null;
    const frame = now => {
      if (!path.isConnected) return resolve();
      t0 ??= now; const t = now - t0;
      els.forEach((el, i) => {
        if (arrived.has(i)) return;
        const k = streamPos(i, t, { ms, gap });
        if (k === null) return;
        el.style.opacity = 1; place(el, ease(k));
        if (k >= 1) arrive(i);
      });
      if (arrived.size === els.length) return resolve();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
}
