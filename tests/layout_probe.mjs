// Layout probes shared by tests/box_check.mjs and tests/deep_check.mjs. Each runs inside the page (page.evaluate).
// measureBoxes: content sticking out of its card or panel, text cut by its own box, text overlapping other text.
// measureEscapes: moved or positioned things (packets, chips, popovers) that ended up outside the diagram they belong
// to, or off the side of the page. measureText: broken output on screen ("undefined", "NaN", "[object Object]").
export function measureBoxes() {
  const out = [], sel = el => { let s = el.tagName.toLowerCase(); if (el.id) return s + "#" + el.id; const c = [...el.classList].slice(0, 2).join("."); return s + (c ? "." + c : ""); };
  const path = el => { const a = []; for (let e = el; e && e !== document.body && a.length < 3; e = e.parentElement) a.unshift(sel(e)); return a.join(" > "); };
  const warped = el => { for (let e = el; e && e !== document.body; e = e.parentElement) if (getComputedStyle(e).transform.startsWith("matrix3d")) return true; return false; };  // tilted boxes (the hero screen) overlap as rectangles but not on screen
  const folded = el => { for (let d = el.closest("details"); d; d = d.parentElement?.closest("details")) { if (!d.open) { const sm = d.querySelector(":scope > summary"); if (!(sm && sm.contains(el)) && el !== d) return true; } } return false; };
  const vis = el => { if (folded(el) || warped(el)) return false; const cs = getComputedStyle(el); return cs.display !== "none" && cs.visibility !== "hidden" && el.getClientRects().length; };
  const isBox = el => { const cs = getComputedStyle(el); return (parseFloat(cs.borderRightWidth) > 0 || (cs.backgroundColor !== "rgba(0, 0, 0, 0)" && cs.backgroundColor !== "transparent")) && !["HTML", "BODY", "MAIN"].includes(el.tagName); };
  const scrolls = el => { for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) { const o = getComputedStyle(e); if (/(auto|scroll|hidden|clip)/.test(o.overflowX)) return e; } return null; };
  // The visible area: every clipping ancestor, not just the nearest (a prompt with its own ellipsis inside a scrolled terminal).
  const clipOf = el => { let c = null; for (let e = el; e && e !== document.body; e = e.parentElement) { const o = getComputedStyle(e); if (/(auto|scroll|hidden|clip)/.test(o.overflowX) || /(auto|scroll|hidden|clip)/.test(o.overflowY)) { const r = e.getBoundingClientRect(); c = c ? { left: Math.max(c.left, r.left), right: Math.min(c.right, r.right), top: Math.max(c.top, r.top), bottom: Math.min(c.bottom, r.bottom) } : { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; } } return c; };
  const clip = (x, c) => { if (!c) return x; const l = Math.max(x.left, c.left), r = Math.min(x.right, c.right), t = Math.max(x.top, c.top), b = Math.min(x.bottom, c.bottom); return r - l > 1 && b - t > 1 ? { left: l, right: r, top: t, bottom: b, width: r - l, height: b - t } : null; };
  const stuck = el => { for (let e = el; e && e !== document.body; e = e.parentElement) if (getComputedStyle(e).position === "sticky") return e; return null; };
  const main = document.querySelector("main"); if (!main) return out;
  const all = [...main.querySelectorAll("*")].filter(e => !e.closest("svg") || e.tagName === "svg").filter(vis);
  for (const el of all) {
    const cs = getComputedStyle(el); if (cs.position === "fixed" || cs.position === "absolute" || el.closest(".sr, .sr-only")) continue;
    const r0 = el.getBoundingClientRect(); if (r0.width < 1 || r0.height < 1) continue;
    let r = { left: r0.left, right: r0.right };
    if ([...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) { const cb = clipOf(el); for (const tn of el.childNodes) { if (tn.nodeType !== 3) continue; const rg = document.createRange(); rg.selectNodeContents(tn); for (const x0 of rg.getClientRects()) { const x = clip(x0, cb); if (x && x.width > 1) { r.left = Math.min(r.left, x.left); r.right = Math.max(r.right, x.right); } } } }
    // nearest boxed ancestor
    let box = null; for (let e = el.parentElement; e && e !== main; e = e.parentElement) { if (isBox(e)) { box = e; break; } }
    if (box) {
      const sc = scrolls(el); if (!(sc && (box.contains(sc) && sc !== box ? true : false))) {
        const br = box.getBoundingClientRect(), over = Math.max(r.right - br.right, br.left - r.left);
        if (over > 1.5 && !(sc && sc === box)) out.push(`${path(el)} sticks out of ${sel(box)} by ${Math.round(over)}px`);
      }
    }
    // text cut by its own box
    if (/(hidden|clip)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 2 && cs.textOverflow !== "ellipsis" && el.tagName !== "PRE" && el.children.length === 0 && el.textContent.trim() && (() => { const rg = document.createRange(); rg.selectNodeContents(el); return rg.getBoundingClientRect().width > el.clientWidth + 2; })()) out.push(`${path(el)} text cut off (${el.scrollWidth} > ${el.clientWidth})`);
  }
  // overlapping text leaves
  const leaves = all.filter(e => !e.closest("svg") && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && getComputedStyle(e).position !== "absolute" && getComputedStyle(e).position !== "fixed");
  const rects = leaves.map(e => { const cb = clipOf(e), all = []; for (const n of e.childNodes) { if (n.nodeType !== 3 || !n.textContent.trim()) continue; const rg = document.createRange(); rg.selectNodeContents(n); all.push(...[...rg.getClientRects()].map(x => clip(x, cb)).filter(x => x && x.width > 2 && x.height > 2)); } return all; });
  for (let i = 0; i < leaves.length; i++) for (let j = i + 1; j < leaves.length; j++) {
    if (leaves[i].contains(leaves[j]) || leaves[j].contains(leaves[i])) continue;
    if (stuck(leaves[i]) !== stuck(leaves[j])) continue;  // a sticky bar floats over the page by design
    hit: for (const a of rects[i]) for (const c of rects[j]) { const w = Math.min(a.right, c.right) - Math.max(a.left, c.left), h = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top);
      if (w > 3 && h > 3) { out.push(`${path(leaves[i])} overlaps ${path(leaves[j])}`); break hit; } }
  }
  return [...new Set(out)];
}

