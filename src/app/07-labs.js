/* LABS */
const LAB = Object.fromEntries(DATA.labs.map(l => [l.id, l]));
/* ---------- card scenes: small illustrations built from the device library ---------- */
const GLYPH = {  // extras drawn next to devices, centred on (0,0)
  mail: '<rect x="-12" y="-8" width="24" height="16" rx="2"/><path d="M-11-7l11 8 11-8"/>',
  lock: '<rect x="-8" y="-2" width="16" height="12" rx="2"/><path d="M-5-2v-4a5 5 0 0 1 10 0v4"/>',
  bug: '<ellipse cx="0" cy="2" rx="6" ry="8"/><path d="M0-6v16M-6 0h-5M6 0h5M-6 6l-5 3M6 6l5 3M-5-4l-4-4M5-4l4-4"/>',
  shield: '<path d="M0-11l9 4v6c0 6-4 10-9 12c-5-2-9-6-9-12v-6z"/><path d="M-4 0l3 3 5-6"/>',
  key: '<circle cx="-5" cy="0" r="5"/><path d="M0 0h11M7 0v4M10 0v3"/>',
  search: '<circle cx="-3" cy="-3" r="7"/><path d="M2 2l8 8"/>',
  alert: '<path d="M0-10l11 19h-22z"/><path d="M0-3v5M0 6v.5"/>',
  chip: '<rect x="-8" y="-8" width="16" height="16" rx="2"/><path d="M-4-12v4M0-12v4M4-12v4M-4 8v4M0 8v4M4 8v4M-12-4h4M-12 0h4M-12 4h4M8-4h4M8 0h4M8 4h4"/>',
  eye: '<path d="M-12 0c4-7 20-7 24 0c-4 7-20 7-24 0z"/><circle cx="0" cy="0" r="3.5"/>',
  gauge: '<path d="M-14 6a14 14 0 1 1 28 0"/><path class="needle" d="M0 6l-9-7"/><circle cx="0" cy="6" r="2"/>',
  users: '<circle cx="-5" cy="-4" r="4.5"/><circle cx="6" cy="-3" r="3.5"/><path d="M-13 10a8 8 0 0 1 16 0M2 10a6 6 0 0 1 11-3"/>',
  doc: '<path d="M-8-11h10l6 6v16h-16z"/><path d="M2-11v6h6M-4 1h8M-4 5h8M-4-3h3"/>',
  clock: '<circle cx="0" cy="0" r="11"/><path d="M0-6v6l4 3"/>',
  coin: '<circle cx="0" cy="0" r="11"/><path d="M3-5c-1-2-7-2-7 1s7 2 7 5-6 3-7 1M0-8v16"/>',
  globe: '<circle cx="0" cy="0" r="11"/><path d="M-11 0h22M0-11c-5 6-5 16 0 22c5-6 5-16 0-22"/>',
  link: '<path d="M-2 3l5-5M-4-1l-3 3a4 4 0 0 0 6 6l3-3M4 1l3-3a4 4 0 0 0-6-6l-3 3"/>',
  cycle: '<path d="M9-4a10 10 0 1 0 1 7"/><path d="M10-10v6h-6"/>',
};
const glyph = (k, x, y, sc = 1, cls = "") => `<g class="gl ${cls}" transform="translate(${x},${y}) scale(${sc})">${GLYPH[k]}</g>`;
// A small key-idea icon: a device drawing when one fits the name, else a glyph (shield as the fallback). Used by
// lesson key cards and lab primers. Restored here: the "list" redesign dropped it from 06-learn, but 07-labs'
// primer rendering still calls it, which crashed every lab with a primer (ReferenceError: keyIcon is not defined).
const keyIcon = k => `<svg class="key-ic" viewBox="-22 -18 44 36" aria-hidden="true">${HW[k] ? hw(k, 0, 0, 0.62) : `<g class="gl">${GLYPH[k] || GLYPH.shield}</g>`}</svg>`;
const ctag = (t, x, y, cls = "") => `<g class="ctag ${cls}" transform="translate(${x},${y})"><rect x="${-(t.length * 3.1 + 7)}" y="-8.5" width="${t.length * 6.2 + 14}" height="17" rx="8.5"/><text y="3.2" text-anchor="middle">${esc(t)}</text></g>`;
// A terminal window; hovering the card types the command again (the clip rect grows like a cursor).
let termN = 0;
const termArt = () => { const id = `cterm-clip-${++termN}`; return `<defs><clipPath id="${id}"><rect x="36" y="28" width="128" height="12"><animate attributeName="width" begin="indefinite" dur="1.1s" values="0;128" fill="freeze" calcMode="discrete" keyTimes="0;1"/></rect></clipPath></defs>
  <rect class="cterm" x="30" y="10" width="140" height="68" rx="6"/><path class="cterm-bar" d="M30 22h140"/><circle class="cdot" cx="39" cy="16" r="2"/><circle class="cdot" cx="46" cy="16" r="2"/><circle class="cdot" cx="53" cy="16" r="2"/>
  <text class="cterm-t" x="40" y="37" clip-path="url(#${id})">$ grep Failed auth.log</text><text class="cterm-t dim" x="40" y="51">3× 203.0.113.45</text><text class="cterm-t" x="40" y="66">$ <tspan class="blink">▌</tspan></text>`; };
