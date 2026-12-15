// Pictures for the toggle and pick-one explainers (15 Dec design pass). These were a status pill and a line of
// text, and the audit ranked them among the weakest views on the site. Each is now drawn with the house device art
// (hw.js via explore/netpic.js), so the toggle visibly changes what happens on the network. Pure strings, tested
// in tests/explainers.test.mjs; explainers.js puts them in the stage's .xpl-pic box. Fictional names and
// .example domains only.
import { chainPic, node, wire, route, gate, pair } from "./explore/netpic.js";
import { esc } from "./explore/chooser.js";

// SQL injection: the typed text goes through the web app to the users table. Built as a string, it rewrites the
// query and every row comes back; as a parameter, it is only a password that matches nothing.
export function sqliPic(on) {
  return chainPic("xp-sqli", on ? "The login form sends the text to the web app, which passes it to the users table as a parameter. No row matches, so the login fails."
    : "The login form sends the text to the web app, which glues it into the query. The users table returns every row, so the attacker is signed in as admin.", {
    nodes: [
      { kind: "laptop", name: "Login form", sub: "' OR '1'='1", state: on ? "safe" : "hit", badge: on ? "Login fails" : "Signed in as admin" },
      { kind: "server", name: "Web app" },
      { kind: "db", name: "Users table", state: on ? "safe" : "hit", badge: on ? "No match" : "Every row" },
    ],
    links: [{ state: "live", label: "password field" }, on ? { state: "safe", label: "pass = ? (data)" } : { state: "live", label: "OR '1'='1' (code)" }],
  });
}

// Stored XSS: the attacker's review is saved by the shop, then runs in the admin's browser and sends the session
// cookie home. Escaped on output, the admin sees the tag as text and nothing leaves.
export function xssPic(on) {
  return chainPic("xp-xss", on ? "The attacker's review is saved by the shop site. The admin's browser shows the tag as text, so nothing runs and the cookie stays put."
    : "The attacker's review is saved by the shop site. When the admin opens it, their browser runs the script and sends the session cookie back to the attacker.", {
    nodes: [
      { kind: "attacker", name: "Attacker" },
      { kind: "server", name: "Shop site", badge: "Review saved", state: "part" },
      { kind: "laptop", name: "Admin's browser", state: on ? "safe" : "hit", badge: on ? "Shown as text" : "Script runs" },
    ],
    links: [{ state: "live", label: "posts a review" }, { state: "live", label: "admin opens it" }],
    back: on ? null : { state: "live", label: "session cookie to evil.example" },
  });
}

// IDOR: customer A asks for order 1002 by changing the number. Without an ownership check the app fetches it.
export function idorPic(on) {
  return chainPic("xp-idor", on ? "Customer A asks the shop app for order 1002. The app checks who owns it and refuses, so the orders table is never asked."
    : "Customer A asks the shop app for order 1002. The app never checks who owns it, so it fetches customer B's order and sends it back.", {
    nodes: [
      { kind: "laptop", name: "Customer A", sub: "/orders/1002", state: on ? "" : "hit", badge: on ? "" : "Sees B's address" },
      { kind: "server", name: "Shop app", state: on ? "safe" : "", badge: on ? "403: not yours" : "" },
      { kind: "db", name: "Orders", state: on ? "" : "hit", badge: on ? "" : "Order 1002 (B's)" },
    ],
    links: [{ state: "live", label: "GET order 1002" }, on ? { gate: true } : { state: "live", label: "no owner check" }],
  });
}

// Cloud key scope: a leaked application key used against the customer-exports bucket.
export function cloudPic(on) {
  return chainPic("xp-cloud", on ? "The attacker uses the leaked key against the storage service. The key can only write to app-uploads, so the customer-exports bucket answers AccessDenied."
    : "The attacker uses the leaked key against the storage service. The key can read every bucket, so the customer-exports bucket is listed and downloaded.", {
    nodes: [
      { kind: "attacker", name: "Attacker", sub: "has the app's key" },
      { kind: "cloud", name: "Storage service", sub: on ? "key: app-uploads only" : "key: every bucket", state: on ? "safe" : "", badge: on ? "AccessDenied" : "" },
      { kind: "db", name: "customer-exports", state: on ? "" : "hit", badge: on ? "" : "Downloaded" },
    ],
    links: [{ state: "live", label: "list, download" }, on ? { gate: true } : { state: "live", label: "allowed" }],
    back: on ? null : { state: "live", label: "every customer's data" },
  });
}