export function measureEscapes() {
  const out = [], main = document.querySelector("main"); if (!main) return out;
  const sel = el => { let s = el.tagName.toLowerCase(); if (el.id) return s + "#" + el.id; const c = [...el.classList].slice(0, 2).join("."); return s + (c ? "." + c : ""); };
  const path = el => { const a = []; for (let e = el; e && e !== document.body && a.length < 3; e = e.parentElement) a.unshift(sel(e)); return a.join(" > "); };
  const clipped = el => { for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) { const o = getComputedStyle(e); if (/(hidden|clip)/.test(o.overflowX) && /(hidden|clip)/.test(o.overflowY)) return true; } return false; };
  const mr = main.getBoundingClientRect();
  for (const el of main.querySelectorAll("*")) {
    if (el.closest("svg") && el.tagName !== "svg") continue;
    const cs = getComputedStyle(el);
    const moved = cs.position === "absolute" || cs.position === "fixed" || (cs.transform !== "none" && !cs.transform.startsWith("matrix3d"));
    if (!moved || cs.display === "none" || cs.visibility === "hidden" || +cs.opacity === 0 || el.closest("[hidden], .sr, .sr-only")) continue;
    const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
    if (cs.position === "fixed") { if (r.right > innerWidth + 2 || r.left < -2) out.push(`${path(el)} is off the side of the screen`); continue; }
    if (clipped(el)) continue;
    if (r.left < mr.left - 4 || r.right > mr.right + 4) out.push(`${path(el)} sits outside the page column (${Math.round(r.left)}..${Math.round(r.right)})`);
    const op = el.offsetParent;
    if (op && op !== document.body && op !== main && cs.position === "absolute") {
      const o = op.getBoundingClientRect();
      const meets = Math.min(r.right, o.right) > Math.max(r.left, o.left) && Math.min(r.bottom, o.bottom) > Math.max(r.top, o.top);
      if (!meets && o.width > 0) out.push(`${path(el)} is detached from ${sel(op)} it belongs to`);
    }
  }
  return [...new Set(out)];
}

