// Simulator labs save part-way (11 Dec, the owner: "get 1 and 2 done"). Each terminal lab keeps the list of what the
// learner did (commands typed, and in the permissions lab the switch grid) on this device as `pn-labrun:<id>`. On return
// a "Carry on" / "Start again" bar offers it, and carrying on plays the list back through the same simulator, so a save
// can never do more than typing could. A device convenience, not exported progress (that stays in P.labSteps).
export const MAX = 400;          // actions kept; past this the rest of the session simply isn't saved
const LONG = 4000;               // the longest string kept (a saved script in the editor)
const KEY = id => `pn-labrun:${id}`;

// Pure: an untrusted save (a string or a parsed value) to a list of actions, each an array of 1 to 4 short strings.
export function clean(raw) {
  let v = raw;
  if (typeof raw === "string") { try { v = JSON.parse(raw); } catch { return []; } }
  const acts = v && typeof v === "object" && Array.isArray(v.acts) ? v.acts : [];
  return acts.filter(a => Array.isArray(a) && a.length >= 1 && a.length <= 4 && a.every(s => typeof s === "string" && s.length <= LONG)).slice(0, MAX);
}
export function load(id) { try { return clean(localStorage.getItem(KEY(id))); } catch { return []; } }
export function clear(id) { try { localStorage.removeItem(KEY(id)); } catch { /* storage blocked: nothing kept */ } }

// A recorder for one lab: push() keeps an action and saves; the caller plays a list back with its own run function.
export function recorder(id) {
  const acts = [];
  let replaying = false;
  const save = () => { try { localStorage.setItem(KEY(id), JSON.stringify({ v: 1, acts })); } catch { /* storage blocked */ } };
  return {
    acts,
    // A new action by hand retires the "Carry on" bar: from then on this session is the save.
    push(a) {
      if (!replaying) document.getElementById("lab-resume")?.remove();
      if (acts.length >= MAX) return;
      acts.push(a.map(String)); save();
    },
    // A save is replayed through the lab's own handlers, which record each action again, so the list rebuilds itself
    // from only what still runs.
    replay(list, run) { replaying = true; try { for (const a of list) run(a); } finally { replaying = false; } },
    clear() { acts.length = 0; clear(id); },
  };
}

// The bar: shown above the terminal when a save exists and the lab isn't finished. onGo replays; Start again forgets it.
export function offer(where, id, saved, { onGo, what = "command" } = {}) {
  if (!where || !saved.length) return null;
  const n = saved.length, box = document.createElement("div");
  box.className = "m-resume lab-resume"; box.id = "lab-resume"; box.setAttribute("role", "region"); box.setAttribute("aria-label", "Carry on where you left off");
  box.innerHTML = `<p><b>You were part way through this lab.</b> ${n} ${what}${n === 1 ? "" : "s"} saved on this device.</p>
    <div class="row"><button type="button" class="btn brand" data-labresume="go">Carry on</button><button type="button" class="btn ghost" data-labresume="fresh">Start again</button></div>`;
  where.insertAdjacentElement("beforebegin", box);
  box.addEventListener("click", e => {
    const b = e.target.closest("[data-labresume]"); if (!b) return;
    box.remove();
    if (b.dataset.labresume === "go") onGo(saved); else clear(id);
  });
  return box;
}
