// A local-only workstation configuration simulator for BUILD.
const BASE = {
  users: { administrator: true, analyst: true, guest: true },
  services: { defender: false, firewall: false, remote: true, spooler: true },
  files: {
    incident: { administrator: "read-write", analyst: "read-write", guest: "read" },
    payroll: { administrator: "read-write", analyst: "read", guest: "none" },
    briefing: { administrator: "read-write", analyst: "read", guest: "read" }
  }
};
export function createSystemState() { return JSON.parse(JSON.stringify(BASE)); }
export function evaluateSystem(state) {
  return [
    // `why` is shown once an objective is met, `hint` when a check finds it isn't (5 Dec audit, H6).
    { id: "guest", label: "Disable the Guest account", done: state.users.guest === false,
      why: "A shared account with no owner can't be traced to a person, so nobody is accountable for what it does.",
      hint: "Look under User accounts: which account belongs to nobody in particular?" },
    { id: "firewall", label: "Enable Windows Firewall", done: state.services.firewall === true,
      why: "The host firewall still protects the laptop on hotel or home Wi-Fi, where the office firewall can't.",
      hint: "One of the System services filters network connections. Is it running?" },
    { id: "defender", label: "Enable Microsoft Defender", done: state.services.defender === true,
      why: "Endpoint protection catches known malware and suspicious behaviour that a firewall never sees.",
      hint: "One of the System services is the antivirus. Turn it on." },
    { id: "remote", label: "Disable Remote Desktop when it is not required", done: state.services.remote === false,
      why: "Every service you don't need is one less way in. Remote Desktop is a common target for password guessing.",
      hint: "The analyst works at this desk. Which service lets people sign in from elsewhere?" },
    { id: "incident", label: "Give the analyst read-only access to incident.log", done: state.files.incident.analyst === "read",
      why: "Evidence must not change. Read only lets the analyst investigate without being able to alter the log.",
      hint: "Under File permissions, the analyst needs to read incident.log but never change it." },
    { id: "payroll", label: "Keep the analyst out of payroll.csv", done: state.files.payroll.analyst === "none",
      why: "Least privilege: staff pay isn't part of an analyst's job, so they get no access at all.",
      hint: "Does an incident analyst need staff pay details? Set their access to match." }
  ];
}
export function testSystemAccess(state, user, file, action) {
  if (!state.users[user]) return { allowed: false, permission: "none", reason: "This account is disabled." };
  const permission = state.files[file]?.[user] || "none";
  const allowed = action === "read" ? permission === "read" || permission === "read-write"
    : action === "write" ? permission === "write" || permission === "read-write" : false;
  return { allowed, permission, reason: allowed ? user + " can " + action + " " + file + "." : user + " cannot " + action + " " + file + "." };
}
function cloneState(raw) {
  const state = createSystemState();
  if (!raw || typeof raw !== "object") return state;
  for (const user of Object.keys(state.users)) if (typeof raw.users?.[user] === "boolean") state.users[user] = raw.users[user];
  for (const service of Object.keys(state.services)) if (typeof raw.services?.[service] === "boolean") state.services[service] = raw.services[service];
  for (const file of Object.keys(state.files)) for (const user of Object.keys(state.files[file])) {
    const value = raw.files?.[file]?.[user];
    if (["none", "read", "write", "read-write"].includes(value)) state.files[file][user] = value;
  }
  return state;
}
const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export function mount(root, lab = null, { onComplete = () => {}, backHref = "#build", backLabel = "Build" } = {}) {
  const KEY = "pn-system-builder-v1";
  let state = createSystemState();
  try { state = cloneState(JSON.parse(localStorage.getItem(KEY) || "null")); } catch (e) { state = createSystemState(); }
  root.innerHTML = `<div class="view sb-view">
    <a class="link-btn" href="${esc(backHref)}">← ${esc(backLabel)}</a>
    <header class="view-head"><p class="eyebrow">BUILD · OPERATING SYSTEMS</p><h1>System Builder</h1>
      <p>Configure a fictional workstation. Manage accounts, protect services, set file access and test what each user can do. Changes stay in this browser simulation.</p></header>
    <section class="panel sb-machine"><div><p class="eyebrow">SIMULATED WORKSTATION</p><h2>WS-04</h2><p>Windows 11 Pro · 64-bit · IT Support</p></div>
      <div class="sb-machine-state"><span class="live-dot"></span><b>Local sandbox</b><small>No real system changes</small></div></section>
    <section class="panel sb-progress"><div class="sb-progress-head"><div><p class="eyebrow">SECURITY CONFIGURATION</p><b id="sb-progress-label">0 of 6 objectives met</b></div><strong id="sb-progress-percent">0%</strong></div>
      <div class="sb-progress-track"><span id="sb-progress-fill"></span></div></section>
    <div class="sb-grid">
      <section class="panel sb-panel"><div class="sb-panel-head"><div><p class="eyebrow">IDENTITY</p><h2>User accounts</h2></div><span class="sb-count">03 ACCOUNTS</span></div>
        <p class="muted">An enabled account can sign in. Disable accounts that are no longer needed.</p>
        <div class="sb-toggle-list">
          <label class="sb-toggle-row"><span><b>Administrator</b><small>Full system control</small></span><span class="sb-switch"><input type="checkbox" data-user="administrator" checked><i></i></span></label>
          <label class="sb-toggle-row"><span><b>analyst</b><small>Incident response account</small></span><span class="sb-switch"><input type="checkbox" data-user="analyst" checked><i></i></span></label>
          <label class="sb-toggle-row"><span><b>Guest</b><small>Temporary visitor account</small></span><span class="sb-switch"><input type="checkbox" data-user="guest" checked><i></i></span></label>
        </div></section>
      <section class="panel sb-panel"><div class="sb-panel-head"><div><p class="eyebrow">PROTECTION</p><h2>System services</h2></div><span class="sb-count">04 SERVICES</span></div>
        <p class="muted">Services run in the background. A stopped security service can leave a workstation exposed.</p>
        <div class="sb-toggle-list">
          <label class="sb-toggle-row"><span><b>Microsoft Defender</b><small>Antivirus and threat protection</small></span><span class="sb-switch"><input type="checkbox" data-service="defender"><i></i></span></label>
          <label class="sb-toggle-row"><span><b>Windows Firewall</b><small>Controls network connections</small></span><span class="sb-switch"><input type="checkbox" data-service="firewall"><i></i></span></label>
          <label class="sb-toggle-row"><span><b>Remote Desktop</b><small>Remote sign-in service</small></span><span class="sb-switch"><input type="checkbox" data-service="remote" checked><i></i></span></label>
          <label class="sb-toggle-row"><span><b>Print Spooler</b><small>Manages print jobs</small></span><span class="sb-switch"><input type="checkbox" data-service="spooler" checked><i></i></span></label>
        </div></section>
      <section class="panel sb-panel sb-files"><div class="sb-panel-head"><div><p class="eyebrow">ACCESS CONTROL</p><h2>File permissions</h2></div><span class="sb-count">03 FILES</span></div>
        <p class="muted">Give people only the access their job requires. Read access does not allow a user to change the file.</p>
        <div class="sb-file-row"><div><b>incident.log</b><small>Security investigation evidence</small></div><label>Analyst access<select data-file="incident" data-user="analyst"><option value="none">No access</option><option value="read">Read only</option><option value="write">Write only</option><option value="read-write" selected>Read and write</option></select></label></div>
        <div class="sb-file-row"><div><b>payroll.csv</b><small>Confidential staff information</small></div><label>Analyst access<select data-file="payroll" data-user="analyst"><option value="none">No access</option><option value="read" selected>Read only</option><option value="write">Write only</option><option value="read-write">Read and write</option></select></label></div>
        <div class="sb-file-row"><div><b>briefing.txt</b><small>General team instructions</small></div><label>Guest access<select data-file="briefing" data-user="guest"><option value="none">No access</option><option value="read" selected>Read only</option><option value="write">Write only</option><option value="read-write">Read and write</option></select></label></div>
      </section>
      <section class="panel sb-panel"><div class="sb-panel-head"><div><p class="eyebrow">VERIFY</p><h2>Test file access</h2></div><span class="sb-count">LIVE CHECK</span></div>
        <p class="muted">Choose an account, a file and an action. The simulator checks the current account and permission settings.</p>
        <div class="sb-test-controls"><label>User<select id="sb-test-user"><option value="analyst">analyst</option><option value="guest">Guest</option><option value="administrator">Administrator</option></select></label>
          <label>File<select id="sb-test-file"><option value="incident">incident.log</option><option value="payroll">payroll.csv</option><option value="briefing">briefing.txt</option></select></label>
          <label>Action<select id="sb-test-action"><option value="read">Read</option><option value="write">Write</option></select></label></div>
        <button class="btn ghost" id="sb-test">Test access</button>
        <p class="sb-access-result" id="sb-access-result" aria-live="polite">Choose an action and test the current permissions.</p>
      </section>
      <section class="panel sb-panel sb-task"><div class="sb-panel-head"><div><p class="eyebrow">YOUR OBJECTIVE</p><h2>Secure the workstation</h2></div><span class="sb-count">6 CHECKS</span></div>
        <p>You're preparing WS-04 for an analyst. Apply the least-privilege principle and make sure core protections are running.</p>
        <ul class="sb-check-list" id="sb-check-list">
          ${evaluateSystem(state).map(item => `<li class="sb-check-row" data-check="${item.id}"><span class="sb-check-mark">○</span><span>${esc(item.label)}<small class="sb-why" hidden>${esc(item.why)}</small></span><b>Pending</b></li>`).join("")}
        </ul>
        <div class="sb-actions"><button class="btn brand" id="sb-check">Check configuration</button><button class="btn ghost" id="sb-reset">Reset system</button></div>
        <p id="sb-feedback" class="sb-feedback" aria-live="polite">Make the changes, then check your configuration.</p>
      </section>
    </div>
    <p class="muted sb-footnote">This is a teaching simulation with fictional accounts, services and files. It does not change Windows, Linux, files or permissions on your device. Your configuration is saved locally in this browser.</p>
  </div>`;
  const $ = id => root.querySelector("#" + id);
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
  function renderChecks() {
    const checks = evaluateSystem(state), complete = checks.filter(item => item.done).length;
    $("sb-progress-label").textContent = complete + " of " + checks.length + " objectives met";
    $("sb-progress-percent").textContent = Math.round(complete / checks.length * 100) + "%";
    $("sb-progress-fill").style.width = (complete / checks.length * 100) + "%";
    for (const item of checks) {
      const row = root.querySelector('[data-check="' + item.id + '"]');
      if (!row) continue;
      row.classList.toggle("is-done", item.done);
      row.querySelector(".sb-check-mark").textContent = item.done ? "✓" : "○";
      row.querySelector("b").textContent = item.done ? "Done" : "Pending";
      row.querySelector(".sb-why").hidden = !item.done;
    }
  }
  function syncControls() {
    root.querySelectorAll("[data-user]").forEach(el => { el.checked = state.users[el.dataset.user]; });
    root.querySelectorAll("[data-service]").forEach(el => { el.checked = state.services[el.dataset.service]; });
    root.querySelectorAll("[data-file][data-user]").forEach(el => { el.value = state.files[el.dataset.file][el.dataset.user]; });
  }
  root.querySelectorAll("[data-user]").forEach(el => el.addEventListener("change", () => { state.users[el.dataset.user] = el.checked; save(); renderChecks(); }));
  root.querySelectorAll("[data-service]").forEach(el => el.addEventListener("change", () => { state.services[el.dataset.service] = el.checked; save(); renderChecks(); }));
  root.querySelectorAll("[data-file][data-user]").forEach(el => el.addEventListener("change", () => { state.files[el.dataset.file][el.dataset.user] = el.value; save(); renderChecks(); }));
  $("sb-check").addEventListener("click", () => {
    const checks = evaluateSystem(state), complete = checks.filter(item => item.done).length;
    const next = checks.find(item => !item.done);
    $("sb-feedback").textContent = !next
      ? "Workstation secured. All six objectives are met. Try the access tester to verify the permissions you set."
      : complete + " of " + checks.length + " objectives met. Next: " + next.label + ". Hint: " + next.hint;
    if (!next) onComplete();
  });
  $("sb-reset").addEventListener("click", () => {
    state = createSystemState(); save(); syncControls(); renderChecks();
    $("sb-feedback").textContent = "System reset to the original fictional workstation.";
    $("sb-access-result").textContent = "Choose an action and test the current permissions.";
  });
  $("sb-test").addEventListener("click", () => {
    const result = testSystemAccess(state, $("sb-test-user").value, $("sb-test-file").value, $("sb-test-action").value);
    $("sb-access-result").textContent = result.reason;
    $("sb-access-result").classList.toggle("is-allowed", result.allowed);
    $("sb-access-result").classList.toggle("is-denied", !result.allowed);
  });
  syncControls();
  renderChecks();
}