const OSI_ART = [0, 1, 2, 3, 4, 5, 6].map(k => `<rect class="cosi" x="74" y="${14 + k * 8.6}" width="52" height="6" rx="1.5" style="fill:${["var(--critical)", "var(--high)", "var(--brand)", "var(--good)", "var(--sun)", "var(--likely)", "var(--exploited)"][k]}"/>`).join("");
// d: devices [kind, x, y, scale], g: glyphs, l: links [x1, y1, x2, y2, air?], t: tags, p: packet paths, tone: packet colour
const SCENE = {
  hashing: { d: [["laptop", 40, 52, 0.5]], g: [["key", 160, 50, 1.4]], l: [[60, 52, 140, 50]], t: [["a1f3…9c", 100, 26], ["sha256", 100, 80]], p: ["M40 52L160 50"] },
  permissions: { d: [["server", 100, 46, 0.62]], t: [["-rw-r-----", 100, 16], ["alice ✓  dave ✗", 100, 84]] },
  "network-builder": { d: [["switch", 100, 30, 0.6], ["pc", 40, 72, 0.38], ["pc", 160, 72, 0.38], ["router", 100, 76, 0.4]], l: [[88, 36, 48, 62], [112, 36, 152, 62]], raw: `<line x1="86" y1="37" x2="46" y2="63" stroke="var(--seg0)" stroke-width="3"/><line x1="114" y1="37" x2="154" y2="63" stroke="var(--seg1)" stroke-width="3"/>` },
  wireless: { d: [["ap", 100, 40, 0.8], ["laptop", 38, 78, 0.45], ["phone", 164, 78, 0.45]], g: [["lock", 146, 24, 1.1, "good"]] },
  "slow-network": { d: [["pc", 34, 56, 0.42], ["router", 100, 56, 0.5], ["server", 166, 52, 0.55]], g: [["gauge", 133, 22, 1.1, "bad"]], l: [[50, 56, 86, 56], [114, 56, 150, 54]], t: [["<1 ms", 67, 86, "good"], ["212 ms", 133, 86, "bad"]], p: ["M34 56L166 52"], tone: "bad" },
  "wifi-survey": { d: [["ap", 62, 46, 0.7], ["ap", 140, 46, 0.7]], g: [["alert", 172, 22, 1.1, "bad"]], t: [["Staff", 62, 90], ["Staff?", 140, 90, "bad"]] },
  // A+ gap labs (27 Nov): drawn until they get photos (no image credits); same device library as the rest.
  "printer-faults": { d: [["pc", 42, 56, 0.45]], g: [["doc", 120, 46, 1.5], ["alert", 164, 30, 1.0, "bad"]], l: [[58, 56, 104, 50]], t: [["drum? fuser? toner?", 112, 88]] },
  "mobile-faults": { d: [["laptop", 64, 56, 0.55], ["phone", 150, 56, 0.55]], g: [["alert", 178, 26, 1.0, "bad"], ["lock", 150, 16, 0.9, "good"]], t: [["battery · port · MDM", 104, 92]] },
  "vm-or-cloud": { d: [["server", 52, 54, 0.6], ["cloud", 150, 40, 0.6]], l: [[72, 54, 128, 44]], t: [["VM · container", 48, 92], ["IaaS · PaaS · SaaS", 150, 70]] },
  "kit-the-office": { d: [["pc", 36, 58, 0.42], ["laptop", 98, 60, 0.45], ["ap", 164, 44, 0.6]], l: [[52, 58, 82, 60], [114, 60, 150, 50]], t: [["dock · NFC · WISP", 100, 92]] },
  // Drawn scenes: the fallback for any card without a photo (threat-model still uses its drawn scene).
  risk: { g: [["gauge", 64, 42, 1.8, "bad"], ["doc", 146, 42, 1.6]], l: [[88, 42, 124, 42]], t: [["4 × 5 = 20", 64, 86, "bad"], ["owner", 146, 86]] },
  law: { g: [["lock", 62, 42, 1.8], ["doc", 140, 42, 1.6]], l: [[84, 42, 120, 42]], t: [["CMA 1990", 62, 86], ["72 h", 140, 86, "bad"]] },
  "attack-models": { d: [["attacker", 34, 50, 0.5], ["server", 166, 50, 0.56]], g: [["link", 100, 28, 1.2, "bad"]], l: [[52, 50, 148, 50]], t: [["T1566", 100, 82]], p: ["M34 50L166 50"], tone: "bad" },
  "cyber-essentials-check": { g: [["doc", 56, 42, 1.8], ["shield", 146, 42, 1.6, "good"]], l: [[78, 42, 124, 42]], t: [["5 controls", 100, 88]] },
  "risk-register": { g: [["doc", 56, 42, 1.8], ["gauge", 146, 42, 1.5, "bad"]], l: [[78, 42, 124, 42]], t: [["R1 · 20", 146, 86, "bad"]] },
  "allowed-or-not": { d: [["laptop", 40, 52, 0.5], ["server", 160, 50, 0.56]], g: [["lock", 100, 26, 1.2, "good"]], l: [[58, 52, 142, 50]], t: [["authorised?", 100, 84]] },
  "threat-model": { d: [["server", 150, 48, 0.58]], g: [["doc", 52, 44, 1.7], ["alert", 184, 20, 1, "bad"]], l: [[74, 44, 132, 48]], t: [["STRIDE", 100, 88]] },
  "asset-register": { d: [["laptop", 52, 52, 0.55], ["server", 150, 50, 0.56]], g: [["search", 100, 26, 1.2], ["alert", 184, 20, 1, "bad"]], t: [["owner: (none)", 52, 88, "bad"], ["HR-S00", 150, 88]] },
  "soar-playbook": { g: [["doc", 52, 42, 1.7], ["clock", 100, 42, 1.3, "good"], ["mail", 150, 42, 1.4, "bad"]], l: [[74, 42, 88, 42], [112, 42, 132, 42]], t: [["3 min", 100, 86, "good"], ["1,900 deleted", 150, 86, "bad"]] },
  "recon-script": { d: [["laptop", 44, 52, 0.55]], g: [["doc", 104, 44, 1.5], ["search", 160, 44, 1.3]], l: [[64, 52, 88, 44], [120, 44, 144, 44]], t: [["seq 1 62", 104, 86]] },
  "automation-script": { d: [["laptop", 44, 52, 0.55]], g: [["doc", 104, 44, 1.5], ["clock", 160, 44, 1.3, "good"]], l: [[64, 52, 88, 44], [120, 44, 146, 44]], t: [["sleep 30", 160, 84, "good"]] },
  "physical-test": { g: [["users", 52, 44, 1.6], ["key", 104, 44, 1.4, "bad"], ["eye", 156, 44, 1.4]], t: [["125 kHz", 104, 84, "bad"]] },
  "cleanup-log": { d: [["server", 150, 46, 0.6]], g: [["doc", 56, 44, 1.6], ["cycle", 104, 44, 1.3, "good"]], l: [[72, 44, 90, 44], [118, 44, 132, 46]], t: [["4 to undo", 104, 86, "bad"]] },
  "risk-gone-wrong": { g: [["doc", 56, 44, 1.7], ["gauge", 146, 42, 1.6, "bad"]], l: [[78, 44, 124, 42]], t: [["R07 · 10 > 8", 100, 86, "bad"]] },
  "which-law-applies": { g: [["doc", 50, 44, 1.5], ["lock", 100, 44, 1.4], ["clock", 150, 44, 1.4, "bad"]], t: [["72 h", 150, 84, "bad"]] },
  "which-model-fits": { g: [["link", 40, 44, 1.3], ["search", 85, 44, 1.3], ["users", 130, 44, 1.3], ["shield", 174, 44, 1.3, "good"]], t: [["Kill Chain · ATT&CK · Diamond · STRIDE", 104, 84]] },
  "scope-roe": { g: [["doc", 62, 46, 2], ["lock", 140, 46, 1.6, "good"]], l: [[84, 46, 120, 46]], t: [["IN SCOPE", 140, 82, "good"]] },
  "nmap-read": { d: [["laptop", 40, 54, 0.55], ["server", 156, 50, 0.6]], g: [["search", 98, 30, 1.2]], l: [[60, 52, 138, 50]], t: [["22 · 80 · 443", 156, 88]], p: ["M40 54L156 50"] },
  "validate-findings": { g: [["alert", 48, 46, 1.6, "bad"], ["search", 100, 46, 1.6], ["shield", 152, 46, 1.6, "good"]], l: [[66, 46, 82, 46], [118, 46, 134, 46]], t: [["false positive?", 100, 84]] },
  intervlan: { d: [["router", 100, 14, 0.62], ["switch", 100, 50, 0.7], ["pc", 36, 82, 0.4], ["pc", 164, 82, 0.4]], l: [[100, 24, 100, 42], [84, 56, 46, 74], [116, 56, 154, 74]], g: [["lock", 140, 14, 1.1, "good"]], t: [["VLAN 10", 36, 104], ["VLAN 20", 164, 104]], p: ["M36 82L100 50L100 14L100 50L164 82"] },
  vlans: { d: [["switch", 100, 24, 0.75], ["pc", 36, 66, 0.42], ["pc", 100, 70, 0.42], ["pc", 164, 66, 0.42]], l: [[84, 30, 46, 56], [100, 32, 100, 58], [116, 30, 154, 56]], t: [["VLAN 10", 36, 94], ["20", 100, 96], ["30", 164, 94]] },
  "telnet-ssh": { d: [["laptop", 36, 50, 0.5], ["server", 166, 50, 0.56], ["attacker", 100, 20, 0.0001]], g: [["eye", 100, 24, 0.9, "bad"]], l: [[52, 50, 150, 50]], t: [["admin / ••••", 100, 78, "bad"]], p: ["M36 50L166 50"], tone: "bad" },
  "cia-triad": { g: [["shield", 100, 44, 2.1, "good"]], t: [["C · I · A", 100, 76]] },
  "frameworks": { d: [["server", 150, 46, 0.5]], g: [["shield", 52, 44, 1.5, "good"], ["search", 100, 60, 0.7]], l: [[70, 46, 134, 46]], t: [["NIST CSF", 100, 18]], p: ["M52 44L150 46"], tone: "good" },
  "cable-wiring": { raw: `${[0,1,2,3,4,5,6,7].map(k=>`<rect x="${64+k*9}" y="30" width="6" height="34" rx="1.5" style="fill:${["#E8820C","#E8820C","#2F9E44","#1971C2","#1971C2","#2F9E44","#8B5A2B","#8B5A2B"][k]}"/>`).join("")}<rect x="58" y="24" width="84" height="44" rx="4" fill="none" stroke="var(--dg-strong)" stroke-width="2"/>` },
  "tcp-handshake": { d: [["laptop", 34, 44, 0.5], ["server", 166, 46, 0.56], ["attacker", 34, 70, 0.0001]], l: [[50, 44, 150, 46]], t: [["SYN →", 92, 20], ["← SYN-ACK", 92, 70, "good"]], p: ["M34 44L166 46", "M166 46L34 44"] },
  "net-detective": { d: [["pc", 32, 46, 0.5], ["router", 100, 44, 0.5], ["cloud", 170, 44, 0.5]], g: [["search", 134, 66, 0.7]], l: [[48, 46, 84, 44], [118, 44, 152, 44]], t: [["DNS?", 100, 18, "bad"]], p: ["M32 46L100 44L170 44"], tone: "bad" },
  "recon-basics": { d: [["laptop", 34, 48, 0.5], ["server", 128, 34, 0.42], ["server", 128, 60, 0.42]], g: [["search", 92, 46, 0.9]], l: [[50, 48, 108, 36], [50, 48, 108, 58]], t: [["in scope", 150, 18]], p: ["M34 48L128 34", "M34 48L128 60"] },
  dhcp: { d: [["pc", 38, 46, 0.58], ["switch", 100, 48, 0.55], ["server", 162, 46, 0.6]], l: [[58, 47, 82, 48], [118, 48, 150, 46]], t: [["IP?", 70, 18]], p: ["M38 46L100 48L162 46", "M162 46L100 48L38 46"] },
  "osi-model": { raw: OSI_ART, d: [["pc", 32, 46, 0.5], ["server", 170, 46, 0.55]], l: [[50, 46, 72, 46], [128, 46, 158, 46]], p: ["M32 46L100 12L100 78L170 46"] },
  topologies: { d: [["switch", 100, 46, 0.6], ["pc", 36, 20, 0.4], ["pc", 36, 70, 0.4], ["pc", 164, 20, 0.4], ["pc", 164, 70, 0.4]], l: [[48, 22, 84, 44], [48, 68, 84, 48], [152, 22, 116, 44], [152, 68, 116, 48]], p: ["M36 20L100 46L164 70"] },
  "ports-protocols": { d: [["laptop", 40, 48, 0.55], ["server", 160, 46, 0.62]], l: [[58, 50, 146, 46]], t: [[":443", 100, 20], [":22", 100, 70]], p: ["M40 48L160 46"] },
  subnetting: { raw: `<rect class="czone a" x="14" y="44" width="80" height="34" rx="6"/><rect class="czone b" x="106" y="44" width="80" height="34" rx="6"/>`, d: [["router", 100, 20, 0.52], ["pc", 38, 62, 0.36], ["pc", 72, 62, 0.36], ["pc", 128, 62, 0.36], ["pc", 162, 62, 0.36]], l: [[90, 26, 54, 44], [110, 26, 146, 44]], t: [["/26", 30, 44], [ "/26", 170, 44]], p: ["M100 22L54 44L38 62", "M100 22L146 44L162 62"] },
  "linux-terminal": { raw: termArt },
  "log-detective": { d: [["attacker", 36, 46, 0.6], ["server", 164, 46, 0.62]], l: [[52, 46, 150, 46]], t: [["ssh ×300", 100, 20, "bad"]], g: [["search", 172, 64, 0.8]], p: ["M36 46L164 46", "M36 46L164 46"], tone: "bad" },
  "header-inspector": { d: [["attacker", 34, 46, 0.58], ["laptop", 166, 48, 0.55]], g: [["mail", 100, 46, 1.1], ["search", 112, 36, 0.7]], l: [[50, 46, 86, 46], [114, 46, 148, 48]], p: ["M34 46L166 48"], tone: "bad" },
  "cvss-builder": { g: [["gauge", 100, 44, 2.3]], t: [["9.8 critical", 100, 72, "bad"]] },
  // lessons
  phishing: { d: [["attacker", 36, 46, 0.6], ["laptop", 164, 48, 0.55]], g: [["mail", 100, 46, 1.1]], l: [[52, 46, 86, 46], [114, 46, 146, 48]], p: ["M36 46L164 48"], tone: "bad" },
  ransomware: { d: [["attacker", 36, 46, 0.6], ["server", 160, 46, 0.62]], g: [["lock", 178, 30, 0.9, "bad"]], l: [[52, 46, 146, 46]], t: [["$$$", 100, 20, "bad"]], p: ["M36 46L160 46"], tone: "bad" },
  malware: { d: [["pc", 150, 46, 0.62]], g: [["bug", 54, 46, 1.4, "bad"]], l: [[70, 46, 128, 46]], p: ["M54 46L150 46"], tone: "bad" },
  "zero-day": { d: [["attacker", 36, 46, 0.6], ["server", 164, 46, 0.62]], l: [[52, 46, 150, 46]], t: [["0-day", 100, 20, "bad"]], p: ["M36 46L164 46"], tone: "bad" },
  "vuln-management": { d: [["server", 64, 46, 0.62]], g: [["shield", 140, 46, 1.6, "good"]], l: [[80, 46, 124, 46]], t: [["patched", 100, 70]], p: ["M140 46L64 46"], tone: "good" },
  "supply-chain": { d: [["server", 36, 46, 0.55], ["server", 100, 46, 0.55], ["laptop", 164, 48, 0.5]], l: [[48, 46, 88, 46], [112, 46, 148, 48]], t: [["update", 68, 20, "bad"]], p: ["M36 46L100 46L164 48"], tone: "bad" },
  "data-breach": { d: [["db", 56, 46, 0.66], ["attacker", 160, 46, 0.6]], l: [[72, 46, 144, 46]], t: [["records", 108, 20, "bad"]], p: ["M56 46L160 46", "M56 46L160 46"], tone: "bad" },
  "nation-state": { d: [["cloud", 36, 42, 0.55], ["firewall", 100, 46, 0.52], ["server", 164, 46, 0.58]], l: [[52, 44, 86, 46], [114, 46, 150, 46]], p: ["M36 42L100 46L164 46"], tone: "bad" },
  ddos: { d: [["attacker", 30, 18, 0.36], ["attacker", 30, 46, 0.36], ["attacker", 30, 74, 0.36], ["server", 164, 46, 0.62]], l: [[40, 20, 150, 44], [40, 46, 150, 46], [40, 72, 150, 48]], p: ["M30 18L164 46", "M30 46L164 46", "M30 74L164 46"], tone: "bad" },
  "ai-security": { d: [["server", 156, 46, 0.62]], g: [["chip", 56, 46, 1.5]], l: [[74, 46, 142, 46]], t: [["prompt", 104, 20, "bad"]], p: ["M56 46L156 46"], tone: "bad" },
  cloud: { d: [["cloud", 100, 28, 0.72], ["server", 56, 64, 0.42], ["server", 100, 66, 0.42], ["server", 144, 64, 0.42]], l: [[90, 40, 60, 54], [100, 40, 100, 56], [110, 40, 140, 54]], p: ["M100 28L56 64", "M100 28L144 64"] },
  identity: { d: [["phone", 54, 46, 0.6], ["laptop", 152, 48, 0.55]], g: [["key", 100, 44, 1.1, "good"]], t: [["MFA", 100, 20]], l: [[68, 46, 88, 46], [114, 46, 134, 48]], p: ["M54 46L152 48"], tone: "good" },
  "iot-ot": { d: [["ap", 100, 26, 0.6]], g: [["chip", 40, 64, 0.8], ["chip", 100, 70, 0.8], ["chip", 160, 64, 0.8]], l: [[90, 34, 48, 58, 1], [100, 36, 100, 60, 1], [110, 34, 152, 58, 1]], p: ["M100 26L40 64", "M100 26L160 64"] },
  "web-sqli": { d: [["laptop", 30, 48, 0.48], ["server", 100, 46, 0.55], ["db", 170, 46, 0.55]], l: [[46, 48, 88, 46], [112, 46, 156, 46]], t: [["' OR 1=1", 66, 20, "bad"]], p: ["M30 48L100 46L170 46"], tone: "bad" },
  "web-xss": { d: [["attacker", 32, 46, 0.52], ["server", 100, 46, 0.55], ["laptop", 168, 48, 0.48]], l: [[46, 46, 88, 46], [112, 46, 150, 48]], t: [["\x3cscript>", 100, 18, "bad"]], p: ["M32 46L100 46L168 48"], tone: "bad" },
  "web-access": { d: [["laptop", 38, 48, 0.55], ["server", 164, 46, 0.6]], g: [["lock", 100, 44, 1.2]], l: [[56, 48, 90, 46], [110, 46, 150, 46]], t: [["/admin", 100, 18, "bad"]], p: ["M38 48L164 46"], tone: "bad" },
  networking: { d: [["pc", 28, 48, 0.45], ["switch", 78, 50, 0.45], ["router", 128, 48, 0.48], ["cloud", 176, 46, 0.45]], l: [[42, 48, 64, 50], [92, 50, 114, 50], [142, 50, 164, 47]], p: ["M28 48L78 50L128 50L176 46"] },
  encryption: { d: [["laptop", 38, 48, 0.55], ["server", 164, 46, 0.6]], g: [["lock", 100, 44, 1.1, "good"]], l: [[56, 48, 90, 46], [110, 46, 150, 46]], t: [["TLS", 100, 20]], p: ["M38 48L164 46"], tone: "good" },
  linux: { raw: termArt },
  soc: { d: [["server", 40, 52, 0.5], ["pc", 100, 56, 0.5], ["laptop", 160, 56, 0.48]], g: [["eye", 100, 20, 1.3]], l: [[52, 40, 88, 26, 1], [100, 30, 100, 42, 1], [148, 40, 112, 26, 1]], t: [["alert", 160, 22, "bad"]] },
  "incident-response": { g: [["alert", 56, 46, 1.6, "bad"], ["shield", 144, 46, 1.6, "good"]], l: [[76, 46, 124, 46]], p: ["M56 46L144 46"], tone: "good" },
  osint: { d: [["cloud", 52, 46, 0.6]], g: [["search", 140, 44, 1.8]], l: [[70, 46, 120, 44, 1]], t: [["@handle", 100, 18]] },
};
SCENE["subnet-calc"] = SCENE.subnetting;
// Bits on the wire: two laptops, a cable, and a byte crossing it as ones and zeros.
// Man in the middle: a PC and the gateway, with a laptop below the line bending the traffic through itself.
// The service desk (8 Dec): drawn until their photos arrive (prompts in docs/card-shot-list.md).
SCENE["service-desk-1"] = { d: [["pc", 34, 50, 0.45], ["laptop", 166, 50, 0.5]], l: [[52, 50, 146, 50]], t: [["INC-20431 · P3", 100, 34], ["Locked out again", 100, 72, "bad"]] };
SCENE["service-desk-2"] = { d: [["laptop", 34, 50, 0.5], ["server", 166, 46, 0.5]], l: [[52, 50, 146, 48]], t: [["gpresult /r", 100, 34], ["Denied (Security)", 100, 72, "bad"]] };
SCENE["service-desk-3"] = { d: [["server", 34, 46, 0.5], ["server", 166, 46, 0.5]], l: [[52, 48, 146, 48]], t: [["MI-0098 · P2", 100, 34, "bad"], ["PRB-0412", 100, 72, "good"]] };
SCENE["man-in-the-middle"] = { d: [["pc", 34, 40, 0.42], ["router", 166, 40, 0.42], ["attacker", 100, 70, 0.4]], l: [[50, 44, 150, 44]], t: [["ARP", 100, 30, "bad"]], p: ["M50 44L100 66L150 44"] };
// SYN flood: a server with its queue of slots full, a stream of SYNs waiting at the door.
SCENE["syn-flood"] = { d: [["attacker", 32, 50, 0.42], ["server", 166, 46, 0.5]], l: [[50, 50, 146, 48]], t: [["SYN SYN SYN", 98, 38, "bad"], ["256/256", 166, 80]] };
// Talk to the API: an app and a server, a request out and JSON back.
SCENE["talk-to-the-api"] = { d: [["laptop", 34, 50, 0.5], ["server", 166, 46, 0.5]], l: [[52, 50, 146, 48]], t: [["GET /orders/5002", 100, 36], ["{ \"id\": 5002 }", 100, 70, "bad"]] };
// Three ways to root: a user, root, and three routes between them.
SCENE["three-ways-to-root"] = { d: [["pc", 34, 50, 0.45], ["server", 166, 46, 0.5]], l: [[52, 40, 146, 40], [52, 52, 146, 52], [52, 64, 146, 64]], t: [["SUID · cron · sudo", 100, 30, "bad"], ["# root", 166, 80]] };
// Peel the payload: a laptop and its encoded command, layer by layer.
SCENE["peel-the-payload"] = { d: [["laptop", 40, 52, 0.5]], g: [["doc", 120, 46, 1.4]], t: [["JABzAD0A…", 120, 24, "bad"], ["203.0.113.45", 140, 80, "good"]] };
// Write the finding: a report with a severity score.
SCENE["write-the-finding"] = { d: [["laptop", 40, 52, 0.5]], g: [["doc", 126, 46, 1.6]], t: [["6.5 Medium", 126, 82, "bad"]] };
// The attack path: a PC, a server and the cloud, with the intrusion's route between them.
SCENE["attack-path"] = { d: [["pc", 34, 56, 0.42], ["server", 100, 56, 0.45], ["cloud", 166, 36, 0.5]], l: [[48, 56, 86, 56], [114, 52, 150, 40]], t: [["T1021 → T1567", 100, 84, "bad"]] };
SCENE["bits-on-the-wire"] = { d: [["laptop", 34, 52, 0.5], ["laptop", 166, 52, 0.5]], l: [[52, 58, 148, 58]], t: [["0100 1000", 100, 44], ["H", 100, 76, "good"]] };
// The A+ Core 2 desk labs and the account lab: drawn until they get photos (no image credits, 6 Dec), so none falls back to the network picture.
Object.assign(SCENE, {
  "guard-your-account": { d: [["laptop", 44, 52, 0.52], ["phone", 160, 50, 0.5]], g: [["key", 102, 30, 1.2, "good"], ["alert", 184, 22, 0.9, "bad"]], l: [[62, 52, 146, 50]], t: [["one per site", 96, 80], ["2am?", 178, 80, "bad"]] },
  "install-or-upgrade": { d: [["pc", 50, 52, 0.55]], g: [["cycle", 118, 44, 1.4, "good"], ["chip", 168, 44, 1.2]], l: [[68, 50, 102, 44], [134, 44, 156, 44]], t: [["upgrade · reinstall", 112, 86]] },
  "windows-settings-desk": { d: [["pc", 48, 52, 0.55]], g: [["doc", 116, 44, 1.4], ["search", 166, 44, 1.3]], l: [[66, 50, 104, 44], [128, 44, 152, 44]], t: [[".pdf.exe", 116, 84, "bad"]] },
  "mac-desk": { d: [["laptop", 52, 52, 0.58]], g: [["clock", 124, 44, 1.3, "good"], ["lock", 172, 44, 1.2, "good"]], l: [[72, 52, 110, 44]], t: [["Time Machine · FileVault", 112, 86]] },
  "safe-hands": { d: [["pc", 56, 52, 0.58]], g: [["alert", 120, 40, 1.4, "bad"], ["shield", 170, 42, 1.4, "good"]], l: [[74, 50, 106, 42]], t: [["unplug · ground", 116, 84]] },
  "ticket-manner": { g: [["users", 52, 44, 1.6], ["doc", 104, 44, 1.4], ["clock", 154, 44, 1.3, "bad"]], l: [[72, 44, 90, 44], [118, 44, 140, 44]], t: [["late · angry · payroll", 104, 84]] },
});
// The decoy, supplier and evidence labs (23 Dec): drawn until they get photos.
Object.assign(SCENE, {
  "decoy-file": { d: [["server", 40, 48, 0.6], ["laptop", 164, 52, 0.52]], g: [["doc", 100, 42, 1.5, "good"]], l: [[58, 48, 84, 44], [116, 44, 148, 50]], t: [["Passwords 2026", 100, 84, "bad"]] },
  "choose-a-supplier": { g: [["doc", 44, 42, 1.4, "bad"], ["doc", 100, 42, 1.4, "good"], ["doc", 156, 42, 1.4, "bad"]], t: [["proof, then paper", 100, 84]] },
  "save-the-evidence": { d: [["laptop", 46, 52, 0.58]], g: [["clock", 112, 42, 1.4, "bad"], ["lock", 164, 42, 1.3, "good"]], l: [[66, 50, 98, 44], [126, 44, 150, 44]], t: [["memory first", 112, 84]] },
});
// The exam-gap labs (24 Dec): drawn until they get photos.
Object.assign(SCENE, {
  "parts-that-fit": { d: [["pc", 48, 52, 0.62]], g: [["chip", 116, 42, 1.5, "good"], ["alert", 166, 42, 1.2, "bad"]], l: [[68, 50, 102, 44]], t: [["LGA1700 · 750 W", 134, 84]] },
  "pull-a-drive": { d: [["server", 44, 48, 0.68]], g: [["alert", 104, 42, 1.3, "bad"], ["cycle", 158, 42, 1.4, "good"]], l: [[62, 46, 90, 44], [118, 44, 142, 44]], t: [["A1  A2  P", 130, 84]] },
  "run-the-cable": { d: [["switch", 38, 50, 0.62], ["switch", 164, 50, 0.62]], l: [[58, 50, 144, 50]], t: [["4 km", 100, 40], ["single-mode", 100, 82, "good"]] },
  "share-and-folder": { d: [["laptop", 40, 52, 0.52]], g: [["lock", 92, 42, 1.3, "bad"], ["lock", 128, 42, 1.3, "good"], ["doc", 170, 42, 1.4]], l: [[58, 48, 80, 44]], t: [["share · NTFS", 110, 84]] },
  "clean-the-pc": { d: [["pc", 48, 52, 0.62]], g: [["alert", 112, 42, 1.4, "bad"], ["shield", 164, 42, 1.4, "good"]], l: [[68, 50, 98, 44], [126, 44, 148, 44]], t: [["47 threats!", 112, 84, "bad"]] },
  "lock-the-switch": { d: [["attacker", 34, 50, 0.5], ["switch", 104, 52, 0.66]], g: [["lock", 166, 42, 1.4, "good"]], l: [[50, 52, 84, 52]], t: [["port-security", 118, 84]] },
  "which-way-out": { d: [["router", 34, 50, 0.6], ["router", 164, 50, 0.6]], l: [[54, 44, 144, 44], [54, 58, 144, 58]], t: [["/24 beats /16", 100, 32, "good"], ["[110/21]", 100, 80]] },
});
SCENE["ssh-brute"] = SCENE["log-detective"];
SCENE["phish-triage"] = { d: [["attacker", 34, 46, 0.58], ["laptop", 166, 48, 0.55]], g: [["mail", 100, 46, 1.1]], t: [["1 ≠ l", 100, 20, "bad"]], l: [[50, 46, 86, 46], [114, 46, 148, 48]], p: ["M34 46L166 48"], tone: "bad" };
SCENE["one-request"] = { d: [["phone", 30, 48, 0.62], ["firewall", 100, 48, 0.5], ["server", 168, 46, 0.6]], l: [[42, 48, 84, 48], [116, 48, 154, 46]], t: [["GET 200", 64, 22], ["TLS", 136, 22]], p: ["M30 48L168 46", "M168 46L30 48"] };
SCENE["finding-the-server"] = { d: [["phone", 30, 48, 0.62], ["router", 100, 50, 0.5], ["server", 168, 46, 0.6]], l: [[42, 48, 78, 50], [122, 50, 154, 46]], t: [["A?", 52, 20], ["TTL 300", 132, 20]], p: ["M30 48L168 46"] };
// The evidence labs that fill topic steps (drawn scenes, used if a photo is ever missing).
Object.assign(SCENE, {
  "sqli-log": { d: [["attacker", 36, 46, 0.6], ["server", 164, 46, 0.62]], l: [[52, 46, 150, 46]], t: [["id=12' UNION", 100, 20, "bad"]], g: [["search", 172, 64, 0.8]], p: ["M36 46L164 46"], tone: "bad" },
  "xss-review": { d: [["laptop", 40, 52, 0.55], ["attacker", 164, 46, 0.58]], g: [["doc", 100, 44, 1.3]], t: [["<script>", 100, 82, "bad"]], l: [[60, 52, 86, 46], [114, 46, 148, 46]], p: ["M40 52L164 46"], tone: "bad" },
  "idor-log": { d: [["laptop", 40, 52, 0.55]], g: [["doc", 110, 40, 1.1], ["doc", 140, 40, 1.1], ["doc", 170, 40, 1.1, "bad"]], t: [["20931 → 20930 → 20929", 120, 82, "bad"]] },
  "ransomware-timeline": { d: [["server", 100, 46, 0.66]], g: [["lock", 158, 30, 1.2, "bad"], ["clock", 42, 30, 1.2]], t: [["01:12 → 03:53", 100, 86, "bad"]] },
  "malware-tree": { d: [["laptop", 46, 52, 0.58], ["attacker", 164, 46, 0.56]], g: [["bug", 100, 30, 1.2, "bad"]], l: [[66, 52, 148, 46]], t: [["invoice.pdf.js", 70, 86, "bad"]], p: ["M46 52L164 46"], tone: "bad" },
  "ddos-or-busy": { d: [["server", 164, 46, 0.62]], g: [["users", 40, 30, 1.2, "good"], ["alert", 40, 70, 1.2, "bad"]], l: [[58, 32, 150, 44], [58, 68, 150, 48]], p: ["M40 30L164 46", "M40 70L164 46"], tone: "bad" },
  "open-bucket": { d: [["cloud", 100, 44, 0.7]], g: [["globe", 166, 46, 1.2, "bad"], ["doc", 40, 46, 1.2]], l: [[56, 46, 76, 46], [124, 46, 150, 46]], t: [["Principal: *", 100, 86, "bad"]] },
  "cert-check": { d: [["laptop", 46, 52, 0.58], ["server", 158, 48, 0.6]], g: [["lock", 102, 32, 1.3, "bad"]], l: [[66, 52, 142, 48]], t: [["expired", 102, 80, "bad"]] },
  "signin-spray": { d: [["attacker", 40, 46, 0.58]], g: [["users", 150, 46, 1.6], ["key", 104, 30, 1, "bad"]], l: [[56, 46, 128, 46]], t: [["50126 ×38", 104, 80, "bad"]], p: ["M40 46L150 46"], tone: "bad" },
  "typosquat-pr": { g: [["doc", 60, 44, 1.6], ["bug", 140, 44, 1.6, "bad"]], l: [[80, 44, 120, 44]], t: [["axios → axioss", 100, 84, "bad"]] },
  "cia-incidents": { g: [["lock", 50, 40, 1.4], ["shield", 100, 40, 1.4, "good"], ["clock", 150, 40, 1.4, "bad"]], t: [["C", 50, 76], ["I", 100, 76], ["A", 150, 76]] },
  "name-the-control": { g: [["key", 40, 44, 1.3], ["eye", 85, 44, 1.3], ["doc", 130, 44, 1.3], ["cycle", 172, 44, 1.3, "good"]], t: [["prevent · detect · correct", 104, 82]] },
  "map-the-attack": { g: [["mail", 34, 44, 1.1], ["bug", 76, 44, 1.1, "bad"], ["clock", 118, 44, 1.1], ["key", 160, 44, 1.1, "bad"]], l: [[46, 44, 64, 44], [88, 44, 106, 44], [130, 44, 148, 44]], t: [["ATT&CK", 100, 82]] },
  "zero-day-advisory": { d: [["firewall", 100, 46, 0.6]], g: [["alert", 40, 40, 1.4, "bad"], ["clock", 160, 40, 1.3]], t: [["no patch yet", 100, 84, "bad"]] },
  "breach-clock": { d: [["laptop", 52, 50, 0.58]], g: [["clock", 140, 42, 1.8, "bad"]], t: [["72 h", 140, 84, "bad"]] },
  "advisory-hunt": { d: [["server", 150, 46, 0.6]], g: [["doc", 46, 44, 1.4], ["search", 98, 44, 1.3]], l: [[62, 44, 84, 44], [112, 44, 136, 46]], t: [["ntdsutil", 100, 84, "bad"]] },
  "prompt-injection": { d: [["server", 156, 46, 0.6]], g: [["mail", 44, 44, 1.4, "bad"], ["chip", 100, 44, 1.4]], l: [[60, 44, 86, 44], [114, 44, 142, 46]], t: [["hidden text", 64, 82, "bad"]] },
  "factory-scan": { d: [["pc", 36, 50, 0.5], ["switch", 100, 50, 0.5], ["server", 164, 46, 0.58]], g: [["gauge", 164, 16, 0.9]], l: [[50, 50, 84, 50], [116, 50, 150, 46]], t: [["502 open", 132, 84, "bad"]] },
});
SCENE.agency = SCENE.soc;
function sceneSvg(sc) {
  const pk = (sc.p || []).map((d, i) => `<circle class="cpkt ${sc.tone || ""}" r="4" opacity="0"><animateMotion begin="indefinite" dur="1.5s" path="${d}" fill="freeze"/><animate attributeName="opacity" begin="indefinite" dur="1.5s" values="0;1;1;0" keyTimes="0;0.1;0.85;1" fill="freeze"/></circle>`).join("");
  return `<svg viewBox="-14 -9 228 106" aria-hidden="true" class="hw-live">
    ${(sc.l || []).map(([a, b, c, d, air]) => `<line class="cln${air ? " air" : ""}" x1="${a}" y1="${b}" x2="${c}" y2="${d}"/>`).join("")}${(typeof sc.raw === "function" ? sc.raw() : sc.raw) || ""}
    ${(sc.d || []).map(([k, x, y, z]) => hw(k, x, y, z)).join("")}${(sc.g || []).map(([k, x, y, z, c]) => glyph(k, x, y, z, c)).join("")}
    ${(sc.t || []).map(([t, x, y, c]) => ctag(t, x, y, c)).join("")}${pk}</svg>`;
}
// Section headers: a scene in the same style, on wide screens only.
const RADAR_ART = `<g class="radar" transform="translate(100,46)"><circle r="40"/><circle r="27"/><circle r="14"/><path d="M-40 0h80M0-40v80"/>
  <path class="sweep" d="M0 0L0-40A40 40 0 0 1 28.3-28.3z"/><circle class="blip b1" cx="17" cy="-22" r="3"/><circle class="blip b2" cx="-24" cy="9" r="3"/><circle class="blip b3" cx="9" cy="27" r="2.5"/></g>`;
const HEAD_SCENE = {
  missions: SCENE.networking,
  exams: { d: [["pc", 56, 50, 0.7]], g: [["doc", 132, 44, 1.7], ["gauge", 178, 46, 1.2, "good"]], l: [[80, 50, 112, 46]], p: ["M56 50L132 44"], tone: "good" },
  learn: { d: [["laptop", 52, 50, 0.72]], g: [["shield", 140, 46, 2, "good"]], l: [[76, 50, 116, 46]], p: ["M52 50L140 46"], tone: "good" },
  play: { d: [["attacker", 40, 48, 0.68], ["firewall", 116, 48, 0.6]], g: [["key", 170, 46, 1.3]], l: [[58, 48, 100, 48], [132, 48, 156, 46]], t: [["flag{…}", 116, 14]], p: ["M40 48L116 48L170 46"], tone: "bad" },
  careers: { d: [["laptop", 34, 66, 0.5], ["server", 100, 48, 0.58], ["cloud", 166, 28, 0.62]], l: [[48, 62, 88, 52], [112, 44, 150, 32]], t: [["SOC", 100, 80]], p: ["M34 66L100 48L166 28"] },
  progress: { g: [["gauge", 100, 44, 2.4]], t: [["root", 100, 76]] },
  news: { d: [["ap", 100, 50, 1]], t: [["breaking", 100, 80, "bad"], ["CVE", 38, 30], ["KEV", 162, 30, "bad"]] },
  cves: { raw: RADAR_ART },
};
SCENE.play = HEAD_SCENE.play;  // the games card on the practise page
// Card pictures: an illustration where one exists (img/cards/<id>.webp, 2:1, one style, made in batches of six),
// otherwise the drawn scene. Photos fade in once loaded, in space that's already reserved.
const CARD_PHOTOS = new Set(["service-desk-1", "service-desk-2", "service-desk-3", "computer-anatomy", "system-builder", "security-builder", "printer-faults", "mobile-faults", "vm-or-cloud", "kit-the-office", "power-on", "no-picture", "sqli-shop", "physical-test", "recon-script", "automation-script", "cleanup-log", "risk-gone-wrong", "which-law-applies", "which-model-fits", "threat-model", "risk", "law", "attack-models", "cyber-essentials-check", "risk-register", "allowed-or-not", "asset-register", "soar-playbook", "firewall-packet", "vishing-call", "dhcp", "dns", "phish-triage", "ssh-brute", "hashing", "permissions",
  "osi-model", "topologies", "ports-protocols", "subnetting", "tcp-handshake", "cable-wiring",
  "finding-the-server", "one-request", "vlans", "network-builder", "telnet-ssh", "linux-terminal",
  "net-detective", "log-detective", "header-inspector", "cvss-builder", "recon-basics", "play",
  "intervlan", "wifi-survey", "slow-network", "scope-roe", "nmap-read", "validate-findings", "ipv6-read",
  "sqli-log", "xss-review", "idor-log", "ransomware-timeline", "malware-tree", "ddos-or-busy", "open-bucket", "cert-check",
  "signin-spray", "typosquat-pr", "cia-incidents", "name-the-control", "map-the-attack", "zero-day-advisory", "breach-clock",
  "advisory-hunt", "prompt-injection", "factory-scan",
  "bits-on-the-wire", "man-in-the-middle", "three-ways-to-root", "write-the-finding", "talk-to-the-api",
  "peel-the-payload", "syn-flood", "guard-your-account", "attack-path", "install-or-upgrade",
  "windows-settings-desk", "mac-desk", "safe-hands", "ticket-manner",
  // Lessons (the Learn page)
  "cia-triad", "frameworks", "phishing", "ransomware", "malware", "zero-day",
  "vuln-management", "supply-chain", "data-breach", "nation-state", "ddos", "ai-security",
  "cloud", "identity", "iot-ot", "web-sqli", "web-xss", "web-access",
  "networking", "encryption", "linux", "soc", "incident-response", "osint", "wireless", "certificates", "security-controls", "network-ops", "network-modern",
  // Diagnose cases
  "cia-which-pillar", "frameworks-which-fits", "controls-what-was-missing",
  "ddos-who-stops-it", "apt-or-smash-grab", "which-dependency", "patch-first", "zero-day-or-known",
  "trust-the-ai-output", "ot-patch-window", "rogue-or-misconfig", "change-broke-it", "zero-trust-decision",
  "encrypted-but-readable", "why-untrusted", "who-touched-the-file", "what-did-we-leak"]);
// Tools reuse the picture of the lab they belong with.
const PHOTO_ALIAS = { "subnet-calc": "subnetting", "port-corridor": "ports-protocols" };
// `big` (optional): a larger file, offered to high-DPI screens so a wide card isn't soft ({ src, width }).
const cardPhoto = (src, w = 506, h = 253, big = null) => `<span class="card-art photo"><img class="card-img" src="${esc(src)}"${big ? ` srcset="${esc(src)} ${w}w, ${esc(big.src)} ${Number(big.width)}w" sizes="(max-width: 700px) 100vw, 640px"` : ""} alt="" width="${w}" height="${h}" loading="lazy" decoding="async"></span>`;
// The card's picture as a slim banner at the top of its lesson, lab or mission page (a decorative ::before, so it
// shows while a module loads and whatever the module draws). Nothing when the card has no photo.
const bannerAttr = id => { const p = PHOTO_ALIAS[id] || id; return CARD_PHOTOS.has(p) ? ` data-banner style="--banner: url('img/cards/${p}.webp')"` : ""; };
// Tool-path stops (Linux, Windows CMD and PowerShell, Python) are a prompt, not a photograph (26 Nov): the same crisp
// screen as the tool cards on the home page, with that shell's own prompt, at the photos' 2:1 shape.
const TOOL_PROMPT = id => /^tool-py-/.test(id) ? ["web-01", "analyst@web-01:~$ python3"] : /^win-(ps-|compare$)/.test(id) ? ["PC-04", "PS C:\\Users\\analyst>"]
  : /^win-/.test(id) ? ["PC-04", "C:\\Users\\analyst>"] : /^tool-/.test(id) ? ["web-01", "analyst@web-01:~$"] : null;
const toolArt = ([host, prompt]) => `<span class="card-art tool-art" aria-hidden="true"><span class="tool-screen"><span class="tool-top"><i></i><i></i><i></i><span>${esc(host)}</span></span><span class="tool-line"><span class="ps">${esc(prompt)} </span><span class="cur"></span></span></span></span>`;
const cardArt = id => { const p = PHOTO_ALIAS[id] || id; return CARD_PHOTOS.has(p) ? cardPhoto(`img/cards/${p}.webp`) : TOOL_PROMPT(id) ? toolArt(TOOL_PROMPT(id)) : `<span class="card-art">${sceneSvg(SCENE[id] || SCENE.networking)}</span>`; };
// Hovering a card sends its packets across the scene.
document.addEventListener("mouseover", e => {
  const card = e.target.closest?.(".art-card"); if (!card || card.dataset.playing || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const anims = card.querySelectorAll(".card-art animateMotion, .card-art animate"); if (!anims.length) return;
  card.dataset.playing = "1";
  anims.forEach((a, i) => { try { setTimeout(() => a.beginElement(), Math.floor(i / 2) * 220); } catch (err) {} });
  setTimeout(() => delete card.dataset.playing, 2200);
});
// Practise page: security tracks first, so networking (the biggest track) doesn't bury the rest.
// Grouped by topic (16 Nov): "Security operations" had grown to 35 items while "Threats" held one.
const CATEGORY_ORDER = ["SOC & incident response", "Identity & email", "Web & cloud security", "Security foundations", "Governance & risk", "Your own evidence", "Linux", "Windows", "Python", "Networking & infrastructure", "Penetration testing", "IT support", "Games"];
// The source taxonomy grew organically. Present one stable learner-facing name for related domains without changing
// the underlying lab metadata (which is also used by pathways, exams and analytics).
const PRACTISE_CATEGORY = { "Networking": "Networking & infrastructure", "Network security": "Networking & infrastructure", "Identity": "Identity & email", "Web & cloud": "Web & cloud security", "Vulnerabilities": "Web & cloud security", "Governance": "Governance & risk", "Cryptography": "Security foundations", "Ethical hacking": "Penetration testing" };
const practiseCategory = cat => PRACTISE_CATEGORY[cat] || cat || "SOC & incident response";
// "Start here": one pick per track. When a pick is done, the next unfinished item in its track takes its place.
// "Pick up where you left off": the last lab, mission or shift opened (a per-browser convenience, not progress).
// Read back as untrusted: only a known activity that isn't finished yet is offered.
const LAST_KEY = "pn-last";
function noteLastActivity(hash) {
  const m = /^#(lab|mission|agency)-([a-z0-9-]{1,60})$/.exec(hash || ""); if (!m) return;
  try { localStorage.setItem(LAST_KEY, `${m[1]}:${m[2]}`); } catch (e) {}
}
function lastActivity(raw) {
  const m = /^(lab|mission|agency):([a-z0-9-]{1,60})$/.exec(String(raw || "")); if (!m) return null;
  const [, kind, id] = m;
  if (kind === "lab") { const l = DATA.labs.find(x => x.id === id); return l && !P.labs[id] ? { href: "#lab-" + id, label: l.title, kind: "Lab" } : null; }
  if (kind === "mission") { const x = MISSION(id); return x && !count((P.missions || {})[id]) ? { href: "#mission-" + id, label: x.title, kind: "Mission" } : null; }
  const sh = SHIFT(id); return sh && !(P.agency || {})[id] ? { href: "#agency-" + id, label: sh.title, kind: "Agency shift" } : null;
}
function lastActivityHtml() {
  let raw = null; try { raw = localStorage.getItem(LAST_KEY); } catch (e) {}
  const a = lastActivity(raw);
  return a ? `<a class="pr-resume" href="${a.href}"><span class="eyebrow">Pick up where you left off · ${esc(a.kind)}</span><b>${esc(a.label)}</b><span class="pr-resume-go" aria-hidden="true">Continue ›</span></a>` : "";
}
// Practise's live top (27 Nov, the owner: the pages felt listy): one activity, large. What you were part-way through,
// else the first starter pick not done, else the next activity not done in topic order. Pure and tested (page.test).
function practiseFeature(lastKey, items, picks, cats) {
  const byKey = k => items.find(i => i.key === k);
  const last = lastKey && byKey(lastKey);
  if (last && !last.done) return { key: last.key, why: "Pick up where you left off", cta: "Continue" };
  const pick = picks.map(byKey).find(i => i && !i.done);
  if (pick) return { key: pick.key, why: "Start here", cta: "Start" };
  for (const c of cats) { const i = items.find(x => x.cat === c && !x.done && x.min); if (i) return { key: i.key, why: "Try next", cta: "Start" }; }
  return null;
}
// Easiest first (20 Nov): a newcomer starts on a short guided lab and meets the full SOC shift last, when ready.
const PRACTISE_PICKS = ["lab:vishing-call", "lab:permissions", "lab:network-builder", "agency:shift-01"];
// Journeys (review H2, 5 Dec): the career paths in the home page's order (IT Support was missing), then the two optional
// simulation paths, which had been listed first.
const PRACTISE_JOURNEYS = ["it-support", "network-engineer", "soc", "attack-defence", "ot-security"];
const PS = { track: "All", open: {}, unfold: {}, time: "any", todo: false };  // the chosen filters and which tracks are expanded, for this visit
// Does a practise item pass the length and "not done yet" filters? Tools and games have no length: they count as quick.
const PRACTISE_TIMES = [["any", "Any length"], ["quick", "10 min or less"], ["mid", "10 to 20 min"], ["long", "Over 20 min"]];
function practiseMatch(item, f) {
  if (f.todo && item.done) return false;
  const m = Number(item.min) || 5;
  return f.time === "quick" ? m <= 10 : f.time === "mid" ? m > 10 && m <= 20 : f.time === "long" ? m > 20 : true;
}
function practiseItems() {
  // Each item carries its card html and the fields the compact one-line row needs (label, href, sub).
  return [
    ...(DATA.agency || []).map(sh => ({ key: `agency:${sh.id}`, cat: "SOC & incident response", done: !!(P.agency || {})[sh.id], html: shiftCard(sh), label: `PATCH//AGENCY: ${sh.title}`, href: `#agency-${esc(sh.id)}`, sub: `${sh.minutes} min`, min: sh.minutes })),
    { key: "tool:headers-check", cat: "Your own evidence", done: false, html: headerToolCard(), label: "Email header checker", href: "#headers-check", sub: "Tool" },
    { key: "tool:log-search", cat: "Your own evidence", done: false, html: logToolCard(), label: "Log search", href: "#log-search", sub: "Tool" },
    { key: "tool:cvss-decode", cat: "Your own evidence", done: false, html: cvssToolCard(), label: "CVSS decoder", href: "#cvss-decode", sub: "Tool" },
    ...DATA.missions.map(m => ({ key: `mission:${m.id}`, cat: practiseCategory(m.category || "Networking"), done: Object.keys((P.missions || {})[m.id] || {}).length === Object.keys(m.modes).length, html: missionCard(m), label: m.title, href: `#mission-${esc(m.id)}`, sub: `Mission · ${m.minutes} min`, min: m.minutes })),
    ...DATA.labs.map(l => ({ key: `lab:${l.id}`, cat: practiseCategory(l.category), done: !!P.labs[l.id], html: labCard(l), label: l.title, href: `#lab-${esc(l.id)}`, sub: `Lab · ${l.minutes} min${l.level ? " · " + l.level : ""}`, min: l.minutes })),
    { key: "tool:subnet-calc", cat: "Networking & infrastructure", done: false, html: toolCard(), label: "Subnet calculator", href: "#subnet-calc", sub: "Tool" },
    { key: "games", cat: "Games", done: false, html: gamesCard(), label: "Phish or Legit, quizzes and a flag hunt", href: "#play", sub: "Game" },
  ];
}
VIEWS.missions = () => {
  const items = practiseItems();
  const cats = [...new Set([...CATEGORY_ORDER, ...items.map(i => i.cat)])].filter(c => items.some(i => i.cat === c));
  if (PS.track !== "All" && !cats.includes(PS.track)) PS.track = "All";
  const compact = viewMode() === "compact";
  let lastRaw = null; try { lastRaw = localStorage.getItem(LAST_KEY); } catch (e) {}
  const feat = practiseFeature(lastActivity(lastRaw) ? lastRaw : null, items, PRACTISE_PICKS, cats), featItem = feat && items.find(i => i.key === feat.key);
  const picks = PRACTISE_PICKS.map(k => items.find(i => i.key === k)).filter(Boolean)
    .map(p => (p.done ? items.find(i => i.cat === p.cat && !i.done && !PRACTISE_PICKS.includes(i.key)) || p : p))
    .filter(p => !feat || p.key !== feat.key);  // the featured one isn't shown twice
  main.innerHTML = `<div class="view">
    <div class="view-head"><h1>Practise by doing</h1><p>Missions, labs, builders and games. Follow a route when you want a connected sequence; browse individual activities when you know what you need.</p></div>
    <nav class="pr-also" aria-label="More practice"><a class="pr-also-a" href="#build"><b>Build</b><span>PC, network, system and security builders</span></a><a class="pr-also-a" href="#work"><b>Work</b><span>Service desk tickets and Agency shifts</span></a></nav>
    <section class="stack pr-journeys" aria-labelledby="pr-journeys-h"><div class="panel-title"><h2 class="eyebrow" id="pr-journeys-h">Follow a learning journey</h2><span class="muted">Connected lessons and practical work</span></div><div class="start-grid">
      ${PRACTISE_JOURNEYS.map(id => { const p = DATA.paths.find(x => x.id === id); if (!p) return ""; const { done, total } = pathTally(pathSteps(p)); return `<a class="lcard path-card" href="#path-${esc(p.id)}"><span class="eyebrow">${p.optional ? "Optional · simulations" : "Career pathway"}</span><h3>${esc(p.title)}</h3><p>${esc(p.card || p.blurb)}</p><div class="progress"><span class="trk" aria-hidden="true"><i style="width:${Math.round(done / total * 100)}%"></i></span><span>${done}/${total}</span></div></a>`; }).join("")}
    </div></section>
    ${featItem && !compact ? `<section class="pr-feature" aria-labelledby="pr-feature-h"><h2 class="eyebrow" id="pr-feature-h">${esc(feat.why)}</h2>${featItem.html.replace(/<\/a>\s*$/, `<span class="start-cta pr-feature-go">${esc(feat.cta)} →</span></a>`)}</section>` : lastActivityHtml()}
    ${compact ? "" : `<details class="stack pr-start"${PS.track === "All" ? "" : " hidden"}><summary>Or start in another track <span class="n">${picks.length}</span></summary><div class="lessons">${picks.map(p => p.html).join("")}</div></details>`}
    <div class="row" style="justify-content:space-between;align-items:center;gap:10px">
      <div class="row pr-tracks" role="group" aria-label="Show a track">${["All", ...cats].map(c => `<button type="button" class="chip" data-t="${esc(c)}" aria-pressed="${PS.track === c}">${esc(c)} <span class="n">${c === "All" ? items.length : items.filter(i => i.cat === c).length}</span></button>`).join("")}</div>
    </div>
    <div class="row pr-filterbar"><details class="pr-filtfold"${PS.time !== "any" || PS.todo ? " open" : ""}><summary>Filters</summary><div class="row pr-filters" role="group" aria-label="Filter by length and progress"><span class="eyebrow">Length</span>${PRACTISE_TIMES.map(([k, t]) => `<button type="button" class="chip" data-time="${k}" aria-pressed="${PS.time === k}">${t}</button>`).join("")}
      <span class="pr-sep" aria-hidden="true"></span><button type="button" class="chip pr-todo" data-todo aria-pressed="${PS.todo}">Not done yet</button></div></details>
      ${viewToggle()}</div>
    <p class="muted pr-count" aria-live="polite"></p>
    <div class="stack" id="pr-grid" style="gap:30px"></div>
  </div>`;
  const SHOW = matchMedia("(max-width: 600px)").matches ? 2 : 4;
  const FOLD_AFTER = 3;  // a row of four on a desktop; two stacked cards on a phone
  const draw = () => {
    const filtered = PS.time !== "any" || PS.todo, pass = items.filter(i => practiseMatch(i, PS));
    const shown = (PS.track === "All" ? cats : [PS.track]).filter(c => pass.some(i => i.cat === c));
    const st = main.querySelector(".pr-start"); if (st) st.hidden = PS.track !== "All" || filtered;  // the picks only repeat cards once a track or filter is chosen
    main.querySelectorAll(".pr-tracks [data-t]").forEach(b => { const n = b.dataset.t === "All" ? pass.length : pass.filter(i => i.cat === b.dataset.t).length; b.querySelector(".n").textContent = n; });
    const inTrack = pass.filter(i => PS.track === "All" || i.cat === PS.track).length;
    main.querySelector(".pr-count").textContent = filtered ? `${inTrack} match${inTrack === 1 ? "" : "es"}` : "";
    if (!shown.length) { $("pr-grid").innerHTML = `<div class="empty">Nothing matches. <button type="button" class="link-btn" data-clear>Clear the filters</button></div>`; return; }
    const foldable = !compact && PS.track === "All" && !filtered;
    $("pr-grid").innerHTML = shown.map((c, k) => {
      const list = pass.filter(i => i.cat === c), all = compact || PS.track !== "All" || filtered || PS.open[c] || list.length <= SHOW + 1;
      const shownList = all ? list : list.slice(0, SHOW);
      const body = compact ? `<div class="learn-list">${shownList.map(i => listRow(i.href, i.label, i.sub, i.done)).join("")}</div>`
        : `<div class="lessons">${shownList.map(i => i.html).join("")}</div>`;
      const more = all ? "" : `<button type="button" class="btn ghost pr-more" data-more="${esc(c)}">Show all ${list.length} in ${esc(c)}</button>`;
      // Under "All" the page ran to 15 categories of cards (26 Nov, the owner: too long). The picks above already give one
      // card from every track, so after the first FOLD_AFTER categories each folds to one row (name, count) that opens on tap.
      if (foldable && k >= FOLD_AFTER) return `<details class="pr-fold" data-fold="${esc(c)}"${PS.unfold[c] ? " open" : ""}><summary><h2 class="cat-h">${esc(c)}</h2><span class="pr-fold-n">${list.length} ${list.length === 1 ? "activity" : "activities"}</span></summary><div class="stack" style="gap:12px">${body}${more}</div></details>`;
      return `<section class="stack" style="gap:${compact ? 0 : 12}px"><h2 class="cat-h">${esc(c)}</h2>${body}
        ${more}</section>`;
    }).join("");
  };
  main.querySelector(".pr-tracks").addEventListener("click", e => {
    const b = e.target.closest("[data-t]"); if (!b) return;
    PS.track = b.dataset.t; main.querySelectorAll(".pr-tracks [data-t]").forEach(x => x.setAttribute("aria-pressed", x === b)); draw();
  });
  main.querySelector(".pr-filters").addEventListener("click", e => {
    const b = e.target.closest("[data-time],[data-todo]"); if (!b) return;
    if (b.dataset.time) { PS.time = b.dataset.time; main.querySelectorAll(".pr-filters [data-time]").forEach(x => x.setAttribute("aria-pressed", x === b)); }
    else { PS.todo = !PS.todo; b.setAttribute("aria-pressed", PS.todo); }
    draw();
  });
  $("pr-grid").addEventListener("toggle", e => { const d = e.target.closest?.("[data-fold]"); if (d) PS.unfold[d.dataset.fold] = d.open; }, true);
  $("pr-grid").addEventListener("click", e => {
    if (e.target.closest("[data-clear]")) { PS.time = "any"; PS.todo = false; main.querySelectorAll(".pr-filters [data-time]").forEach(x => x.setAttribute("aria-pressed", x.dataset.time === "any")); main.querySelector("[data-todo]").setAttribute("aria-pressed", false); return draw(); }
    const b = e.target.closest("[data-more]"); if (!b) return;
    PS.open[b.dataset.more] = true; draw();
    const sec = [...$("pr-grid").querySelectorAll(".cat-h")].find(h => h.textContent === b.dataset.more)?.parentElement;
    sec?.querySelectorAll(".lcard")[SHOW]?.focus();  // keep keyboard users where they were
  });
  draw();
};
function gamesCard() {
  return `<a class="lcard art-card" href="#play">${cardArt("play")}
    <span class="eyebrow">Games</span><h3>Phish or Legit, quizzes and a flag hunt</h3><p>Quick rounds to sharpen your instincts: spot the scam, test what you know, find hidden flags</p><span class="lmeta"><span>A few minutes</span><span>XP for every round</span></span></a>`;
}
function toolCard() {
  return `<a class="lcard art-card" href="#subnet-calc">${cardArt("subnet-calc")}
    <span class="eyebrow">Tool</span><h3>Subnet calculator</h3><p>Type any address and watch the network change: class, CIDR, mask, hosts, ranges and a live diagram</p><span class="lmeta"><span>Use any time</span><span>Shareable links</span></span></a>`;
}
function logToolCard() {
  return `<a class="lcard art-card" href="#log-search">${cardArt("log-detective")}
    <span class="eyebrow">Tool · your own evidence</span><h3>Log search</h3><p>Paste a real log; spot guessing and scanning</p><span class="lmeta"><span>Use any time</span><span>Stays on your device</span></span></a>`;
}
function cvssToolCard() {
  return `<a class="lcard art-card" href="#cvss-decode">${cardArt("cvss-builder")}
    <span class="eyebrow">Tool · your own evidence</span><h3>CVSS decoder</h3><p>Paste a vector; see the score and what it means</p><span class="lmeta"><span>Use any time</span><span>3.0, 3.1 and 4.0</span></span></a>`;
}
// Log search: paste or open a real log (static/js/tools/logs.js).
// A tool page's way forward (20 Nov, the learner's-eye check): the labs that practise the same skill on made-up evidence.
const toolNext = links => `<p class="muted tool-next">Want to practise first? ${links.map(([h, t]) => `<a href="${esc(h)}">${esc(t)}</a>`).join(" · ")}</p>`;
function logToolView() {
  main.innerHTML = `<div class="view"><div class="view-head"><a class="link-btn" href="#missions">← Practise</a><div class="eyebrow">Tool · your own evidence</div><h1>Log search</h1>
    <p>Paste or open a real log. Search it like ${gloss("grep", 1)}, and see the summary an analyst would build first.</p></div>
    ${safeNote("paste")}
    <div id="lg-root"><div class="empty">Loading…</div></div>
    ${toolNext([["#lab-log-detective", "Log detective lab"], ["#mission-ssh-brute", "The 3am logins"], ["#lab-sqli-log", "Read the log: SQL injection"]])}</div>`;
  import("./js/tools/logs.js").then(mod => { if (parseRoute().path === "tools/log-search") mod.mount($("lg-root"), { samples: DATA.tools?.logSamples || [] }); })
    .catch(() => { $("lg-root").innerHTML = `<div class="empty">Couldn't load the log search. If you opened the file directly, preview with <span class="mono">python3 build.py --offline --serve</span>.</div>`; });
}
function headerToolCard() {
  return `<a class="lcard art-card" href="#headers-check">${cardArt("header-inspector")}
    <span class="eyebrow">Tool · your own evidence</span><h3>Email header checker</h3><p>Paste a real email's headers and see who sent it</p><span class="lmeta"><span>Use any time</span><span>Stays on your device</span></span></a>`;
}
// "Bring your own evidence": paste real email headers and get them explained (static/js/tools/headers.js).
function headersToolView() {
  main.innerHTML = `<div class="view"><div class="view-head"><a class="link-btn" href="#missions">← Practise</a><div class="eyebrow">Tool · Security operations</div><h1>Email header checker</h1>
    <p>Paste the headers of a real email you're unsure about. See who really sent it, the route it took and whether it passed ${gloss("SPF, DKIM and DMARC", 3)}.</p></div>
    ${safeNote("paste")}
    <div id="hc-root"><div class="empty">Loading…</div></div></div>`;
  import("./js/tools/headers.js").then(mod => { if (parseRoute().path === "tools/headers-check") mod.mount($("hc-root"), { samples: DATA.tools?.headerSamples || [] }); })
    .catch(() => { $("hc-root").innerHTML = `<div class="empty">Couldn't load the checker. If you opened the file directly, preview with <span class="mono">python3 build.py --offline --serve</span>.</div>`; });
}
// The subnet calculator on its own page. The address lives in the URL (#subnet-calc/10.0.0.0/22) so it can be shared.
function calcView(h) {
  const [, ipS = "", preS = ""] = h.match(/^subnet-calc\/?([^/]*)\/?(\d*)/) || [];
  main.innerHTML = `<div class="view"><div class="view-head"><a class="link-btn" href="#missions">← Practise</a><div class="eyebrow">Tool · Networking</div><h1>Subnet calculator</h1>
    <p>Type an address, drag the prefix, enter a mask or say how many hosts you need. Everything updates as you go.</p></div>
    <section class="panel"><div class="panel-title"><h2>Calculator</h2><a class="link-btn" href="#lab-subnetting">Practise in the lab →</a></div><div id="calc-root"><div class="empty">Loading…</div></div></section></div>`;
  import("./js/labs/subnet.js").then(mod => {
    if (parseRoute().path !== "tools/subnet-calc") return;
    const addr = mod.ipToInt(ipS), p = Number(preS);
    mod.mountCalc($("calc-root"), {
      ip: addr !== null ? ipS : "192.168.10.77",
      prefix: preS && p >= 8 && p <= 32 ? p : addr !== null ? (mod.ipClass(addr).defaultPrefix || 24) : 26,
      share: true,
      onChange: st => history.replaceState(null, "", `#subnet-calc/${st.addr}/${st.prefix}`),
    });
  }).catch(() => { $("calc-root").innerHTML = `<div class="empty">Couldn't load the calculator. If you opened the file directly, preview with <span class="mono">python3 build.py --offline --serve</span>.</div>`; });
}
function labCard(l) {
  return `<a class="lcard art-card" href="#lab-${esc(l.id)}">${cardArt(l.id)}${P.labs[l.id] ? '<span class="done">DONE</span>' : ""}
    <span class="eyebrow">Lab</span><h3>${esc(l.title)}</h3><p>${esc(l.card || l.skill)}</p><span class="lmeta"><span>${l.minutes} min</span>${l.level ? `<span>${esc(l.level)}</span>` : ""}<span>+${LAB_XP} XP</span></span></a>`;
}
function missionCard(m) {
  const done = Object.keys((P.missions || {})[m.id] || {});
  const all = Object.keys(m.modes);
  return `<a class="lcard mission-card art-card" href="#mission-${esc(m.id)}">${cardArt(m.id)}${done.length === all.length ? '<span class="done">DONE</span>' : ""}
    <span class="eyebrow">Mission</span><h3>${esc(m.title)}</h3><p>${esc(m.card || m.summary)}</p>
    <span class="lmeta"><span>${m.minutes} min</span>${all.map(k => `<span>${done.includes(k) ? "✓ " : ""}${esc(m.modes[k].label)}</span>`).join("")}</span></a>`;
}
const MISSION = id => DATA.missions.find(x => x.id === id);
const SHIFT = id => (DATA.agency || []).find(x => x.id === id);
function shiftCard(sh) {
  const rec = (P.agency || {})[sh.id];
  const pic = sh.clientImage ? cardPhoto(sh.clientImage.small || sh.clientImage.src, 800, Math.round(800 * sh.clientImage.height / sh.clientImage.width), sh.clientImage.small ? { src: sh.clientImage.src, width: sh.clientImage.width } : null) : cardArt("agency");
  return `<a class="lcard mission-card art-card" href="#agency-${esc(sh.id)}">${pic}${rec ? '<span class="done">DONE</span>' : ""}
    <span class="eyebrow">PATCH//AGENCY</span><h3>${esc(sh.title)}</h3><p>${esc(sh.card || sh.summary)}</p>
    <span class="lmeta"><span>${sh.minutes} min</span><span>${rec ? `Best: ${rec.best} of ${rec.total} checks` : `+${sh.xp} XP`}</span></span></a>`;
}
// The Agency's own section: the agency, your staff badge, the time clock and the rota. Clocking in opens a shift.
// The badge is a photo (img/kit/badge-holder.webp, 19 Nov: the holder only, no lanyard) with blank panels; your name, rank, ID and shift stamps are live text
// laid over them by percentage (measured from the photo: a new photo means re-measuring .ag-b-* in site.css). The photo has
// four stamp circles, so only the first four shifts get a stamp; "Shifts worked" counts them all.
VIEWS.agency = () => {
  const shifts = DATA.agency || [], rec = id => (P.agency || {})[id];
  const worked = shifts.filter(sh => rec(sh.id)).length, next = shifts.find(sh => !rec(sh.id)) || shifts[0];
  if (!next) { main.innerHTML = `<div class="view"><div class="empty">No shifts yet.</div></div>`; return; }
  const rank = worked ? "Analyst, tier 1" : "Trainee analyst";
  const best = shifts.map(sh => rec(sh.id)).filter(Boolean).reduce((a, r) => Math.max(a, r.total ? r.best / r.total : 0), 0);
  const day = d => d.replace(/^(\w{3})\w*\s+(\d+)\s+(\w{3}).*$/, "$1 $2 $3").toUpperCase();
  main.innerHTML = `<div class="view ag-hub">
    <header class="ag-hero"><div class="ag-logo" aria-hidden="true">PATCH<b>//</b>AGENCY</div>
      <h1>${esc(next.agency)}</h1>
      <p>A security operations centre (SOC) watching its clients' systems around the clock. You take the desk: read the alerts, work out what's real, get other teams to act, and hand over to the next shift.</p></header>
    ${safeNote("fictional")}
    <div class="ag-hubgrid">
      <section class="ag-idcard" aria-label="Your staff badge">
        <div class="ag-badge">
          <img src="img/kit/badge-holder.webp" width="600" height="847" alt="" decoding="async">
          <svg class="ag-b-photo" viewBox="0 0 60 70" aria-hidden="true"><circle cx="30" cy="25" r="12"/><path d="M8 70c0-14 10-24 22-24s22 10 22 24z"/></svg>
          <span class="ag-b-name">You</span>
          <span class="ag-b-rank"><span>${rank}</span><span class="ag-b-no">LF-${String(1000 + worked * 37).padStart(4, "0")}</span></span>
          <ol class="ag-b-stamps" aria-label="Shift stamps">${shifts.slice(0, 4).map((sh, i) => `<li class="ag-bstamp${rec(sh.id) ? " on" : ""}" style="--i:${i}"><span aria-hidden="true">${String(i + 1).padStart(2, "0")}</span><span class="sr-only">Shift ${i + 1}, ${esc(sh.client || sh.title)}: ${rec(sh.id) ? "worked" : "not worked yet"}</span></li>`).join("")}</ol>
        </div>
        <dl class="ag-id-stats"><div><dt>Shifts worked</dt><dd>${worked} of ${shifts.length}</dd></div><div><dt>Best report</dt><dd>${worked ? `${Math.round(best * 100)}%` : "–"}</dd></div></dl>
      </section>
      <section class="ag-tc ag-tc-hub" aria-labelledby="ag-next-h">
        ${DESK.scene(next.clientImage, { lazy: true })}
        <div class="ag-tc-screen" aria-hidden="true"><span>${esc(day(next.date))}</span><b>${esc(next.startsAt)}</b><span>${rec(next.id) ? "WORKED BEFORE" : "NEXT SHIFT"}</span></div>
        <h2 id="ag-next-h">${esc(next.title)}</h2>
        <p>${esc(next.card || next.summary)}</p>
        <a class="btn brand ag-clockin" href="${shiftUnlocked(next.id) ? "#agency-" + esc(next.id) : "#path-linux"}">${shiftUnlocked(next.id) ? "Clock in" : "Finish Linux first"}</a>
        <p class="muted">${shiftUnlocked(next.id) ? `About ${next.minutes} minutes. The clock only moves when you act, so take your time reading. New to this? Choose Shadow on the client file to watch your lead work it first.` : "This shift opens once you have worked your first shift or finished Linux. A shift you have already worked still opens."}</p>
      </section>
    </div>
    <section class="panel ag-pinned" aria-labelledby="ag-pin-h"><h2 id="ag-pin-h">Pinned by your lead</h2>
      <ol class="dk-msgs">${DESK.message({ from: next.lead.split(",")[0], role: (next.lead.split(",")[1] || "Shift lead").trim(), at: next.startsAt, photo: next.leadPhoto, html: `<p>${gloss((next.briefing.match(/[^.!?]+[.!?]+/g) || [next.briefing]).slice(0, 2).join(" ").trim(), 2)}</p>` })}</ol></section>
    <section class="panel"><h2>The rota</h2>
      <ol class="ag-rota">${shifts.map(sh => `<li><span class="mono ag-rota-when">${esc(day(sh.date))} · ${esc(sh.startsAt)}</span><b>${esc(sh.client)}</b><span class="muted">${esc(sh.title.split(":")[0])}, ${sh.minutes} min</span>
        <span class="ag-rota-st">${rec(sh.id) ? `✓ ${rec(sh.id).best} of ${rec(sh.id).total} checks${rec(sh.id).own ? "" : " (guided)"}` : shiftUnlocked(sh.id) ? (!worked && sh.id === shifts[0].id ? "Start here" : "Open") : "After shift 1 or Linux"}</span><a class="btn ghost" href="#agency-${esc(shiftUnlocked(sh.id) ? sh.id : firstShiftOf(sh.id))}">${rec(sh.id) ? "Work it again" : shiftUnlocked(sh.id) ? "Clock in" : "Work shift 1 first"}</a></li>`).join("")}
        <li class="ag-rota-soon"><span class="mono ag-rota-when">COMING</span><b>More shifts are being written</b><span class="muted">Each one a new client and new alerts</span></li></ol></section>
    <section class="panel"><h2>How a shift works</h2>
      <ol class="ag-steps">
        <li><b>Clock in</b><span>Tap your badge. Your shift lead briefs you and hands you the client file.</span></li>
        <li><b>Choose how to work</b><span>Shadow (watch your lead do it, step by step), Guided (hints as you go) or On your own.</span></li>
        <li><b>Work the queue</b><span>Open each alert and search the logs behind it. Most are noise; some aren't.</span></li>
        <li><b>Ask other teams</b><span>You can't fix everything yourself. Ask, give a reason, and wait for replies.</span></li>
        <li><b>Hand over and clock out</b><span>Close every alert with evidence, leave notes for the next shift, and get your report.</span></li></ol>
      <p class="muted">${(fb => fb ? `The Agency is a pilot. <a href="${esc(fb)}"${fb.startsWith("#") ? "" : ' target="_blank" rel="noopener"'}>Tell us what you think${fb.startsWith("#") ? "" : " ↗"}</a>` : "")(feedbackHref("PATCH//AGENCY"))}</p></section>
  </div>`;
};
// The service desk's own section (9 Dec, the owner: its own tab, like the Agency). The three helpdesk labs are its
// shifts, one per support line; this page is the front door: the career ladder, your next queue, how a ticket works,
// and what to say about it in an interview. Each line's tickets come from its lab body (loaded on open, then cached).
const DESK_LINES = {
  1: { job: "Service desk analyst", titles: "Service desk analyst, IT support technician, helpdesk analyst", rights: "Reset and unlock accounts, follow the knowledge base, log and route every call" },
  2: { job: "2nd line support engineer", titles: "2nd line support engineer, desktop support engineer", rights: "Admin rights on PCs and accounts, group policy, DHCP, visits to desks" },
  3: { job: "3rd line engineer", titles: "3rd line engineer, infrastructure engineer, systems administrator", rights: "Servers, networks and applications, root causes, changes and suppliers" },
};
// What each line teaches, as you'd say it to an interviewer. Each claim is something its lab marks.
const DESK_SAY = [
  [1, "I set priority from impact and urgency, so a possibly stolen login is a P1 even though one person rang, and the chief executive's camera stays a P3."],
  [1, "Before I unlock or reset anything, I check it's really them by calling back on the number in the directory. I never ask for a password."],
  [1, "When many people report the same fault, I link their tickets to the major incident instead of troubleshooting it again."],
  [1, "When I pass a ticket on, my note says what I found and what I tried, so the next line doesn't start again."],
  [2, "I find why it happens before fixing it: gpresult for a missing drive, the DHCP scope when half an office can't get online."],
  [2, "If last night's change broke something, I follow that change's own backout plan rather than editing the live server on a hunch."],
  [3, "I look for the root cause and raise a problem record, so the same fault stops coming back."],
  [3, "If an application fault is really a security hole, I report it to the supplier and tell the security team, not just work around it."],
];
// Pure (tested in page.test): where the learner is on the ladder. labs: the helpdesk labs, steps: P.labSteps, done: P.labs.
function deskStatus(labs, steps = {}, done = {}) {
  const lines = [...labs].sort((a, b) => a.line - b.line).map(l => {
    const ids = new Set((l.tickets || []).map(t => t.id));
    const closed = new Set((Array.isArray(steps[l.id]) ? steps[l.id] : []).filter(id => ids.has(id))).size;
    return { id: l.id, line: Number(l.line), title: l.title, total: ids.size, closed, worked: !!done[l.id] };
  });
  const top = lines.filter(l => l.worked).reduce((a, l) => Math.max(a, l.line), 0);
  const next = lines.find(l => !l.worked) || lines[0] || null;
  return { lines, top, next, rank: top ? DESK_LINES[top]?.job || "Analyst" : "Trainee", worked: lines.filter(l => l.worked).length };
}
// Work (15 Dec, the owner's five tabs): the two jobs you can do here, side by side. The service desk (1st to 3rd line
// support) and the Agency (a security operations centre). Reads only the light copies, so it opens at once.
function workStatus(labs, agency, done = {}, rec = {}) {
  const desk = [...labs].sort((a, b) => a.id.localeCompare(b.id)), worked = desk.filter(l => done[l.id]).length;
  const nextDesk = desk.find(l => !done[l.id]) || desk[0] || null;
  const shifts = agency || [], shiftsDone = shifts.filter(sh => rec[sh.id]).length;
  const nextShift = shifts.find(sh => !rec[sh.id]) || shifts[0] || null;
  return { desk: { total: desk.length, worked, next: nextDesk, line: nextDesk ? desk.indexOf(nextDesk) + 1 : 0 },
    agency: { total: shifts.length, worked: shiftsDone, next: nextShift, rank: shiftsDone ? "Analyst, tier 1" : "Trainee analyst" } };
}
VIEWS.work = () => {
  const st = workStatus(DATA.labs.filter(l => l.kind === "helpdesk"), DATA.agency, P.labs || {}, P.agency || {});
  const lineName = n => ["", "1st line", "2nd line", "3rd line"][n] || "";
  const sh = st.agency.next, img = sh?.clientImage;
  const card = (o) => `<article class="wk-card">
      <div class="wk-media"><img src="${esc(o.img)}" alt="" loading="lazy" width="${o.w}" height="${o.h}"><span class="wk-tag">${esc(o.tag)}</span></div>
      <div class="wk-body"><p class="eyebrow">${esc(o.eyebrow)}</p><h2>${esc(o.title)}</h2><p>${esc(o.text)}</p>
        <dl class="wk-stats">${o.stats.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
        <div class="wk-go"><a class="btn brand" href="${esc(o.go)}">${esc(o.cta)}<span class="sr-only">: ${esc(o.title)}</span> →</a><a class="link-btn" href="${esc(o.hub)}">${esc(o.hubText)}</a></div></div>
    </article>`;
  main.innerHTML = `<div class="view wk-hub">
    <div class="view-head"><h1>Do the job</h1><p>Two desks, two careers. Take calls on the service desk, or watch clients' systems in a security operations centre. Fictional companies, real tools and logs.</p></div>
    <div class="wk-grid">
      ${st.desk.total ? card({ img: "img/cards/service-desk-" + st.desk.line + ".webp", w: 1200, h: 600, tag: "IT support",
        eyebrow: "The service desk", title: "Take the calls",
        text: "Staff ring and email when IT gets in their way. Set priorities, ask the right questions, fix what your line can and pass the rest on.",
        stats: [["Lines worked", `${st.desk.worked} of ${st.desk.total}`], ["Next", lineName(st.desk.line)]],
        go: "#lab-" + st.desk.next.id, cta: st.desk.worked ? "Take the next line" : "Start on 1st line", hub: "#service-desk", hubText: "The support lines" }) : ""}
      ${sh ? card({ img: img?.small || img?.src || "", w: 800, h: img ? Math.round(800 * img.height / img.width) : 280, tag: "Security operations",
        eyebrow: "PATCH//AGENCY", title: "Work a shift",
        text: "Read the alerts, work out what's real, get other teams to act, and hand over to the next shift.",
        stats: [["Shifts worked", `${st.agency.worked} of ${st.agency.total}`], ["Your rank", st.agency.rank], ["Next shift", sh.client || sh.title]],
        go: "#agency-" + sh.id, cta: st.agency.worked ? "Clock in" : "Clock in for your first shift", hub: "#agency", hubText: "Your badge and the rota" }) : ""}
    </div>
    <p class="muted wk-note">Many security analysts start on the service desk: the Agency is the next desk along.</p>
  </div>`;
};
VIEWS["service-desk"] = () => {
  const labs = DATA.labs.filter(l => l.kind === "helpdesk");
  if (!labs.length) { main.innerHTML = `<div class="view"><div class="empty">No service desk shifts yet.</div></div>`; return; }
  main.innerHTML = `<div class="view sd-hub" id="sd-root"><div class="empty">Opening the service desk…</div></div>`;
  Promise.all(labs.map(l => loadFull("labs", l))).then(full => {
    if (parseRoute().path !== "service-desk" || !$("sd-root")) return;
    $("sd-root").innerHTML = deskHubHtml(full, deskStatus(full, P.labSteps, P.labs));
  }).catch(() => { if ($("sd-root")) $("sd-root").innerHTML = lazyFailHtml("the service desk"); });
};
function deskHubHtml(labs, st) {
  const lab = id => labs.find(l => l.id === id), next = lab(st.next.id), org = String(next.org || "").replace(/\s*\(fictional\)$/, "");
  const lineName = n => ["", "1st line", "2nd line", "3rd line"][n] || "";
  const rung = l => {
    const info = DESK_LINES[l.line] || {}, here = l.id === st.next.id && !l.worked;
    const state = l.worked ? `✓ Worked: ${l.total} of ${l.total} tickets` : l.closed ? `${l.closed} of ${l.total} tickets closed` : `${l.total} tickets`;
    return `<li class="sd-rung${l.worked ? " done" : ""}${here ? " here" : ""}">
      <span class="sd-rung-no" aria-hidden="true">${l.line}</span>
      <div class="sd-rung-body"><h3>${lineName(l.line)}${here ? ' <span class="sd-here">You are here</span>' : ""}</h3>
        <p class="sd-titles">${esc(info.titles || "")}</p>
        <p><b>Your rights:</b> ${esc(info.rights || "")}</p>
        <p class="sd-state">${esc(state)} · ${lab(l.id).minutes} min</p></div>
      <a class="btn ${here ? "brand" : "ghost"}" href="#lab-${esc(l.id)}">${l.worked ? "Work it again" : l.closed ? "Carry on" : "Take the desk"}<span class="sr-only">: ${lineName(l.line)}</span></a></li>`;
  };
  const queue = (next.tickets || []).map(t => `<li><span class="mono sd-q-at">${esc(t.at)}</span><span class="dk-ref">${esc(t.ref)}</span>
    <b>${esc(t.title)}</b><span class="muted">${esc(t.user?.name || "")}, ${esc(t.user?.role || "")} · ${esc(t.channel)}</span></li>`).join("");
  const said = DESK_SAY.map(([n, text]) => `<li class="${st.lines.find(l => l.line === n)?.worked ? "done" : ""}"><span class="sd-say-line">${lineName(n)}</span><p>“${esc(text)}”</p>
    ${st.lines.find(l => l.line === n)?.worked ? '<span class="sd-say-st">✓ You\'ve done this</span>' : ""}</li>`).join("");
  return `<header class="sd-hero"><p class="eyebrow">The service desk</p>
      <h1>${esc(org || "The service desk")} IT</h1>
      <p>Staff ring, email and log tickets when IT gets in their way. You take the calls: set each ticket's priority, ask the right questions, fix what your line can and pass the rest on with notes the next person can use.</p></header>
    ${safeNote("fictional")}
    <div class="sd-grid">
      <section class="panel sd-ladder-panel" aria-labelledby="sd-ladder-h"><h2 id="sd-ladder-h">Climb the support lines</h2>
        <p class="muted">Most IT careers start on 1st line. Each line up has more rights and gets the harder tickets.</p>
        <ol class="sd-ladder">${st.lines.map(rung).join("")}</ol>
        <dl class="sd-stats"><div><dt>Your role</dt><dd>${esc(st.rank)}</dd></div><div><dt>Lines worked</dt><dd>${st.worked} of ${st.lines.length}</dd></div></dl></section>
      <section class="panel sd-next" aria-labelledby="sd-next-h">
        <div class="sd-clock" aria-hidden="true"><span>${esc(lineName(next.line).toUpperCase())}</span><b>${esc(next.start || "09:00")}</b><span>${st.lines.find(l => l.id === next.id)?.worked ? "WORKED BEFORE" : "NEXT SHIFT"}</span></div>
        <h2 id="sd-next-h">${esc(next.title)}</h2>
        <p>${esc(next.card || "")}</p>
        <h3 class="sd-q-h">Waiting in the queue</h3>
        <ol class="sd-queue">${queue}</ol>
        <a class="btn brand" href="#lab-${esc(next.id)}">Take the desk</a>
        <p class="muted">About ${next.minutes} minutes. The clock only moves when you act. Hints and "Show me how" are on every ticket.</p></section>
    </div>
    <section class="panel"><h2>How a ticket works</h2>
      <ol class="ag-steps">
        <li><b>Set the priority</b><span>Impact (how many people) and urgency (how soon it hurts) give P1 to P4. Work the P1 first.</span></li>
        <li><b>Ask</b><span>Ask the user what you need to know. Some questions are risky: never ask for a password.</span></li>
        <li><b>Look it up</b><span>Check the directory, the event logs, the knowledge base and the status page.</span></li>
        <li><b>Act within your line</b><span>Fix what your rights allow. A step above your line is refused: pass it on instead.</span></li>
        <li><b>Close and reply</b><span>Resolve it, link it to a major incident or escalate it with a note, then tell the user what happens next.</span></li></ol></section>
    <section class="panel sd-say" aria-labelledby="sd-say-h"><h2 id="sd-say-h">Say it in an interview</h2>
      <p class="muted">Interviewers for support roles ask how you'd handle a ticket. These are the habits each line marks you on. Say them once you've done them.</p>
      <ul class="sd-says">${said}</ul></section>
    <section class="panel"><h2>Where this leads</h2>
      <ul class="sd-leads">
        <li><a href="#path-it-support">The IT Support path</a><span class="muted">Lessons and labs around the desk, in order</span></li>
        <li><a href="#cert-a-plus-core-2">CompTIA A+ Core 2</a><span class="muted">The exam that covers ticketing, change management and Windows support</span></li>
        <li><a href="#agency">PATCH//AGENCY</a><span class="muted">Many security analysts start on the service desk. This is the next desk along.</span></li>
        <li><a href="#careers">Career paths</a><span class="muted">What IT support leads to</span></li></ul></section>`;
}
// A PATCH//AGENCY shift. Part-way, it's saved on this device (pn-shift:<id> in localStorage: the actions taken, which the
// shift's rules replay and check, so an edited save can't do more than a learner could). A convenience like pn-last, not
// progress: it isn't exported. If storage is blocked, route() asks before leaving (agencyShift.inProgress).
let agencyShift = null;
const shiftSave = {
  read: id => { try { return JSON.parse(localStorage.getItem("pn-shift:" + id) || "null"); } catch { return null; } },
  write: (id, v) => { try { v ? localStorage.setItem("pn-shift:" + id, JSON.stringify({ ...v, at: todayStr() })) : localStorage.removeItem("pn-shift:" + id); return true; } catch { return false; } },
};
function agencyView(id, { shadow = false } = {}) {
  const sh = SHIFT(id); if (!sh) return notFound(VIEWS.agency);
  if (!shiftUnlocked(id)) {
    main.innerHTML = `<div class="view"><article class="article">
      <a class="link-btn" href="#agency">← The Agency</a>
      <h1>${esc(sh.title)}</h1>
      <p class="hook">This shift opens once you have worked your first shift, or finished Linux.</p>
      <p>Your first shift is open now. Or finish <a href="#path-linux">Linux</a>: the stops are tasks at a prompt, with no list of commands to copy.</p>
      <div class="row"><a class="btn brand" href="#agency-${esc(firstShiftOf(id))}">Work your first shift →</a><a class="btn ghost" href="#path-linux">Start Linux</a></div>
    </article></div>`;
    return;
  }
  main.innerHTML = `<div class="view view-wide" id="agency-root"><div class="empty">Loading the shift…</div></div>`;
  Promise.all([import("./js/agency/ui.js"), loadFull("agency", sh)]).then(([ui]) => {
    if (parseRoute().path !== "agency/" + id) return;
    agencyShift = ui.mount($("agency-root"), sh, {
      done: !!(P.agency || {})[id], shadow,
      resume: shiftSave.read(id), onSave: v => shiftSave.write(id, v),
      onAgain: opts => agencyView(id, opts),
      feedback: feedbackHref("Agency " + sh.title),
      onComplete: rep => {
        P.agency = P.agency || {};
        const prev = P.agency[id], first = !prev;
        P.agency[id] = { d: prev?.d || todayStr(), best: Math.max(prev?.best || 0, rep.passed), total: rep.checks.length, own: !!prev?.own || rep.level !== "guided" };
        if (first) award(sh.xp, `PATCH//AGENCY: ${sh.title}`); else progressChanged();
        celebrate("Shift complete!", first ? `${sh.title} · +${sh.xp} XP` : `${rep.passed} of ${rep.checks.length} checks passed`);
      },
    });
  }).catch(() => {
    $("agency-root").innerHTML = `<div class="empty">Couldn't load the shift code (js/agency/ui.js). If you opened the file directly, preview with <span class="mono">python3 build.py --offline --serve</span>.</div>`;
  });
}
const LEAVE_SHIFT = "Leave this shift? This browser isn't letting the site save it, so you'll start again next time.";
addEventListener("beforeunload", e => { if (agencyShift?.inProgress && main.contains($("agency-root"))) e.preventDefault(); });
function missionView(id) {
  const m = MISSION(id); if (!m) return notFound(VIEWS.missions);
  main.innerHTML = `<div class="view" id="mission-root"><div class="empty">Loading mission…</div></div>`;
  Promise.all([import("./js/missions/ui.js"), loadFull("missions", m)]).then(([ui]) => {
    if (parseRoute().path !== "missions/" + id) return;  // the learner navigated away while it loaded
    const next = m.next && MISSION(m.next);
    const root = $("mission-root");
    ui.mount(root, m, {
      doneModes: Object.keys((P.missions || {})[id] || {}),
      next: next ? { id: next.id, title: next.title } : null,
      onComplete: mode => {
        P.missions = P.missions || {}; P.missions[id] = P.missions[id] || {};
        const first = !P.missions[id][mode];
        if (first) { P.missions[id][mode] = todayStr(); award(m.modes[mode].xp, `Mission: ${m.title} (${m.modes[mode].label})`); }
        celebrate(`${m.modes[mode].label} complete!`, first ? `${m.title} · +${m.modes[mode].xp} XP` : m.title);
        showDoneCard("mission", m, `${m.modes[mode].label} mode complete`);
      },
    });
    topicTop(root, pageTopic(m), "diagnose");
  }).catch(() => {
    $("mission-root").innerHTML = `<div class="empty">Couldn't load the mission code (js/missions/ui.js). If you opened the file directly, preview with <span class="mono">python3 build.py --offline --serve</span>.</div>`;
  });
}
// A lab's safety notes (content/safety.json): "safety": key or [keys]; terminal labs get "Show me how" steps for their kind.
const labSafety = (l, compact) => [].concat(l.safety || []).map(k => safeNote(k, { how: l.kind, compact })).join("");
const MODULE_LABS = ["parts", "raid", "cablerun", "shareperms", "cleanpc", "switchdef", "routes", "account", "sort", "bits", "mitm", "synflood", "api", "privesc", "peel", "finding", "attackpath", "pcpower", "pcfault", "printroom", "bench", "showroom", "hands", "manner", "osi", "terminal", "cmd", "topology", "ports", "subnet", "nettools", "handshake", "wiring", "wiretap", "vlan", "hashing", "netbuilder", "perms", "journey", "corridor", "firewall", "vishing", "sqli", "sysbuild", "secbuild", "helpdesk", "decoy", "supplier", "evidence"];  // labs with their own module in static/js/labs/<kind>.js
const simplificationNote = l => l.simplification ? `<details class="tbl simplification"><summary>How this differs from real life</summary><p>${esc(l.simplification)}</p></details>` : "";
function moduleLab(l, soft = "") {
  // Only a tool path (Linux, Windows, Python) owns its labs; a lab that is also a stop on an exam route stays a tool stop.
  const guidedPath = DATA.paths.find(p => p.guided && (p.steps || []).some(step => step.id === l.id));
  const toolPath = DATA.paths.find(p => p.tool && (p.steps || []).some(step => step.id === l.id));
  const ownerPath = guidedPath || toolPath;
  const tab = parseRoute().tab;
  const backHref = tab === "build" ? "#build" : tab === "service-desk" ? "#service-desk" : ownerPath ? `#path-${esc(ownerPath.id)}` : "#missions";
  const backLabel = tab === "build" ? "Build" : tab === "service-desk" ? "The service desk" : ownerPath ? ownerPath.title : "Practise";
  main.innerHTML = `<div class="view" id="lab-root"><div class="empty">Loading lab…</div></div>`;
  import(`./js/labs/${l.kind === "cmd" ? "terminal" : l.kind}.js`).then(mod => {
    if (parseRoute().path !== "missions/" + l.id) return;
    mod.mount($("lab-root"), l, {
      solved: P.labSteps[l.id] || [],
      onPart: part => { P.labSteps[l.id] = [...new Set([...(P.labSteps[l.id] || []), part])]; saveP(); },
      onUnpart: part => { P.labSteps[l.id] = (P.labSteps[l.id] || []).filter(x => x !== part); saveP(); },
      onComplete: () => completeLab(l),
      onReset: () => resetLab(l.id),
      backHref,
      backLabel,
    });
    topicTop($("lab-root"), pageTopic(l), labStage(l));
    if (soft) { const head = $("lab-root").querySelector(".view-head"); head ? head.insertAdjacentHTML("afterend", soft) : $("lab-root").insertAdjacentHTML("afterbegin", soft); }
    // Standard point 5 (5 Dec audit A9): what's simplified is said. Most modules show it themselves; this adds it for those
    // that don't (the OSI, ports, subnetting, firewall and vishing labs among them).
    if (!$("lab-root").querySelector(".simplification")) ($("lab-root").querySelector(".nb-lab, .view") || $("lab-root")).insertAdjacentHTML("beforeend", simplificationNote(l));
    const connections = connectionPanel(l.id, "lab");
    if (connections) ($("lab-root").querySelector(".nb-lab, .view") || $("lab-root")).insertAdjacentHTML("beforeend", connections);  // labs with their own wrapper (the SQL shop) take it at the end
    // The note sits just above the terminal (where the "is this my real computer?" worry starts), else under the title.
    const notes = labSafety(l), at = $("lab-root").querySelector(".term-grid");
    if (notes) at ? at.insertAdjacentHTML("beforebegin", notes) : $("lab-root").querySelector(".view-head")?.insertAdjacentHTML("afterend", notes);
  }).catch(() => { $("lab-root").innerHTML = `<div class="empty">Couldn't load this lab. If you opened the file directly, preview with <span class="mono">python3 build.py --offline --serve</span>.</div>`; });
}
function completeLab(l) {
  if (P.labs[l.id]) { celebrate("Lab complete!", `${l.title} · practised again`); saveP(); }
  else { P.labs[l.id] = todayStr(); award(LAB_XP, `Lab complete: ${l.title}`); celebrate("Lab complete!", `${l.title} · +${LAB_XP} XP`); }
  showDoneCard("lab", l, "Lab complete");
}
// Clear a lab's answers so it can be practised again (XP is only ever awarded once).
// A terminal lab's part-way save (static/js/labs/labsave.js, pn-labrun:<id>) goes too, so it opens fresh.
function resetLab(id) { P.labSteps[id] = []; saveP(); try { localStorage.removeItem("pn-labrun:" + id); } catch { /* storage blocked */ } route(); }
const norm = v => String(v || "").trim().toLowerCase().replace(/^["'<]+|[">']+$/g, "");
// A lab's "picture first" panel. `visual.kind` picks the renderer (all are loaded on demand, like a lesson's
// concept/explainer): a chart from numbers, a concept graphic, one of the interactive explainers, or a bespoke
// case drawing in caseart.js. `here` guards against the learner having navigated away before the import resolves.
function mountVisual(v, here) {
  if (!$("lab-visual")) return;
  const done = render => { const t = $("lab-visual"); if (here() && t) render(t); };
  const fail = () => { const t = $("lab-visual"); if (t) t.innerHTML = `<div class="empty">Couldn't load the picture.</div>`; };
  const dispatch = {
    concept: () => import("./js/concept.js").then(c => done(t => c.mount(t, v.concept))),
    explainer: () => import("./js/explainers.js").then(x => done(t => x.mount(t, v.name, { ...(v.opts || {}), head: false }))),
    chart: () => import("./js/chart.js").then(ch => done(t => ch.mount(t, v.chart))),
  };
  (dispatch[v.kind] || (() => import("./js/caseart.js").then(a => done(t => a.mount(t, v)))))().catch(fail);
}
// Evidence labs are authored with the right answer mostly second, so options are mixed before they're shown: seeded by
// lab and question, so the order is the same on every visit and redraw, but differs from question to question.
const labSeed = (id, i) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7 + i * 101);
// "Stuck?" on a lab question (30 Nov, the owner: hints across the board, ending with the answer): the help it offers,
// in order, from what the question already has. The answer is only ever highlighted: choosing it still shows why.
// Documents read as documents (30 Nov, the owner: "thrown into a CLI terminal looking type activity" in a beginner's first
// lab). A doc lab's evidence (incident logs, registers, rules of engagement, notes) is parsed into its parts and shown as a
// readable page: title, key: value lines, headings, one card per ID'd entry (INC-01, R1, PR-101, Day 3, FINDING 2...) with
// its date or scores as chips, and indented lists. Real tool output (logs) and scripts (artifact.mono) stay monospaced,
// because reading those is the skill. Pure; tested in page.test.
const DOC_ID = /^((?:[A-Z]{1,4}-[A-Z0-9]{1,4})|(?:[A-Z]{1,2}\d{1,3})|(?:(?:Day|DAY|CASE|NEED|EVENT|FINDING|INCIDENT|ADVISORY|INTRUSION|STEP|STAGE|OPTION|SCENARIO|REQUEST|TICKET|ASSET|CHANGE)\s+(?:\d{1,3}|[A-Z])))(?=[\s,:.]|$)(.*)$/;
const cutRow = (line, at) => at.map((k, i) => line.slice(k, at[i + 1] ?? line.length).trim());
function docBlocks(text) {
  const out = []; let last = null;
  const lines = String(text || "").replace(/\r/g, "").split("\n");
  for (const [n, raw] of lines.entries()) {
    const line = raw.replace(/\s+$/, ""), t = line.trim();
    if (!t) { last = null; continue; }
    if (!out.length && !DOC_ID.test(t)) { out.push({ type: "title", text: t }); continue; }
    // A table: a header row of column names (two spaces or more apart) over ID'd rows. Cells are cut at the header's
    // column positions, so they stay under their own column; an indented line adds to the row above's last cell.
    if (last?.type === "table" && /^\s/.test(line)) { const row = last.rows.at(-1), ind = line.length - line.trimStart().length, k = Math.max(0, last.at.findLastIndex(a => a <= ind)); row[k] = row[k] ? `${row[k]} ${t}` : t; continue; }
    if (last?.type === "table" && DOC_ID.test(t)) { last.rows.push(cutRow(line, last.at)); continue; }
    const cols = t.split(/\s{2,}/), nxt = (lines.slice(n + 1).find(x => x.trim()) || "").trim();
    if (!/^\s/.test(line) && cols.length >= 3 && cols.every(c => /^[A-Z(]/.test(c) && c.length <= 24) && DOC_ID.test(nxt)) {
      const at = []; let from = 0; for (const c of cols) { const k = line.indexOf(c, from); at.push(k); from = k + c.length; }
      last = { type: "table", head: cols, at, rows: [] }; out.push(last); continue;
    }
    const indented = /^\s/.test(line), bullet = t.match(/^[-•*]\s+(.*)$/);
    if (indented || bullet) {
      if (last?.type === "item" && !bullet) { last.body = last.body ? `${last.body} ${t}` : t; continue; }
      if (last?.type === "list") { last.items.push(bullet ? bullet[1] : t); continue; }
      last = { type: "list", items: [bullet ? bullet[1] : t] }; out.push(last); continue;
    }
    const id = t.match(DOC_ID);
    if (id) {
      const parts = id[2].replace(/^[\s,:.]+/, "").split(/\s{2,}/).filter(Boolean);
      const longest = parts.reduce((a, b, k) => (b.length > parts[a].length ? k : a), 0);
      let txt = parts[longest] || "", meta = parts.filter((_, k) => k !== longest);
      const next = lines[n + 1] || "";
      if (parts.length === 1 && txt.length <= 26 && !/[.!?]$/.test(txt) && /^\s+\S/.test(next) && !DOC_ID.test(next.trim())) { meta = [txt]; txt = ""; }
      if (parts.length === 1 && txt.length <= 26 && !/[.!?]$/.test(txt) && next.trim() && !/^\s/.test(next) && !DOC_ID.test(next.trim()) && !/^[A-Z0-9 ,&()'/-]+$/.test(next.trim())) { meta = [txt]; txt = ""; }
      last = { type: "item", id: id[1], meta, text: txt, body: "" }; out.push(last); continue;
    }
    if (/[A-Z]/.test(t) && !/[a-z]/.test(t) && t.length <= 64) { last = null; out.push({ type: "heading", text: t.replace(/:$/, "") }); continue; }
    const kv = t.match(/^([A-Z][A-Za-z ()/'-]{1,30}):\s+(\S.*)$/);
    if (kv) { last = null; out.push({ type: "kv", key: kv[1], value: kv[2] }); continue; }
    if (last?.type === "item" && !last.body && !last.text) { last.body = t; continue; }
    if (last?.type === "item") { last.body = last.body ? `${last.body} ${t}` : t; continue; }
    last = { type: "para", text: t }; out.push(last);
  }
  return out;
}
// Markup for the blocks. needle (from "Show me where") lights the blocks that hold it and marks the words.
function docHtml(blocks, needle = "", name = "") {
  const n = String(needle || "").toLowerCase().replace(/\s+/g, " ").trim(), has = (...xs) => !!n && xs.join(" ").toLowerCase().replace(/\s+/g, " ").includes(n);
  // Jargon is underlined (each term once per document); while "Show me where" is on, the needle is marked instead.
  const seen = new Set(), m = x => n ? markText(String(x), [n]) : gloss(String(x), 3, seen);
  const html = [];
  for (const b of blocks) {
    if (b.type === "title") html.push(`<h3 class="dv-title">${m(b.text)}</h3>`);
    else if (b.type === "heading") html.push(`<h4 class="dv-h${has(b.text) ? " hit" : ""}">${m(b.text)}</h4>`);
    else if (b.type === "kv") html.push(`<p class="dv-kv${has(b.key, b.value) ? " hit" : ""}"><b>${m(b.key)}:</b> ${m(b.value)}</p>`);
    else if (b.type === "para") html.push(`<p class="dv-p${has(b.text) ? " hit" : ""}">${m(b.text)}</p>`);
    else if (b.type === "list") html.push(`<ul class="dv-list">${b.items.map(x => `<li${has(x) ? ' class="hit"' : ""}>${m(x)}</li>`).join("")}</ul>`);
    else if (b.type === "table") html.push(`<div class="dv-tablewrap"><table class="dv-table"><thead><tr>${b.head.map(h => `<th scope="col"${has(h) ? ' class="hit"' : ""}>${m(h)}</th>`).join("")}</tr></thead><tbody>${b.rows.map(r => `<tr${has(...r) ? ' class="hit"' : ""}>${r.map((c, i) => `<td data-label="${esc(/[?:]$/.test(b.head[i]) ? b.head[i] : b.head[i] + ":")}">${m(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
    else if (b.type === "item") html.push(`<div class="dv-item${has(b.id, ...b.meta, b.text, b.body) ? " hit" : ""}"><div class="dv-ihead"><span class="dv-id">${m(b.id)}</span>${b.meta.map(x => `<span class="dv-meta">${m(x)}</span>`).join("")}</div>${b.text ? `<p class="dv-text">${m(b.text)}</p>` : ""}${b.body ? `<p class="dv-body">${m(b.body)}</p>` : ""}</div>`);
  }
  return `<div class="doc-view" aria-label="${esc(name || "Document")}">${html.join("")}</div>`;
}

const isDocView = l => l.artifact?.kind === "doc" && !l.artifact.mono;
// The situation, before anything else (30 Nov): the lab's intro, and for a newcomer why it matters and how the page works.
function labBrief(l) {
  if (!l.intro) return "";
  const how = l.artifact?.kind === "headers" ? "Read the email below" : isDocView(l) ? "Read the document below" : "Look through the evidence below";
  return `<section class="lab-brief" aria-label="Your job"><p class="lb-intro">${gloss(l.intro, 2)}</p>${l.why ? `<p class="lb-why"><b>Why this matters:</b> ${gloss(l.why, 2)}</p>` : ""}<p class="lb-how">${how}, then answer each question. Stuck? Every question has help.</p></section>`;
}
function stuckSteps(st) {
  return [st.hint && "hint", st.type === "choice" && st.options.length >= 3 && "rule", "answer"].filter(Boolean);  // "Show me where" has its own button on the question
}
const STUCK_LABEL = { hint: "Stuck? Get a hint", where: "Show me where to look", rule: "Rule one out", answer: "Show me the answer" };
const mixLabSteps = l => ({ ...l, steps: l.steps.map((st, i) => st.type === "choice" ? mixOptions(st, seededRand(labSeed(l.id, i))) : st) });
function labView(id) {
  if (!LAB[id]) return notFound(VIEWS.missions);
  const gate = toolLabOpen(id), mode = toolGateMode(gate, trailId());
  if (mode === "shut") return toolLabShut(LAB[id], gate);
  const soft = mode === "soft" ? softGateHtml(gate) : "";
  const extra = drillOpen(id);
  if (!extra.open) return toolLabShut(LAB[id], extra);
  if (LAB[id]._lazy) {  // its evidence or simulator loads on first open
    main.innerHTML = `<div class="view" id="lab-root"><div class="empty">Loading lab…</div></div>`;
    loadFull("labs", LAB[id]).then(() => { if (parseRoute().path === "missions/" + id) labView(id); })
      .catch(() => { if ($("lab-root")) $("lab-root").innerHTML = lazyFailHtml("this lab"); });
    return;
  }
  const l = LAB[id].steps ? mixLabSteps(LAB[id]) : LAB[id];
  if (l.kind === "cvss") return cvssLab(l);
  if (MODULE_LABS.includes(l.kind)) return moduleLab(l, soft);
  const solved = new Set(P.labSteps[id] || []);
  main.innerHTML = `<div class="view"><article class="article lesson">
    <a class="link-btn" href="#missions">← Practise</a>
    <header class="lesson-open"><p class="eyebrow">Lab · ${esc(l.track)} · ${l.minutes} min${l.level ? " · " + esc(l.level) : ""}</p><h1>${esc(l.title)}</h1></header>
    ${loopStrip(pageTopic(l), labStage(l))}
    ${soft}${labBrief(l)}
    ${labSafety(l, true)}
    ${l.artifact.kind === "headers" ? `<section class="lesson-mail">${MAIL.card({ headers: l.artifact.text, body: l.artifact.body, links: l.artifact.links }, { id: "lab-mail", views: ["message", "original"], org: "halcyonlabs.example", client: true })}</section>` : `<section class="panel screen"><div class="panel-title"><h2>${esc(l.artifact.name)}</h2><span class="muted mono" id="lab-n" style="font-size:0.78rem"></span></div>
      ${l.artifact.tree ? `<div class="row ev-views" role="group" aria-label="How to show the evidence"><button type="button" class="chip" data-ev-view="tree" aria-pressed="true">Tree</button><button type="button" class="chip" data-ev-view="raw" aria-pressed="false">Raw export</button></div><div id="lab-tree"><div class="empty">Drawing the tree…</div></div>` : ""}
      <div id="lab-anat"></div>
      <div id="lab-raw"${l.artifact.tree ? " hidden" : ""}>
      ${l.artifact.kind === "log" ? `<div class="row"><label class="sr" for="lab-f">Filter lines</label><span class="mono" style="color:var(--sun)">grep</span><input id="lab-f" type="search" placeholder="${esc(l.artifact.placeholder || "e.g. Failed password")}" autocomplete="off" spellcheck="false"></div>` : ""}
      ${isDocView(l) ? `<div id="lab-doc" tabindex="0" role="region" aria-label="${esc(l.artifact.name)}"></div>` : `<pre class="evidence" id="lab-pre" tabindex="0" aria-label="Evidence"></pre>`}</div></section>`}
    ${l.kind === "doc" ? `<section class="panel lab-matrix" id="lab-matrix" aria-label="Where each risk sits" hidden></section>` : ""}
    <section class="stack" id="lab-steps">${l.steps.map((st, i) => `<div class="panel lab-step ${solved.has(i) ? "got" : ""}" data-i="${i}">
      <div class="panel-title"><h2>Question ${i + 1}</h2>${solved.has(i) ? '<span class="eyebrow" style="color:var(--good)">Solved</span>' : ""}</div>
      <p class="q">${gloss(st.q, 3)}</p>${st.where ? `<button type="button" class="link-btn where" data-where="${i}">Show me where ↑</button>` : ""}
      ${st.type === "choice" ? `<div class="opts">${st.options.map((o, j) => `<button class="opt" data-j="${j}" ${solved.has(i) ? "disabled" : ""}>${esc(o)}</button>`).join("")}</div>`
        : `<form class="flag-form" data-form="${i}"><label class="sr" for="ans-${i}">Answer</label><input id="ans-${i}" autocomplete="off" spellcheck="false" ${solved.has(i) ? `value="${esc(st.answers[0])}" disabled` : ""}><button class="btn" type="submit" ${solved.has(i) ? "disabled" : ""}>Check</button></form>`}
      <div class="fb">${solved.has(i) ? `<div class="feedback"><b class="ok">Correct.</b> ${gloss(st.explain, 3)}</div>` : ""}</div>
      ${solved.has(i) ? "" : `<div class="stuck" aria-live="polite"><div class="stuck-said"></div><button type="button" class="link-btn" data-stuck="${i}">${STUCK_LABEL[stuckSteps(st)[0]]}</button></div>`}
    </div>`).join("")}</section>
    ${/* A picture that states the conclusion (visual.recap) waits until every question is answered (23 Dec audit: it sat under
         "How to read this" and gave the answers away). */ ""}
    ${l.visual?.recap ? `<details class="more-what" id="lab-recap" open${solved.size === l.steps.length ? "" : " hidden"}><summary>What you found, as a picture</summary><div id="lab-visual"><div class="empty">Loading…</div></div></details>` : ""}
    ${((l.visual && !l.visual.recap) || l.primer) ? `<details class="more-what"><summary>How to read this</summary>
      ${l.visual && !l.visual.recap ? `<div id="lab-visual"><div class="empty">Loading…</div></div>` : ""}
      ${l.primer ? `<h2>${esc(l.primer.title)}</h2><ul class="keys">${l.primer.keys.map(k => `<li>${keyIcon(k.icon)}<b>${gloss(k.label, 1)}</b><span>${esc(k.text)}</span></li>`).join("")}</ul>
        ${l.primer.results ? `<ul class="results">${l.primer.results.map(([w, m, tone]) => `<li class="${esc(tone)}"><b class="mono">${esc(w)}</b>${esc(m)}</li>`).join("")}</ul>` : ""}` : ""}
    </details>` : ""}
    <div class="row"><button class="btn ghost" data-reset-lab="${esc(id)}">↺ Reset answers</button><span class="muted">${P.labs[id] ? `Completed ${esc(P.labs[id])}.` : ""} Related: <a href="#lesson-${esc(l.lesson)}">${esc(LESSON[l.lesson]?.title || l.lesson)}</a></span></div>
    ${simplificationNote(l)}
    ${connectionPanel(id, "lab")}
  </article></div>`;
  if (l.visual) mountVisual(l.visual, () => parseRoute().path === "missions/" + id);
  const lines = l.artifact.text.split("\n");
  // LV: logview.js once loaded, for a log the reader can take apart (rows become buttons); null until then or otherwise.
  let anatomyLine = "", anatomyValue = "", LV = null;
  const drawLog = () => {
    const f = ($("lab-f")?.value || "").trim().toLowerCase();
    const shown = f ? lines.filter(x => x.toLowerCase().includes(f)) : lines;
    const mark = x => markText(x, [f, x === anatomyLine ? anatomyValue : ""].filter(Boolean));
    $("lab-pre").innerHTML = !shown.length ? "(no matching lines)" : LV ? LV.rowsHtml(shown, { mark }) : shown.map(mark).join("\n");
    if (LV) LV.press($("lab-pre"), anatomyLine);
    $("lab-n").textContent = `${shown.length} of ${lines.length} lines`;
  };
  const docBl = isDocView(l) ? docBlocks(l.artifact.text) : null;
  const drawDoc = (needle = "") => { $("lab-doc").innerHTML = docHtml(docBl, needle, l.artifact.name); $("lab-n").textContent = ""; };
  if ($("lab-doc")) drawDoc(); else if ($("lab-pre")) drawLog(); else MAIL.wire($("lab-mail").parentElement);
  // "Read this line" (10 Dec; replaced 20 Nov's "Read a line", which took apart one fixed line): every line of the log
  // that the reader recognises is a button, and the picked one is taken apart above the log (logread.js: coloured parts,
  // the five things to read first, every field's meaning, and a field guide for the whole log). It opens on the line
  // anatomy.js chose before. Selecting a part still finds it in the log. The reader only labels: a test checks it never
  // states a lab's answer (tests/logread.test.mjs).
  const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
  // A drawn process tree (malware-tree) reads lines too: each process and event is a button carrying its line's index
  // (proctree.js `at`), drawn as buttons once the reader is ready (readAt set), and kept in step with the raw rows.
  let PT = null, readAt = null;
  const pressTree = () => $("lab-tree")?.querySelectorAll("[data-pt-at]").forEach(b => b.setAttribute("aria-pressed", String(lines[b.dataset.ptAt] === anatomyLine)));
  const drawTree = () => { if (PT && $("lab-tree")) { PT.mount($("lab-tree"), l.artifact.text, { read: !!readAt }); pressTree(); } };
  if ($("lab-anat") && $("lab-f")) Promise.all([import("./js/logread.js"), import("./js/logview.js"), import("./js/labs/anatomy.js")]).then(([R, V, A]) => {
    const box = $("lab-anat"); if (!box || !V.readable(lines)) return;
    LV = V;
    let read = null;
    const show = (line, say) => {
      anatomyLine = line; anatomyValue = ""; read = R.parseLine(line);
      $("lab-read").innerHTML = R.readerHtml(read, { gloss: t => gloss(t, 2), pick: true });
      if (say) $("lab-said").textContent = V.sayGlance(read);
      pressTree();
    };
    box.innerHTML = `<details class="ln-anat" open><summary><b>Read this line</b> <span class="muted">${l.artifact.tree ? "Pick a process or event in the tree above, or a line in the raw export. Select a part to find it in the export." : "Pick any line in the log below. Select a part to find it there."}</span></summary>
      <div class="lr"><div id="lab-read"></div><p class="sr-only" id="lab-said" aria-live="polite"></p></div>
      ${R.guideHtml(lines, { gloss: t => gloss(t, 2) })}</details>`;
    show(A.readLine(l.artifact.text)?.line || lines.find(x => R.parseLine(x).format));
    drawLog();
    readAt = at => {
      if (!lines[at]) return;
      show(lines[at], true); drawLog();
      const r = $("lab-read").getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) $("lab-read").scrollIntoView({ block: "nearest", behavior: reduce() });
    };
    drawTree();
    V.wireRows($("lab-pre"), (b, { key }) => {
      const lit = !!anatomyValue;
      show(b.textContent, true);
      if (lit) { drawLog(); if (key) $("lab-pre").querySelector('.lr-row[aria-pressed="true"]')?.focus(); }
      const r = $("lab-read").getBoundingClientRect();
      if (!key && (r.bottom < 0 || r.top > innerHeight)) $("lab-read").scrollIntoView({ block: "nearest", behavior: reduce() });
    });
    box.addEventListener("click", e => {
      const b = e.target.closest("[data-anat-part]");
      if (!b || !read) return;
      const v = read.parts[Number(b.dataset.anatPart)].text.trim();
      anatomyValue = anatomyValue === v ? "" : v;
      box.querySelectorAll("[data-anat-part]").forEach(x => x.setAttribute("aria-pressed", String(x === b && !!anatomyValue)));
      if (anatomyValue) { $("lab-f").value = ""; evView("raw"); }
      drawLog();
      if (anatomyValue) $("lab-pre").querySelector("mark")?.scrollIntoView({ block: "nearest", behavior: reduce() });
    });
  }).catch(() => {});
  // A process-tree export (artifact.tree) opens drawn as a tree; "Raw export" shows the same text with the grep box.
  const evView = v => { if (!$("lab-tree")) return; $("lab-tree").hidden = v !== "tree"; $("lab-raw").hidden = v === "tree"; document.querySelectorAll("[data-ev-view]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.evView === v))); };
  if (l.artifact.tree) {
    import("./js/proctree.js").then(m => { PT = m; drawTree(); }).catch(() => evView("raw"));
    $("lab-tree").addEventListener("click", e => { const b = e.target.closest("[data-pt-at]"); if (b && readAt) readAt(Number(b.dataset.ptAt)); });
    document.querySelectorAll("[data-ev-view]").forEach(b => b.addEventListener("click", () => evView(b.dataset.evView)));
  }
  $("lab-f")?.addEventListener("input", drawLog);
  // A risk register in the evidence is plotted on the 5 x 5 heat map (concept.js parseRegister), blind (no scores or
  // appetite) until the questions in matrixReveal are answered, so the picture never gives the answers away (20 Nov).
  let matrixApi = null;
  const revealNow = () => (l.matrixReveal || l.steps.map((_, i) => i)).every(i => solved.has(i));
  if ($("lab-matrix")) import("./js/concept.js").then(m => {
    const r = m.parseRegister(l.artifact.text), box = $("lab-matrix"); if (r.items.length < 2 || !box) return;
    box.hidden = false;
    matrixApi = m.mount(box, { type: "matrix", title: "Where each risk sits", appetite: r.appetite, items: r.items, blind: !revealNow(),
      blindNote: "Each risk sits at its likelihood (up) and impact (across). Work out the scores yourself: the colours and the appetite line appear once you've answered the first two questions." });
  }).catch(() => {});
  const solve = (i, box) => {
    solved.add(i); P.labSteps[id] = [...solved];
    if (matrixApi && revealNow()) matrixApi.reveal();
    box.classList.add("got");
    box.querySelector(".fb").innerHTML = `<div class="feedback"><b class="ok">Correct.</b> ${gloss(l.steps[i].explain, 3)}</div>`;
    box.querySelectorAll("button, input").forEach(el => el.disabled = true);
    box.querySelector(".stuck")?.remove();
    if (solved.size === l.steps.length && $("lab-recap")) $("lab-recap").hidden = false;
    if (solved.size === l.steps.length) completeLab(l); else { saveP(); }
  };
  const miss = (i, box, msg) => { box.querySelector(".fb").innerHTML = `<div class="feedback"><b class="no">Not quite.</b> ${gloss(msg, 3)}</div>`; };
  // "Show me where": point at the evidence for a question. Emails open Original with the lines marked; logs are filtered.
  const showWhere = i => {
    const needle = l.steps[i].where;
    if ($("lab-mail")) { MAIL.highlight($("lab-mail"), needle); $("lab-mail").scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); $("lab-mail").querySelector(".em-raw")?.focus({ preventScroll: true }); }
    else if ($("lab-f")) { evView("raw"); $("lab-f").value = needle; drawLog(); $("lab-pre").scrollIntoView({ block: "start" }); $("lab-pre").focus({ preventScroll: true }); }
    // A document (no grep box): keep every line, mark the ones that matter.
    else if ($("lab-doc")) { drawDoc(needle); const hit = $("lab-doc").querySelector(".hit") || $("lab-doc"); hit.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); $("lab-doc").focus({ preventScroll: true }); }
    else if ($("lab-pre")) { $("lab-pre").innerHTML = lines.map(x => markText(x, [needle.toLowerCase()])).join("\n"); $("lab-pre").scrollIntoView({ block: "start" }); $("lab-pre").focus({ preventScroll: true }); }
  };
  const stuckAt = {};
  function stuck(i, box) {
    const st = l.steps[i], seq = stuckSteps(st), k = stuckAt[i] || 0, kind = seq[k], said = box.querySelector(".stuck-said");
    stuckAt[i] = k + 1;
    let msg = "";
    if (kind === "hint") msg = `<b>Hint:</b> ${gloss(st.hint, 3)}`;
    if (kind === "where") { showWhere(i); msg = "<b>Look here:</b> the lines that answer this are marked in the evidence above."; }
    if (kind === "rule") {
      const struck = [...box.querySelectorAll(".opt.ruled, .opt.wrong")].map(b => Number(b.dataset.j));
      const j = st.options.findIndex((_, x) => x !== st.answer && !struck.includes(x));
      const b = box.querySelector(`.opt[data-j="${j}"]`);
      if (b) { b.disabled = true; b.classList.add("ruled"); b.setAttribute("aria-label", `${b.textContent} (ruled out)`); msg = `<b>Ruled out:</b> ${esc(st.options[j])}. ${st.notes?.[j] ? gloss(st.notes[j], 3) : ""}`; }
      else msg = "<b>Only the answer and one other are left.</b> Look at the evidence again.";
    }
    if (kind === "answer") {
      if (st.type === "choice") { const b = box.querySelector(`.opt[data-j="${st.answer}"]`); b?.classList.add("reveal"); msg = "<b>The answer is highlighted.</b> Choose it to read why it's right."; }
      else msg = `<b>The answer:</b> <span class="mono">${esc(st.answers[0])}</span>. Type it in to read why.`;
    }
    said.insertAdjacentHTML("beforeend", `<p>${msg}</p>`);
    const btn = box.querySelector("[data-stuck]"), next = seq[k + 1];
    if (next) { btn.textContent = STUCK_LABEL[next]; btn.focus(); } else { btn.remove(); said.lastElementChild.tabIndex = -1; said.lastElementChild.focus(); }
  }
  $("lab-steps").addEventListener("click", e => {
    const sk = e.target.closest("[data-stuck]"); if (sk) return stuck(Number(sk.dataset.stuck), sk.closest(".lab-step"));
    const w = e.target.closest("[data-where]"); if (w) return showWhere(Number(w.dataset.where));
    const b = e.target.closest(".opt"); if (!b || b.disabled) return;
    const box = b.closest(".lab-step"), i = Number(box.dataset.i), st = l.steps[i];
    // A wrong pick says why that answer is tempting and why it's wrong (the step's `notes`), where one has been written.
    Number(b.dataset.j) === st.answer ? solve(i, box) : (b.classList.add("wrong"), miss(i, box, st.notes?.[Number(b.dataset.j)] || "Look at the evidence again."), globalThis.PN_miss?.(box));
  });
  $("lab-steps").addEventListener("submit", e => {
    e.preventDefault();
    const box = e.target.closest(".lab-step"), i = Number(box.dataset.i), st = l.steps[i];
    st.answers.map(norm).includes(norm(e.target.querySelector("input").value)) ? solve(i, box) : miss(i, box, st.hint || "Check the evidence and try again.");
  });
}

// CVSS 3.1 base score, per the FIRST specification (section 7.1 + Appendix A rounding).
const CVSS_METRICS = [
  ["AV", "Attack vector: where can the attacker be?", [["N", "Network (anywhere on the internet)"], ["A", "Adjacent (same local network)"], ["L", "Local (logged in on the machine)"], ["P", "Physical (hands on the device)"]]],
  ["AC", "Attack complexity", [["L", "Low (works reliably)"], ["H", "High (needs special conditions)"]]],
  ["PR", "Privileges required", [["N", "None (no login)"], ["L", "Low (a normal user account)"], ["H", "High (an admin account)"]]],
  ["UI", "User interaction", [["N", "None (nobody has to do anything)"], ["R", "Required (a victim must click or open something)"]]],
  ["S", "Scope: does the impact reach beyond the vulnerable part?", [["U", "Unchanged"], ["C", "Changed (e.g. the victim's browser)"]]],
  ["C", "Confidentiality impact (data read)", [["N", "None"], ["L", "Low (some data)"], ["H", "High (everything)"]]],
  ["I", "Integrity impact (data changed)", [["N", "None"], ["L", "Low (some data)"], ["H", "High (anything)"]]],
  ["A", "Availability impact (service down)", [["N", "None"], ["L", "Low (slower / partial)"], ["H", "High (fully down)"]]],
];
// The eight metrics as three plain questions (20 Nov, the owner: the idea at a glance), each answered in a sentence from
// the current picks. Pure; tested in page.test.
const CVSS_GROUPS = [
  ["reach", "How easy is it to reach?", ["AV", "PR", "UI"]],
  ["effort", "How hard is it to pull off?", ["AC"]],
  ["damage", "What does it break?", ["S", "C", "I", "A"]],
];
function cvssPlain(p) {
  const who = { N: "Anyone on the internet", A: "Someone on the same local network", L: "Someone already logged in on the machine", P: "Someone with hands on the device" }[p.AV];
  const login = { N: "with no login", L: "with a normal user account", H: "with an admin account" }[p.PR];
  const click = p.UI === "R" ? "but a victim has to click or open something" : "and nobody has to click anything";
  const hits = [{ L: "read some data", H: "read everything" }[p.C], { L: "change some data", H: "change anything" }[p.I], { L: "slow it down", H: "take it down" }[p.A]].filter(Boolean);
  const list = hits.length > 1 ? `${hits.slice(0, -1).join(", ")} and ${hits[hits.length - 1]}` : hits[0];
  return {
    reach: `${who}, ${login}, ${click}.`,
    effort: p.AC === "H" ? "It only works under special conditions." : "It works reliably, every time.",
    damage: (hits.length ? `They can ${list}.` : "Nothing is read, changed or taken down.") + (p.S === "C" ? " It reaches beyond the vulnerable part (scope changed)." : ""),
  };
}
// What to look for in a scenario when a metric is off (CVSS lab feedback): a question to ask of the text, never the value.
const CVSS_CLUES = {
  AV: "Where does the attacker have to be? Look for words like 'anyone on the internet', 'same Wi-Fi', 'logged in' or 'hands on'.",
  AC: "Does it work every time, or only under conditions the attacker can't control (timing, a race, a rare setting)?",
  PR: "Does the attacker need an account first? If so, an ordinary one or an admin one?",
  UI: "Does anyone other than the attacker have to click, open or approve something?",
  S: "Does the damage stay in the vulnerable software, or reach something else (a visitor's browser, the host under a VM)?",
  C: "What can the attacker read: nothing, some data, or everything?",
  I: "What can the attacker change: nothing, some data, or anything?",
  A: "Can the attacker slow the service, or take it down completely?",
};
// v30: CVSS 3.0 uses the same formula, but simply rounds up to one decimal (3.1 rounds carefully to avoid float errors).
function cvss31(v, v30 = false) {
  const W = { AV: { N: 0.85, A: 0.62, L: 0.55, P: 0.2 }, AC: { L: 0.77, H: 0.44 }, UI: { N: 0.85, R: 0.62 }, CIA: { H: 0.56, L: 0.22, N: 0 } };
  const pr = v.S === "C" ? { N: 0.85, L: 0.68, H: 0.5 } : { N: 0.85, L: 0.62, H: 0.27 };
  const iss = 1 - (1 - W.CIA[v.C]) * (1 - W.CIA[v.I]) * (1 - W.CIA[v.A]);
  const impact = v.S === "U" ? 6.42 * iss : 7.52 * (iss - 0.029) - 3.25 * Math.pow(iss - 0.02, 15);
  const expl = 8.22 * W.AV[v.AV] * W.AC[v.AC] * pr[v.PR] * W.UI[v.UI];
  if (impact <= 0) return 0;
  const roundup = v30 ? x => Math.ceil(Math.round(x * 100000) / 10000) / 10 : x => { const i = Math.round(x * 100000); return i % 10000 === 0 ? i / 100000 : (Math.floor(i / 10000) + 1) / 10; };
  return roundup(Math.min((v.S === "U" ? 1 : 1.08) * (impact + expl), 10));
}
const cvssSeverity = s => s === 0 ? "None" : s < 4 ? "Low" : s < 7 ? "Medium" : s < 9 ? "High" : "Critical";
// CVSS decoder ("bring your own evidence"): read any vector, check it, score 3.x, explain each part.
// Version 4.0 is decoded but not scored: its scores come from FIRST's lookup tables, so we link to their calculator.
const CVSS4_METRICS = [
  ["AV", "Attack vector", [["N", "Network"], ["A", "Adjacent"], ["L", "Local"], ["P", "Physical"]]],
  ["AC", "Attack complexity", [["L", "Low"], ["H", "High"]]],
  ["AT", "Attack requirements", [["N", "None"], ["P", "Present (needs special conditions)"]]],
  ["PR", "Privileges required", [["N", "None"], ["L", "Low"], ["H", "High"]]],
  ["UI", "User interaction", [["N", "None"], ["P", "Passive (just view something)"], ["A", "Active (click, open, run)"]]],
  ["VC", "Confidentiality (the vulnerable system)", [["H", "High"], ["L", "Low"], ["N", "None"]]],
  ["VI", "Integrity (the vulnerable system)", [["H", "High"], ["L", "Low"], ["N", "None"]]],
  ["VA", "Availability (the vulnerable system)", [["H", "High"], ["L", "Low"], ["N", "None"]]],
  ["SC", "Confidentiality (other systems)", [["H", "High"], ["L", "Low"], ["N", "None"]]],
  ["SI", "Integrity (other systems)", [["H", "High"], ["L", "Low"], ["N", "None"]]],
  ["SA", "Availability (other systems)", [["H", "High"], ["L", "Low"], ["N", "None"]]],
];
function readVector(str) {
  const raw = String(str || "").trim().replace(/^\(|\)$/g, "");
  const ver = (raw.match(/^CVSS:(3\.0|3\.1|4\.0)\//) || [])[1] || (/\bAu:/.test(raw) ? "2.0" : "");
  if (!ver) return { ok: false, error: "That doesn't look like a CVSS vector. They start with CVSS:3.1/, CVSS:3.0/ or CVSS:4.0/, like CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H." };
  if (ver === "2.0") return { ok: true, version: ver, metrics: parseVector(raw), defs: [], score: null, note: "This is CVSS version 2, retired in 2015. It's decoded below but not scored here; most databases now give a 3.1 or 4.0 score too." };
  const parts = raw.split("/").slice(1).filter(Boolean), metrics = {}, errors = [];
  for (const p of parts) {
    const [k, v] = p.split(":");
    if (k in metrics) errors.push(`${k} appears twice.`);
    metrics[k] = v;
  }
  const defs = ver === "4.0" ? CVSS4_METRICS : CVSS_METRICS;
  for (const [k, , opts] of defs) {
    if (!(k in metrics)) errors.push(`${k} is missing.`);
    else if (!opts.some(([v]) => v === metrics[k])) errors.push(`${k}:${metrics[k]} isn't a valid value (it can be ${opts.map(([v]) => v).join(", ")}).`);
  }
  if (errors.length) return { ok: false, error: `This vector has problems: ${errors.join(" ")}` };
  if (ver === "4.0") return { ok: true, version: ver, metrics, defs, score: null, note: "CVSS 4.0 scores come from lookup tables published by FIRST, so this page doesn't calculate one. The metrics are explained below; get the official score from FIRST's calculator." };
  const score = cvss31(metrics, ver === "3.0");
  return { ok: true, version: ver, metrics, defs, score, severity: cvssSeverity(score) };
}
function cvssToolView(h) {
  const raw = (h.match(/^cvss-decode\/(.+)$/) || [])[1] || "";
  let start = raw;
  try { start = decodeURIComponent(raw); } catch { /* a stray % in a shared link: show it as typed */ }
  const EX = [["Log4Shell (3.1)", "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:H/A:H"], ["A phishing-style bug (3.1)", "CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:U/C:H/I:N/A:N"], ["A local bug (4.0)", "CVSS:4.0/AV:L/AC:L/AT:N/PR:L/UI:N/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N"]];
  main.innerHTML = `<div class="view"><div class="view-head"><a class="link-btn" href="#missions">← Practise</a><div class="eyebrow">Tool · your own evidence</div><h1>CVSS decoder</h1>
    <p>Paste a ${gloss("CVSS", 1)} vector from an advisory and see what each part means, with the score.</p></div>
    ${safeNote("cvss")}
    <section class="panel hc-in"><label for="cv-in" class="sr-only">CVSS vector</label><input id="cv-in" class="mono cv-in" placeholder="CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H" autocomplete="off" spellcheck="false" value="${esc(start)}">
      <div class="row"><button class="btn brand" type="button" id="cv-go">Decode</button><span class="muted hc-try">or try:</span>${EX.map(([l, v]) => `<button class="chip" type="button" data-cv="${esc(v)}">${esc(l)}</button>`).join("")}</div></section>
    <div id="cv-out" aria-live="polite"></div>
    ${toolNext([["#lab-cvss-builder", "Score it yourself: the CVSS lab"], ["#lab-patch-first", "Which one do you patch first?"], ["#cves", "This week's CVEs"]])}</div>`;
  const run = () => {
    const v = $("cv-in").value.trim(), r = readVector(v);
    if (v) history.replaceState(null, "", "#cvss-decode/" + encodeURIComponent(v));
    if (!r.ok) { $("cv-out").innerHTML = `<div class="feedback"><b class="no">Not quite.</b> ${esc(r.error)}</div>`; return; }
    const plain = decodeVector(v.replace(/^CVSS:[\d.]+\//, "")) || [];
    const sev = (r.severity || "").toLowerCase();
    $("cv-out").innerHTML = `<section class="panel cv-res">
      ${r.score != null ? `<div class="cv-score ${esc(sev)}"><b>${r.score.toFixed(1)}</b><span>${esc(r.severity)}</span><span class="muted">CVSS ${esc(r.version)} base score</span></div>
        <div class="cv-scale" aria-hidden="true"><span style="left:${r.score * 10}%"></span></div><div class="cv-bands" aria-hidden="true"><span>None</span><span>Low</span><span>Medium</span><span>High</span><span>Critical</span></div>` : `<p class="feedback">${esc(r.note)}${r.version === "4.0" ? ` <a href="https://www.first.org/cvss/calculator/4.0#${esc(v)}" target="_blank" rel="noopener">Open FIRST's CVSS 4.0 calculator ↗</a>` : ""}</p>`}
      ${plain.length ? `<h2>In plain English</h2><ul class="checklist">${plain.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
      ${r.defs.length ? `<h2>Each part</h2><dl class="cv-metrics">${r.defs.map(([k, label, opts]) => `<div><dt>${esc(label)} <span class="mono muted">${esc(k)}</span></dt><dd>${opts.map(([o, name]) => `<span class="cv-opt${o === r.metrics[k] ? " on" : ""}"${o === r.metrics[k] ? ' aria-current="true"' : ' aria-hidden="true"'}>${esc(name.replace(/ \(.*\)$/, ""))}</span>`).join("")}</dd></div>`).join("")}</dl>` : ""}
      <p class="muted hc-small">CVSS says how bad it could be, not how likely an attack is. For that, check whether it's on the ${gloss("KEV", 1)} list and its ${gloss("EPSS", 1)} score. <a href="#lab-cvss-builder">Practise scoring in the CVSS lab</a>.</p></section>`;
  };
  $("cv-go").addEventListener("click", run);
  $("cv-in").addEventListener("keydown", e => { if (e.key === "Enter") run(); });
  main.querySelectorAll("[data-cv]").forEach(b => b.addEventListener("click", () => { $("cv-in").value = b.dataset.cv; run(); }));
  if (start) run();
}
const parseVector = str => Object.fromEntries(str.split("/").map(p => p.split(":")));
function cvssLab(l) {
  const done = new Set(P.labSteps[l.id] || []);
  let cur = Math.max(0, l.scenarios.findIndex((_, i) => !done.has(i)));
  const pick = { AV: "N", AC: "L", PR: "N", UI: "N", S: "U", C: "N", I: "N", A: "N" };
  const draw = () => {
    const sc = l.scenarios[cur], score = cvss31(pick), vec = CVSS_METRICS.map(([k]) => `${k}:${pick[k]}`).join("/");
    main.innerHTML = `<div class="view"><article class="article" style="max-width:900px">
      <a class="link-btn" href="#missions">← Practise</a>
      <div class="stack" style="gap:8px"><div class="eyebrow">Lab · ${esc(l.track)} · ${done.size}/${l.scenarios.length} scenarios · +${LAB_XP} XP</div><h1>${esc(l.title)}</h1><p class="hook">${esc(l.intro)}</p></div>
      ${loopStrip(pageTopic(l), labStage(l))}
      <div class="row">${l.scenarios.map((x, i) => `<button class="chip" data-sc="${i}" aria-pressed="${i === cur}">${done.has(i) ? "✓ " : ""}${esc(x.title)}</button>`).join("")}</div>
      <section class="case"><h2 class="eyebrow">Scenario ${cur + 1}</h2><h3>${esc(sc.title)}</h3><p>${esc(sc.text)}</p></section>
      ${(() => { const say = cvssPlain(pick), fs = k => { const [, label, opts] = CVSS_METRICS.find(m => m[0] === k); return `<fieldset class="metric"><legend>${esc(label)}</legend><div class="row">${opts.map(([v, t]) => `<button class="chip" data-m="${k}" data-v="${v}" aria-pressed="${pick[k] === v}">${esc(t)}</button>`).join("")}</div></fieldset>`; };
        return `<div class="cvss-qs">${CVSS_GROUPS.map(([id, q, keys], n) => `<section class="cvss-q cvss-${id}"><div class="cvss-qh"><span class="cvss-n" aria-hidden="true">${n + 1}</span><div><h2>${q}</h2><p class="cvss-say" aria-live="polite">${esc(say[id])}</p></div></div>
          <div class="cvss-grid">${keys.map(fs).join("")}</div></section>`).join("")}</div>`; })()}
      <section class="panel score-panel"><div><div class="eyebrow">Your score</div><div class="score-big">${score.toFixed(1)}</div><div class="mono muted">${esc(cvssSeverity(score))} · CVSS:3.1/${esc(vec)}</div></div>
        <div class="stack" style="gap:8px"><button class="btn brand" id="cvss-check">${done.has(cur) ? "Solved ✓" : "Check my vector"}</button><div id="cvss-fb"></div></div></section>
      ${simplificationNote(l)}
      ${connectionPanel(l.id, "lab")}
    </article></div>`;
  };
  draw();
  main.onclick = e => {
    if (!location.hash.startsWith("#lab-")) { main.onclick = null; return; }
    const m = e.target.closest("[data-m]"); if (m) { pick[m.dataset.m] = m.dataset.v; draw(); return; }
    const sc = e.target.closest("[data-sc]"); if (sc) { cur = Number(sc.dataset.sc); draw(); return; }
    if (e.target.closest("#cvss-check")) {
      const target = parseVector(l.scenarios[cur].target);
      const wrong = CVSS_METRICS.filter(([k]) => pick[k] !== target[k]);
      if (!wrong.length) {
        done.add(cur); P.labSteps[l.id] = [...done];
        if (done.size === l.scenarios.length) completeLab(l); else saveP();
        const next = l.scenarios.findIndex((_, i) => !done.has(i));
        $("cvss-fb").innerHTML = `<div class="feedback"><b class="ok">Spot on.</b> That's ${cvss31(target).toFixed(1)} (${cvssSeverity(cvss31(target))}).${next >= 0 ? " Try the next scenario." : " Lab complete!"}</div>`;
      } else {
        $("cvss-fb").innerHTML = `<div class="feedback"><b class="no">${wrong.length} metric${wrong.length > 1 ? "s" : ""} off.</b> Re-read the scenario with these questions:
          <ul class="cvss-clues">${wrong.map(([k, label]) => `<li><b>${esc(label.split(":")[0].replace(/ \(.*\)$/, ""))}</b>: ${esc(CVSS_CLUES[k])}</li>`).join("")}</ul></div>`;
      }
    }
  };
}

