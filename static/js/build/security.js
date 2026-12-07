// A local-only firewall and security-hardening simulator for BUILD.
const BASE = {
  controls: { firewall: false, defender: false, mfa: false, updates: false, logging: false },
  rules: { https: "allow", rdp: "allow", smb: "allow", dns: "allow" }
};
export function createSecurityState() { return JSON.parse(JSON.stringify(BASE)); }
export function evaluateSecurity(state) {
  return [
    // `why` is shown once an objective is met, `hint` when a check finds it isn't (5 Dec audit, H6). The rules only
    // count once the firewall is on: with it off nothing is filtered, so HTTPS isn't "kept available" by a rule, and it
    // no longer shows as met before the learner has done anything.
    { id: "firewall", label: "Enable the host firewall", done: state.controls.firewall === true,
      why: "Without it, every rule below is ignored: the firewall is what enforces them.",
      hint: "Under Security settings, one control filters traffic. The rules do nothing until it's on." },
    { id: "defender", label: "Enable endpoint protection", done: state.controls.defender === true,
      why: "It catches malware and suspicious behaviour that gets past the network rules.",
      hint: "Under Security settings, which control detects malicious activity on the machine itself?" },
    { id: "mfa", label: "Require multi-factor authentication", done: state.controls.mfa === true,
      why: "A stolen or guessed password alone is no longer enough to sign in.",
      hint: "Under Security settings, one control asks for a second proof at sign-in." },
    { id: "updates", label: "Install current security updates", done: state.controls.updates === true,
      why: "Most attacks use flaws that already have a fix. Patching closes them.",
      hint: "Under Security settings, which control installs fixes for known flaws?" },
    { id: "logging", label: "Enable security event logging", done: state.controls.logging === true,
      why: "If something does go wrong, the logs are how you find out what happened and when.",
      hint: "Under Security settings, which control records activity for an investigation?" },
    { id: "https", label: "Keep inbound HTTPS available", done: state.controls.firewall === true && state.rules.https === "allow",
      why: "The public website is this machine's job. Hardening must not break the service it exists to provide.",
      hint: "With the firewall on, check the HTTPS rule still allows the website through, then test it." },
    { id: "rdp", label: "Block public Remote Desktop", done: state.controls.firewall === true && state.rules.rdp === "block",
      why: "Remote Desktop open to the internet is one of the commonest ways into a network.",
      hint: "With the firewall on, set the Remote Desktop rule (TCP 3389) to Block." },
    { id: "smb", label: "Block inbound SMB file sharing", done: state.controls.firewall === true && state.rules.smb === "block",
      why: "File sharing has no reason to face the internet, and SMB flaws have spread worms such as WannaCry.",
      hint: "With the firewall on, set the SMB rule (TCP 445) to Block." }
  ];
}
export function testSecurityTraffic(state, service) {
  const direction = service === "dns" ? "outbound" : "inbound";
  const rule = state.rules[service];
  if (!rule) return { allowed: false, filtered: true, direction, reason: "Unknown service: traffic denied." };
  if (!state.controls.firewall) return {
    allowed: true, filtered: false, direction,
    reason: "Firewall is disabled. This traffic is not being filtered by the host firewall."
  };
  const allowed = rule === "allow";
  const names = { https: "HTTPS", rdp: "Remote Desktop (RDP)", smb: "SMB file sharing", dns: "DNS" };
  return {
    allowed, filtered: true, direction,
    reason: names[service] + " " + direction + " traffic is " + (allowed ? "allowed" : "blocked") + " by the current rule."
  };
}
function cloneState(raw) {
  const state = createSecurityState();
  if (!raw || typeof raw !== "object") return state;
  for (const key of Object.keys(state.controls)) if (typeof raw.controls?.[key] === "boolean") state.controls[key] = raw.controls[key];
  for (const key of Object.keys(state.rules)) if (["allow", "block"].includes(raw.rules?.[key])) state.rules[key] = raw.rules[key];
  return state;
}
export function mount(root, lab = null, { onComplete = () => {}, backHref = "#build", backLabel = "Build" } = {}) {
  const KEY = "pn-security-builder-v1";
  let state = createSecurityState();
  try { state = cloneState(JSON.parse(localStorage.getItem(KEY) || "null")); } catch (e) { state = createSecurityState(); }
  root.innerHTML = `<div class="view secb-view">
    <a class="link-btn" href="${esc(backHref)}">← ${esc(backLabel)}</a>
    <header class="view-head"><p class="eyebrow">BUILD · DEFENSIVE CONFIGURATION</p><h1>Security Builder</h1>
      <p>Harden a fictional internet-facing workstation. Configure security controls, review firewall rules and test what network traffic gets through. Nothing here touches your real device or network.</p></header>
    <section class="panel secb-machine"><div><p class="eyebrow">SIMULATED HOST</p><h2>EDGE-WS-04</h2><p>Windows 11 Pro · Public-facing support workstation</p></div>
      <div class="secb-machine-state"><span class="live-dot"></span><b>Isolated sandbox</b><small>Fictional traffic only</small></div></section>
    <section class="panel secb-progress"><div class="secb-progress-head"><div><p class="eyebrow">DEFENSIVE POSTURE</p><b id="secb-progress-label">0 of 8 objectives met</b></div><strong id="secb-progress-percent">0%</strong></div>
      <div class="secb-progress-track"><span id="secb-progress-fill"></span></div></section>
    <div class="secb-grid">
      <section class="panel secb-panel"><div class="secb-panel-head"><div><p class="eyebrow">BASELINE CONTROLS</p><h2>Security settings</h2></div><span class="secb-count">05 CONTROLS</span></div>
        <p class="muted">Layered controls reduce the chance that one missed setting exposes the whole workstation.</p>
        <div class="secb-control-list">
          <label class="secb-control-row"><span><b>Host firewall</b><small>Filter inbound and outbound traffic</small></span><input type="checkbox" data-control="firewall"></label>
          <label class="secb-control-row"><span><b>Endpoint protection</b><small>Detect and block malicious activity</small></span><input type="checkbox" data-control="defender"></label>
          <label class="secb-control-row"><span><b>Multi-factor authentication</b><small>Require another proof at sign-in</small></span><input type="checkbox" data-control="mfa"></label>
          <label class="secb-control-row"><span><b>Security updates</b><small>Install current patches</small></span><input type="checkbox" data-control="updates"></label>
          <label class="secb-control-row"><span><b>Security event logging</b><small>Record useful activity for investigation</small></span><input type="checkbox" data-control="logging"></label>
        </div></section>
      <section class="panel secb-panel"><div class="secb-panel-head"><div><p class="eyebrow">NETWORK EXPOSURE</p><h2>Firewall rules</h2></div><span class="secb-count">04 RULES</span></div>
        <p class="muted">Allow only the traffic the workstation needs. A service being installed does not mean it should be reachable from the internet.</p>
        <div class="secb-rule-row"><div><b>HTTPS · TCP 443</b><small>Inbound web access</small></div><select data-rule="https" aria-label="HTTPS · TCP 443: allow or block"><option value="allow" selected>Allow</option><option value="block">Block</option></select></div>
        <div class="secb-rule-row"><div><b>Remote Desktop · TCP 3389</b><small>Remote administration</small></div><select data-rule="rdp" aria-label="Remote Desktop · TCP 3389: allow or block"><option value="allow" selected>Allow</option><option value="block">Block</option></select></div>
        <div class="secb-rule-row"><div><b>SMB · TCP 445</b><small>Windows file sharing</small></div><select data-rule="smb" aria-label="SMB · TCP 445: allow or block"><option value="allow" selected>Allow</option><option value="block">Block</option></select></div>
        <div class="secb-rule-row"><div><b>DNS · UDP/TCP 53</b><small>Outbound name resolution</small></div><select data-rule="dns" aria-label="DNS · UDP/TCP 53: allow or block"><option value="allow" selected>Allow</option><option value="block">Block</option></select></div>
      </section>
      <section class="panel secb-panel"><div class="secb-panel-head"><div><p class="eyebrow">TRAFFIC SIMULATOR</p><h2>Test a connection</h2></div><span class="secb-count">NO REAL TRAFFIC</span></div>
        <p class="muted">Choose a service to see how the current firewall configuration treats it.</p>
        <label class="secb-traffic-label">Connection<select id="secb-test-service"><option value="https">Public HTTPS · inbound</option><option value="rdp">Remote Desktop · inbound</option><option value="smb">SMB file sharing · inbound</option><option value="dns">DNS · outbound</option></select></label>
        <button class="btn ghost" id="secb-test">Test connection</button>
        <p class="secb-traffic-result" id="secb-traffic-result" aria-live="polite">Choose a connection and test the current rules.</p>
      </section>
      <section class="panel secb-panel secb-task"><div class="secb-panel-head"><div><p class="eyebrow">YOUR OBJECTIVE</p><h2>Reduce the attack surface</h2></div><span class="secb-count">08 CHECKS</span></div>
        <p>Keep the public website available, but prevent unnecessary remote administration and file-sharing services from being exposed.</p>
        <ul class="secb-check-list" id="secb-check-list">
          ${evaluateSecurity(state).map(item => `<li class="secb-check-row" data-check="${item.id}"><span class="secb-check-mark">○</span><span>${esc(item.label)}<small class="sb-why" hidden>${esc(item.why)}</small></span><b>Pending</b></li>`).join("")}
        </ul>
        <div class="secb-actions"><button class="btn brand" id="secb-check">Check configuration</button><button class="btn ghost" id="secb-reset">Reset controls</button></div>
        <p id="secb-feedback" class="secb-feedback" aria-live="polite">Harden the workstation, then check your configuration.</p>
      </section>
    </div>
    <p class="muted secb-footnote">This is a browser-only security simulation. It does not configure your real firewall, change Windows settings, open ports or send network traffic. Your changes are saved locally in this browser.</p>
  </div>`;
  const $ = id => root.querySelector("#" + id);
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
  function syncControls() {
    root.querySelectorAll("[data-control]").forEach(el => { el.checked = state.controls[el.dataset.control]; });
    root.querySelectorAll("[data-rule]").forEach(el => { el.value = state.rules[el.dataset.rule]; });
  }
  function renderChecks() {
    const checks = evaluateSecurity(state), complete = checks.filter(item => item.done).length;
    $("secb-progress-label").textContent = complete + " of " + checks.length + " objectives met";
    $("secb-progress-percent").textContent = Math.round(complete / checks.length * 100) + "%";
    $("secb-progress-fill").style.width = (complete / checks.length * 100) + "%";
    for (const item of checks) {
      const row = root.querySelector('[data-check="' + item.id + '"]');
      if (!row) continue;
      row.classList.toggle("is-done", item.done);
      row.querySelector(".secb-check-mark").textContent = item.done ? "✓" : "○";
      row.querySelector("b").textContent = item.done ? "Done" : "Pending";
      row.querySelector(".sb-why").hidden = !item.done;
    }
  }
  root.querySelectorAll("[data-control]").forEach(el => el.addEventListener("change", () => {
    state.controls[el.dataset.control] = el.checked; save(); renderChecks();
  }));
  root.querySelectorAll("[data-rule]").forEach(el => el.addEventListener("change", () => {
    state.rules[el.dataset.rule] = el.value; save(); renderChecks();
  }));
  $("secb-check").addEventListener("click", () => {
    const checks = evaluateSecurity(state), complete = checks.filter(item => item.done).length;
    const next = checks.find(item => !item.done);
    $("secb-feedback").textContent = !next
      ? "The workstation is hardened. All eight objectives are met. Test HTTPS, RDP and SMB to confirm the rules behave as expected."
      : complete + " of " + checks.length + " objectives met. Next: " + next.label + ". Hint: " + next.hint;
    if (!next) onComplete();
  });
  $("secb-reset").addEventListener("click", () => {
    state = createSecurityState(); save();
    root.querySelectorAll("[data-control]").forEach(el => { el.checked = state.controls[el.dataset.control]; });
    root.querySelectorAll("[data-rule]").forEach(el => { el.value = state.rules[el.dataset.rule]; });
    renderChecks();
    $("secb-feedback").textContent = "Security controls reset to the original fictional workstation.";
    $("secb-traffic-result").textContent = "Choose a connection and test the current rules.";
  });
  $("secb-test").addEventListener("click", () => {
    const result = testSecurityTraffic(state, $("secb-test-service").value);
    $("secb-traffic-result").textContent = result.reason;
    $("secb-traffic-result").classList.toggle("is-allowed", result.allowed);
    $("secb-traffic-result").classList.toggle("is-denied", !result.allowed);
  });
  syncControls();
  renderChecks();
}