// Perimeter vs zero trust: a stolen laptop already inside the network asks for the file server.
export function ztPic(on) {
  return chainPic("xp-zt", on ? "A stolen laptop inside the company network asks for the file server. The request is checked for who and which device, fails, and is denied."
    : "A stolen laptop inside the company network asks for the file server. Being inside is enough, so the file server answers.", {
    nodes: [
      { kind: "laptop", name: "Stolen laptop", sub: "signed in, inside", state: "hit" },
      { kind: "switch", name: "Office network" },
      { kind: "server", name: "File server", state: on ? "safe" : "hit", badge: on ? "Denied" : "Reached" },
    ],
    links: [{ state: "live", label: "inside the walls" }, on ? { state: "live", gate: true, label: "who? which device?" } : { state: "live", label: "trusted by location" }],
    zone: [0, 2, "Company network"],
  });
}

// DDoS: real visitors and a flood from hijacked devices meet at the same internet link and server. The server
// can answer 100 requests a second; the flood takes 240 of them, so real visitors time out.
export function ddosPic(on, { legit = 35, attack = 0, cap = 100 } = {}) {
  const total = legit + attack, over = total > cap;
  const bots = (cx, cy, tall) => [[-34, -14], [0, -18], [34, -14], [-17, 16], [17, 16], [-50, 18], [50, 18]].slice(0, tall ? 5 : 7)
    .map(([dx, dy]) => `<g class="np-dev ${on ? "hit" : "idle"}">${node("pc", [cx + dx, cy + dy], "", { s: 0.5 }).replace(/<text[^>]*><\/text>/, "")}</g>`).join("");
  const draw = tall => {
    const P = tall
      ? { vis: [[52, 64], [114, 64]], visName: [83, 104], bot: [240, 66], botName: [240, 104], rt: [160, 232], sv: [160, 360], box: [320, 432], vw: [[92, 118], [146, 210]], bw: [[228, 120], [176, 210]] }
      : { vis: [[56, 56], [118, 56]], visName: [87, 96], bot: [90, 176], botName: [90, 214], rt: [330, 120], sv: [540, 120], box: [640, 236], vw: [[150, 62], [296, 112]], bw: [[150, 172], [296, 130]] };
    let b = "";
    b += wire(...P.vw, on ? "cut" : "go") + (on ? gate([(P.vw[0][0] + P.vw[1][0]) / 2, (P.vw[0][1] + P.vw[1][1]) / 2]) : "");
    b += wire(...P.bw, on ? "live" : "");
    b += tall ? wire([P.rt[0], P.rt[1] + 26], [P.sv[0], P.sv[1] - 26], over ? "live" : "go") : wire([P.rt[0] + 34, P.rt[1]], [P.sv[0] - 34, P.sv[1]], over ? "live" : "go");
    b += `<g class="np-dev ${on ? "hit" : ""}">${node("laptop", P.vis[0], "", { s: 0.8 }).replace(/<text[^>]*><\/text>/, "")}${node("phone", P.vis[1], "", { s: 0.9 }).replace(/<text[^>]*><\/text>/, "")}</g>`;
    b += `<text class="np-name${on ? " bad" : ""}" x="${P.visName[0]}" y="${P.visName[1]}" text-anchor="middle">Real visitors</text>`;
    if (on) b += `<g class="np-badge hit"><rect x="${P.visName[0] - 46}" y="${P.visName[1] + 8}" width="92" height="17" rx="8.5"/><text x="${P.visName[0]}" y="${P.visName[1] + 20}" text-anchor="middle">Timed out</text></g>`;
    b += bots(...P.bot, tall);
    b += `<text class="np-name" x="${P.botName[0]}" y="${P.botName[1]}" text-anchor="middle">${on ? "Hijacked devices" : "Hijacked (quiet)"}</text>`;
    b += node("router", P.rt, "Internet link");
    b += node("server", P.sv, "Web server", { state: over ? "hit" : "safe", badge: `${total} of ${cap} a second` });
    return { box: P.box, body: b };
  };
  return pair("xp-ddos", on ? `A flood of ${attack} requests a second from hijacked devices joins ${legit} from real visitors. The web server can answer ${cap}, so real visitors time out.`
    : `Real visitors send ${legit} requests a second through the internet link. The web server can answer ${cap}, so everyone is served.`, draw(false), draw(true));
}