export function measureText() {
  const main = document.querySelector("main"); if (!main) return [];
  const t = main.innerText, out = [];
  for (const [re, name] of [[/\bundefined\b/, "undefined"], [/\bNaN\b/, "NaN"], [/\[object Object\]/, "[object Object]"], [/(?<!\/dev\/|for |a |is |to |the )\bnull\b(?! (byte|session|route|pointer|cipher|hypothesis|value|before))/, "null"], [/\$\{/, "${"]])
    if (re.test(t)) { const i = t.search(re); out.push(`shows "${name}": …${t.slice(Math.max(0, i - 40), i + 30).replace(/\s+/g, " ")}…`); }
  return out;
}

// measureSpacing (23 Dec): what the owner saw on the ports stop, and the other checks can't: two boxes with no gap between them
// (or text hard against a box), a dropdown whose chosen words are cut off, a command's columns wrapped into a jumble, and a
// command shown in capitals (Linux commands are case-sensitive, so SS -TLNP is wrong to copy).
export function measureSpacing() {
  const out = [], main = document.querySelector("main"); if (!main) return out;
  const sel = el => { let s = el.tagName.toLowerCase(); if (el.id) return s + "#" + el.id; const c = [...el.classList].slice(0, 2).join("."); return s + (c ? "." + c : ""); };
  const path = el => { const a = []; for (let e = el; e && e !== document.body && a.length < 3; e = e.parentElement) a.unshift(sel(e)); return a.join(" > "); };
  const css = new Map(), cs = e => { let c = css.get(e); if (!c) css.set(e, c = getComputedStyle(e)); return c; };
  const clear = c => c === "transparent" || /,\s*0\)$/.test(c);
  const shown = el => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  // Floating things (tooltips, Patch, sticky bars) sit over the page by design; scrolled-away things aren't on show.
  const placed = el => { const r = el.getBoundingClientRect(); for (let e = el; e && e !== main; e = e.parentElement) { const c = cs(e); if (/absolute|fixed|sticky/.test(c.position) || c.transform !== "none") return false;
    if (e !== el && /(auto|scroll|hidden|clip)/.test(c.overflowX + c.overflowY)) { const b = e.getBoundingClientRect(); if (r.top < b.top - 1 || r.bottom > b.bottom + 1 || r.left < b.left - 1 || r.right > b.right + 1) return false; } } return true; };
  const all = [...main.querySelectorAll("*")].filter(e => !(e.closest("svg") && e.tagName !== "svg") && !e.closest(".sr, .sr-only, [hidden]") && shown(e));
  const edge = (el, s) => { const c = cs(el); return (parseFloat(c[`border${s}Width`]) > 0 && c[`border${s}Style`] !== "none" && !clear(c[`border${s}Color`])) || !clear(c.backgroundColor) || c.backgroundImage !== "none"; };
  const round = (el, a, b) => { const c = cs(el); return Math.max(parseFloat(c[`border${a}Radius`]) || 0, parseFloat(c[`border${b}Radius`]) || 0) >= 3; };
  // Not boxes: a word underlined or marked in a sentence, and rows of one log or list, which join by design.
  const boxes = all.filter(e => !/^(TR|TD|TH|THEAD|TBODY|TABLE|MARK|CODE|KBD|OPTION|I|EM)$/.test(e.tagName) && !e.matches(".term, .lr-row, .pt-evbtn") && !/^inline$/.test(cs(e).display) && ["Top", "Bottom", "Left", "Right"].filter(s => edge(e, s)).length >= 3).map(e => ({ e, r: e.getBoundingClientRect() })).filter(x => x.r.width > 14 && x.r.height > 14 && placed(x.e));
  const far = (a, b) => a.e.contains(b.e) || b.e.contains(a.e);
  for (const a of boxes) for (const b of boxes) {
    if (a === b || far(a, b)) continue;
    const dy = b.r.top - a.r.bottom, dx = b.r.left - a.r.right, wide = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), tall = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    // Rows that are meant to join have square corners where they meet.
    if (dy > -2 && dy < 4 && wide > 20 && round(a.e, "BottomLeft", "BottomRight") && round(b.e, "TopLeft", "TopRight")) out.push(`boxes touch: ${path(a.e)} / ${path(b.e)} (${dy.toFixed(1)}px)`);
    if (dx > -2 && dx < 4 && tall > 12 && round(a.e, "TopRight", "BottomRight") && round(b.e, "TopLeft", "BottomLeft")) out.push(`boxes touch sideways: ${path(a.e)} / ${path(b.e)} (${dx.toFixed(1)}px)`);
  }
  const texts = all.filter(e => e.tagName !== "OPTION" && !e.closest("svg, select, textarea") && [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()));
  for (const e of texts) {
    if (!placed(e)) continue; if (e.closest("legend")) continue; const rs = []; for (const n of e.childNodes) if (n.nodeType === 3 && n.data.trim()) { const g = document.createRange(); g.selectNodeContents(n); rs.push(...g.getClientRects()); }
    const label = !!e.closest("label, legend, dt, .eyebrow"), own = cs(e).overflowY !== "visible" ? e.getBoundingClientRect() : null;  // a label may sit close above its own box
    for (const b of boxes) { if (b.e.contains(e) || e.contains(b.e) || !round(b.e, "TopLeft", "BottomLeft")) continue;
      for (const r of rs) { if (own && (r.top < own.top || r.bottom > own.bottom)) continue; if (Math.min(r.right, b.r.right) - Math.max(r.left, b.r.left) < 12) continue; const up = r.top - b.r.bottom, dn = b.r.top - r.bottom;
        if ((up > -3 && up < 4.5) || (dn > -3 && dn < 3 && !label)) { out.push(`text against a box: ${path(e)} "${e.textContent.trim().slice(0, 24)}" / ${path(b.e)}`); break; } } }
    if (cs(e).textTransform === "uppercase") { const t = e.textContent.trim().replace(/\s+/g, " "); if (/(^|[\s(])--?[a-z]/.test(t) || /\w\.(conf|log|sh|py|json|html|js|txt|csv)\b/.test(t) || /^(ss|nc|ls|grep|awk|chmod|ipconfig|nslookup|tracert|ping|dig|curl|netstat|nmap|openssl|traceroute) \S+$/.test(t)) out.push(`command in capitals: ${path(e)} "${t.slice(0, 50)}"`); }
  }
  // A word split between letters because its box is too narrow ("Reconnaissanc / e"). Addresses and code may break anywhere.
  for (const e of texts) {
    if (e.getBoundingClientRect().width > 260 || /mono/i.test(cs(e).fontFamily) || e.closest("pre, code, .mono")) continue;
    for (const n of e.childNodes) { if (n.nodeType !== 3) continue; for (const m of n.data.matchAll(/(?<![\w./@-])[A-Za-z]{5,}(?![\w/@-]|\.\w)/g)) { const g = document.createRange(); g.setStart(n, m.index); g.setEnd(n, m.index + m[0].length);
      const tops = [...g.getClientRects()].filter(r => r.width > 0).map(r => r.top); if (tops.length && Math.max(...tops) - Math.min(...tops) > 6) out.push(`word broken: ${path(e)} "${m[0]}"`); } }
  }
  const pen = document.createElement("canvas").getContext("2d");
  for (const s of all.filter(e => e.tagName === "SELECT" && !e.multiple && e.selectedOptions[0])) {
    const c = cs(s); pen.font = `${c.fontWeight} ${c.fontSize} ${c.fontFamily}`; const need = pen.measureText(s.selectedOptions[0].text).width, room = s.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight) - (c.appearance === "none" ? 0 : 18);
    if (need > room + 1 && !s.nextElementSibling?.classList.contains("sel-full")) out.push(`dropdown cut off: ${path(s)} "${s.selectedOptions[0].text.slice(0, 40)}" needs ${Math.round(need)}px, has ${Math.round(room)}px`);
  }
  for (const e of all.filter(e => /^pre/.test(cs(e).whiteSpace) && cs(e).whiteSpace !== "pre" && /mono/i.test(cs(e).fontFamily) && /\S {2,}\S.*\n[^]*\S {2,}\S/.test(e.textContent) && ![...e.children].some(c => cs(c).display !== "inline"))) {
    const lh = parseFloat(cs(e).lineHeight) || parseFloat(cs(e).fontSize) * 1.5, rows = (e.scrollHeight - parseFloat(cs(e).paddingTop) - parseFloat(cs(e).paddingBottom)) / lh, lines = e.textContent.replace(/\n$/, "").split("\n").length;
    if (rows > lines + 0.6) out.push(`columns wrap: ${path(e)} ${lines} lines drawn as ${Math.round(rows)}`);
  }
  return [...new Set(out)];
}
