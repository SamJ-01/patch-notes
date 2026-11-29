// Shared responsibility, seen (29 Nov; course week 3). Nine layers from your data down to the data centre, and four ways
// to run them: on your own premises, IaaS, PaaS and SaaS. Switch between them and the line between "you" and "the
// provider" slides up the stack, layer by layer. The top two (your data, and who can get to it) never move.
// Pure rules (owner, yours) are tested in tests/shared.test.mjs; mount() draws. Used as the picture on the
// "VM or cloud?" lab (lesson: cloud).

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const LAYERS = ["Your data", "Accounts and access", "Applications", "Runtime and middleware", "Operating system", "Virtualisation", "Servers and storage", "Networking", "Physical data centre"];
// How many layers, from the top, are yours in each model.
export const MODELS = [
  { id: "onprem", name: "On-premises", yours: 9, example: "Your own server room", say: "Everything is yours, down to the locks on the server room door." },
  { id: "iaas", name: "IaaS", yours: 5, example: "A virtual machine (Azure VMs, Amazon EC2)", say: "The provider runs the hardware and the virtualisation. The operating system up is yours, including patching it." },
  { id: "paas", name: "PaaS", yours: 3, example: "A managed platform (Azure App Service, Google App Engine)", say: "You bring the app and its data. The provider patches the operating system and the runtime." },
  { id: "saas", name: "SaaS", yours: 2, example: "Ready-made software (Microsoft 365, Salesforce)", say: "The app is theirs too. Your data, who can sign in, and the settings you choose (sharing, MFA, retention) are still yours." },
];
export const owner = (model, layer) => { const m = MODELS.find(x => x.id === model); return LAYERS.indexOf(layer) < m.yours ? "you" : "provider"; };
export const yours = model => LAYERS.filter(l => owner(model, l) === "you");
export const patchesOs = model => owner(model, "Operating system") === "you" ? "You do" : "The provider does";

export function mount(el, { head = true } = {}) {
  let model = "iaas";
  el.innerHTML = `<figure class="xpl shr">
    ${head ? `<div class="xpl-head"><div class="eyebrow">See it at work</div><b>Who looks after what</b></div>` : ""}
    <div class="shr-seg sf-seg" role="group" aria-label="How it's run">${MODELS.map(m => `<button type="button" data-m="${m.id}" aria-pressed="false">${esc(m.name)}</button>`).join("")}</div>
    <div class="shr-grid">
      <ol class="shr-stack" aria-label="The layers and who looks after each">${LAYERS.map((l, i) => `<li style="--i:${i}"><span>${esc(l)}</span><em></em></li>`).join("")}</ol>
      <div class="shr-read" aria-live="polite"></div>
    </div>
    <p class="muted xpl-foot">Simplified: providers draw the line slightly differently (Microsoft, AWS and Google each publish their own version), but your data and who can get to it are yours in every model.</p>
  </figure>`;
  const paint = () => {
    const m = MODELS.find(x => x.id === model);
    el.querySelectorAll("[data-m]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.m === model)));
    el.querySelectorAll(".shr-stack li").forEach((li, i) => {
      const o = owner(model, LAYERS[i]);
      li.className = o; li.querySelector("em").textContent = o === "you" ? "You" : "Provider";
      li.classList.toggle("edge", i === m.yours - 1 && m.yours < LAYERS.length);
    });
    el.querySelector(".shr-read").innerHTML = `<b>${esc(m.name)}</b><span class="muted">${esc(m.example)}</span><p>${esc(m.say)}</p><p class="shr-q">Who patches the operating system? <b>${patchesOs(model)}.</b></p>`;
  };
  el.addEventListener("click", e => { const b = e.target.closest("[data-m]"); if (b) { model = b.dataset.m; paint(); } });
  paint();
  return { set: m => { model = m; paint(); } };
}