// Certificates: the server hands the browser its certificate, and the browser checks three things on it.
export const CERT_ROWS = {
  valid: { name: ["shop.example", true], dates: ["until 30 May 2027", true], signer: ["Lantern Trust CA", true] },
  expired: { name: ["shop.example", true], dates: ["ended 3 days ago", false], signer: ["Lantern Trust CA", true] },
  host: { name: ["www.other.example", false], dates: ["until 30 May 2027", true], signer: ["Lantern Trust CA", true] },
  selfsigned: { name: ["shop.example", true], dates: ["until 30 May 2027", true], signer: ["shop.example (itself)", false] },
};
export function certPic(k) {
  const r = CERT_ROWS[k] || CERT_ROWS.valid, ok = Object.values(r).every(v => v[1]);
  const doc = (x, y) => {
    const rows = [["Issued to", r.name], ["Valid", r.dates], ["Signed by", r.signer]];
    return `<g class="xp-cert-doc${ok ? "" : " bad"}"><rect class="xp-doc" x="${x}" y="${y}" width="216" height="178" rx="8"/>
      <path class="xp-doc-band" d="M${x} ${y + 8}a8 8 0 0 1 8-8h200a8 8 0 0 1 8 8v22h-216z"/>
      <text class="xp-doc-title" x="${x + 14}" y="${y + 20}">Certificate</text>
      <circle class="xp-seal" cx="${x + 196}" cy="${y + 15}" r="7"/>
      ${rows.map(([lab, [val, good]], i) => { const ry = y + 52 + i * 44;
        return `<g class="xp-row ${good ? "ok" : "no"}"><text class="xp-lab" x="${x + 14}" y="${ry}">${lab}</text><text class="xp-val" x="${x + 14}" y="${ry + 17}">${esc(val)}</text>
          <circle class="xp-tick" cx="${x + 196}" cy="${ry + 7}" r="9"/><path class="xp-tick-mark" d="${good ? `M${x + 191.5} ${ry + 7}l3 3l5.5-6` : `M${x + 192.5} ${ry + 3.5}l7 7M${x + 199.5} ${ry + 3.5}l-7 7`}"/></g>`; }).join("")}
    </g>`;
  };
  const draw = tall => {
    let b = "";
    if (tall) {
      b += wire([180, 404], [180, 316], "seen") + wire([180, 122], [180, 96], ok ? "go" : "cut");
      b += doc(72, 128);
      b += node("server", [180, 440], "shop.example", { side: false });
      b += node("laptop", [180, 50], "Your browser", { state: ok ? "safe" : "hit" });
      b += `<g class="np-badge ${ok ? "safe" : "hit"}"><rect x="${250 - 62}" y="${40}" width="124" height="17" rx="8.5"/><text x="${250}" y="${52}" text-anchor="middle">${ok ? "Padlock" : "Warning page"}</text></g>`;
      return { box: [360, 492], body: b };
    }
    b += wire([516, 118], [432, 118], "seen") + wire([212, 118], [118, 118], ok ? "go" : "cut");
    b += doc(214, 30);
    b += node("server", [560, 118], "shop.example");
    b += node("laptop", [70, 118], "Your browser", { state: ok ? "safe" : "hit", badge: ok ? "Padlock" : "Warning page" });
    b += `<text class="np-wl" x="474" y="108" text-anchor="middle">sends</text><text class="np-wl ${ok ? "safe" : "live"}" x="165" y="108" text-anchor="middle">checks</text>`;
    return { box: [640, 232], body: b };
  };
  const bad = { name: "the name", dates: "the dates", signer: "the signer" }, fails = Object.keys(r).filter(x => !r[x][1]).map(x => bad[x]);
  return pair("xp-cert", `shop.example sends its certificate. Issued to ${r.name[0]}, valid ${r.dates[0]}, signed by ${r.signer[0]}. ${ok ? "All three checks pass, so the browser shows the padlock." : `The browser rejects ${fails.join(" and ")} and shows a warning page.`}`, draw(false), draw(true));
}

// The shift-03 attack chain (incident response lesson): the infected PC, the file server it reached with stolen
// logins, the external cloud the data went to, and the backups it tried to destroy. Steps light up cumulatively;
// the numbered markers sit where each step happens, the current one ringed, and step 5 is where the SOC caught it.
export function chainStory(step) {
  const s = Math.max(0, Math.min(4, step | 0)), at = k => s >= k;
  return {
    pc: at(1) ? { state: "hit", badge: "Logins stolen" } : { state: "hit", badge: "Infostealer" },
    rdp: at(2) ? "live" : "", fs: at(4) ? { state: "safe", badge: "Caught before encryption" } : at(2) ? { state: "hit", badge: "Signed in" } : {},
    exfil: at(3) ? "live" : "", cloud: at(3) ? { state: "hit", badge: "23 GB" } : {},
    wipe: at(4) ? "live" : "", backups: at(4) ? { state: "part", badge: "Copies deleted" } : {},
    marks: [0, 1, 2, 3, 4].map(k => k > s ? "" : k === 4 ? "safe" : "hit"),
  };
}
export function attackChainPic(step) {
  const st = chainStory(step), s = Math.max(0, Math.min(4, step | 0));
  const draw = tall => {
    const P = tall
      ? { pc: [62, 64], fs: [62, 214], bk: [62, 384], cl: [248, 304], box: [330, 432], m: [[20, 50], [20, 84], [62, 140], [160, 272], [62, 300]],
          rdpL: [80, 144, "start"], exL: [248, 356, "middle"], wiL: [80, 304, "start"] }
      : { pc: [92, 92], fs: [322, 92], bk: [552, 92], cl: [552, 212], box: [640, 262], m: [[30, 76], [30, 112], [200, 92], [380, 212], [440, 92]],
          rdpL: [228, 78, "middle"], exL: [470, 204, "middle"], wiL: [462, 78, "middle"] };
    let b = "";
    b += tall ? wire([P.pc[0], P.pc[1] + 30], [P.fs[0], P.fs[1] - 28], st.rdp) : wire([P.pc[0] + 36, P.pc[1]], [P.fs[0] - 36, P.fs[1]], st.rdp);
    b += tall ? wire([P.fs[0], P.fs[1] + 30], [P.bk[0], P.bk[1] - 28], st.wipe) : wire([P.fs[0] + 36, P.fs[1]], [P.bk[0] - 36, P.bk[1]], st.wipe);
    b += tall ? route([[P.fs[0] + 22, P.fs[1] + 34], [P.cl[0] - 30, P.cl[1] - 4]], st.exfil) : route([[P.fs[0], P.fs[1] + 56], [P.fs[0], P.cl[1]], [P.cl[0] - 34, P.cl[1]]], st.exfil);
    const lab = ([x, y, a], t, on) => `<text class="np-wl${on ? " live" : ""}" x="${x}" y="${y}" text-anchor="${a}">${t}</text>`;
    b += lab(P.rdpL, "RDP as svc-backup", st.rdp) + lab(P.exL, "rclone copies out", st.exfil) + lab(P.wiL, "deletes copies", st.wipe);
    const side = tall;
    b += node("pc", P.pc, "HAL-PC-07", { sub: "j.doyle's PC", side, ...st.pc });
    b += node("server", P.fs, "FS01", { sub: "file server", side, ...st.fs });
    b += node("db", P.bk, "Backups", { sub: "shadow copies", side, ...st.backups });
    b += node("cloud", P.cl, "External cloud", st.cloud);
    P.m.forEach((p, k) => { b += `<g class="np-mark ${st.marks[k]}${k === s ? " now" : ""}">${k === s ? `<circle class="np-ring" cx="${p[0]}" cy="${p[1]}" r="15"/>` : ""}<circle cx="${p[0]}" cy="${p[1]}" r="11"/><text x="${p[0]}" y="${p[1] + 4}" text-anchor="middle">${k + 1}</text></g>`; });
    return { box: P.box, body: b };
  };
  const said = ["the PC is infected", "its saved logins are stolen", "the svc-backup login opens FS01 over RDP", "23 GB of client data is copied to an external cloud", "the backups are deleted on FS01, where the SOC caught it before encryption"];
  return pair("xp-chain", `HAL-PC-07, FS01, the backups and an external cloud. So far: ${said.slice(0, s + 1).join("; ")}.`, draw(false), draw(true));
}
