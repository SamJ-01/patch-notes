# The lab depth standard

The owner's bar (19 Nov): "I truly want people to feel like no step was missed in the thought process." The VLAN labs set it.
Every lab is brought up to this, one at a time, and `tests/test_core.py` `LabDepth` checks the ones that are (`DEEP_LABS`).

## Every lab
1. **Why before how.** A short intro (about 30 words) that says what you'll do and why it matters, and the picture first.
2. **Every action has three layers of help**, each one step further than the last:
   - a **hint** that nudges (what to think about, not the answer);
   - a **"show me"** that points at the exact place or fills in the exact command (`walk` in console labs, `where` in
     evidence labs, the question's own "Stuck?" steps);
   - a **why** after it's done, so the reason sticks, not just the result.
3. **A guided route.** Someone who just wants to follow along can step through every objective, with every step filled in
   and explained, and still learn the reason for each one. Doing it yourself is always allowed and always moves it on.
4. **Failsafes.** A wrong move is explained in plain words (what you did, why it didn't work, what to do instead), never
   just "wrong" or "invalid input". Two misses in a row offer the way on. A rejected action never moves progress. There is
   always a way back (reset, step back) and never a dead end.
5. **Real.** Output, errors and shortcuts match the real tool (say which), the usual abbreviations work, and anything
   simplified says so in `simplification`.
6. **Everywhere.** Works at 390 px, by keyboard and with a screen reader; the safety note says what's safe.
7. **A finish.** It ends with what you learned and where to go next.

## By kind
- **Console labs** (vlan, terminal, nettools, perms): `tasks[].walk` `[device, mode, command, why, enter?]`, `hint`, `why`,
  `nudge` (hint 1 of 3, the idea without the command), `found` (what the step showed);
  tips for the common mistakes in that shell (see `walk.js` `explainError`); tested to complete from a fresh start using only
  the walk.
- **Question labs** (doc, log, quiz): each step has a `hint`, a `where`, an `explain`, and `notes`, one per option (None at the
  answer): why that answer is tempting and why it's wrong, pointing back at the evidence, never naming the right answer (the
  explanation still comes from choosing it). A miss teaches instead of saying "Look at the evidence again".
- **Interactive labs** (the rest): reviewed one by one against the list above; each gets its own guided route.

## Where each lab stands (24 Nov)
- Done: `vlans`, `intervlan`, `linux-terminal` (19 Nov: walk with paths that work from any folder, Guided strip, `explain()`
  tips for Windows commands, capitals, case-sensitive names, a file in another folder, running a script without ./, missing x,
  unquoted phrases, sudo, rm on a folder, mkdir before touch, typos; rescue after two errors).
- Done: `net-detective`, `recon-basics` (19 Nov: walks where some steps are meant to fail, a dead DNS server and an
  out-of-scope target; `explain()` reads what a timeout or refusal tells you; nslookup, dig and host all count as a lookup).
  The strip is now shared: `static/js/labs/guide.js` (Linux and network tools labs).
- Done: `permissions` (19 Nov). Existing Linux and network console labs meet the standard, with three-step hints.
- Done (30 Nov): the PowerShell path (17 stops, `win-ps-*` and `win-compare`). `powershell.js` imitates Windows PowerShell 5.1
  on Windows 11: real output layouts (Get-ChildItem's Mode/LastWriteTime/Length table with CR LF sizes, Select-String's
  file:line:text, Get-Process's table, Get-WinEvent grouped by provider, list-format Get-NetFirewallProfile), the real error
  layout (message, At line:1, tildes, CategoryInfo, FullyQualifiedErrorId), parameter prefixes (ambiguous ones refused, as
  in PowerShell), positional binding (Select-String's first word is the pattern), case-insensitive paths, mkdir/md, an object
  pipeline for Where-Object (block and short forms), and "[Simulator: ...]" for real commands it lacks. `explain` tips:
  Linux commands, native Windows programs, a space for the hyphen, a misspelt cmdlet, Linux options, ambiguous prefixes, a
  file in another folder, and `>` for `-gt` (which writes a file, as it really does). Every stop has a why-first intro and a
  `found` line. Tests: powershell.test (walks, layouts, errors, binding, tips).
- Done (30 Nov): `three-ways-to-root` (privesc.js): bash's own "command not found" (with a tip for Windows commands and capitals),
  "[Simulator: ...]" for real commands it lacks, tips for `sudo -l dev` without -U and for chmod modes that leave others w,
  arrow-key history, the hint opening at the command's shape after two mistakes, and a `hint` and `found` line per objective
  (the found lines checked against the shell's output). In `DEEP_LABS`.
- Done (30 Nov): `talk-to-the-api` (api.js): each objective has a `route` of moves (requests, or a fix to switch on) and pure
  `nextMove` reads the history so "Fill in the next step" walks any objective from wherever the learner is (a 401 or 405 never
  counts, and it never dead-ends); three hint levels (nudge, `look`, fill); pure `tipFor` explains a response that didn't
  move you on (no token, a path outside /api/v1/, the wrong method, a fix switched on too early, valid JSON when it should break);
  two such sends open the hint. Tests in api.test (the whole lab finished from its routes).
- Done (30 Nov): `sqli-shop` (sqli.js): each objective has a `route` (the ORDER BY count-down before the UNION, the
  information_schema lookups before the dump, ticking the fix before the last attack) and pure `nextMove`, so "Fill in the
  next step" fills the form from wherever the learner is (they press the button); three hint levels (`nudge`, `look`, fill);
  pure `taskTip` for a request on the wrong form, an attack before the fix, or the fix left ticked too early; "What just
  happened" now explains -- without its space (MySQL's real error 1064); two misses open the hint. Tests in sqli.test.
- Done (30 Nov): bits, mitm, synflood, peel, attackpath, finding and pcpower. The shared ladder (`hints.js`
  `hintLadder(root, redraw, act)`) offers "Do this step for me" once the answer shows; each lab's `act` sets its own controls
  for that objective from a pure plan and leaves the deciding press to the learner, focused and outlined: pcpower `plan`
  (one part out), bits `planByte` (every switch but the last), synflood and attackpath `PLAN`, mitm `planActs` (the set-up
  from whatever state the caches are in), peel `nextOp` (one layer per press) and `RIGHT_ACTIONS`, finding `TASK_FIELDS`,
  `nearlyOrdered`, `replyIndex`. tests/guided.test runs every plan plus that press through the lab's own rules.
- Done (30 Nov): the network builder's free goals. Every step `nextStep` names now carries a `move` (add, cable, PC settings,
  IOS lines, ping, DHCP), and "Do the next step for me" in each goal's hint runs it with pure `applyMove` through the
  builder's own actions, typing real IOS into the device's command line from whatever mode it's in (shown, and undoable).
  Tested: each goal reached from an empty canvas, and all five in a row on one network, never repeating a move that
  changed nothing. On the way: the route hint now gives each PC an address in its own VLAN's network (it gave every PC the
  first VLAN's), and the route goal reads the ping's own "Routed" result, so a ping typed on any command line counts.
- Every lab with objectives now has a guided route.
- Done (13 Dec): subnetting failsafes. A malformed practice answer (not an address, a number over 255, a prefix where a mask
  is asked) is explained by pure `formatProblem` and never marked; the typed text stays to correct. A wrong answer opens
  with "What went wrong" from pure `mistake`: the broadcast or a host given for the network (and the reverse), the address
  you were given, a neighbouring block, the /24 answer for a split inside the octet, hosts without the −2 (or −1), a bit
  count, the mask for another prefix, the wildcard mask, and for host needs a prefix too small or not the smallest. Never
  repeats the answer. Tests: subnet-mistakes.test. Network builder rechecked the same day against all seven rules: met
  (model `issues` explain bad addresses, gateways off-network, duplicates, VLAN and trunk mismatches; pings give a reason;
  cabling errors are explained; undo; the step-by-step course; per-goal hints and "Do the next step for me").
- Done (30 Nov): the Linux tool stops (`tool-*`), held by `LabDepth` alongside the PowerShell stops (`DEEP_PREFIXES`).
- Done (30 Nov): the CMD stops (13 `win-*`). `cmd.js` imitates cmd.exe on Windows 11: the real `dir` layout (volume header,
  <DIR>, sizes with CR LF line ends, File(s)/Dir(s) totals) and `dir /b`, the real `ipconfig`, `whoami` as pc-04\analyst,
  `ver`, cmd's own error wording (Linux commands get the real "not recognized" plus a tip), case-insensitive paths, `cd..`
  and `cd \`, mkdir making folders on the way, the overwrite prompts of copy and move and del's prompt on a folder (as
  Simulator notes; nothing changes), and "[Simulator: ...]" for real commands it lacks. Tips: Linux commands, PowerShell
  cmdlets typed into CMD, misspellings, findstr's order, unquoted names with spaces, a file in another folder, cd into a file,
  each command's missing arguments. Tests: cmd.test, including that every "What that showed" line agrees with the real output.
- Question labs (56 labs, 294 steps): wrong-answer notes on every multiple-choice question in every lab (19 Nov; the 10 exam-route labs first, 41
  questions, then the other 46, 209 questions; `WrongAnswerNotes` requires them everywhere).
- Interactive labs (reviewed 19 Nov, one by one):
  - Already met it: vishing (per-reply feedback, risk and debrief), hashing (why/wrong per question), sqli-shop (hint and
    why per objective), wiring (red pins plus the reference table), corridor (every wrong door explained), subnetting
    (worked method on every answer), the two journey labs, the TCP handshake and Telnet vs SSH demos (narrated, nothing to
    get wrong).
  - Brought up: firewall-packet (a Hint that walks the rules above the deciding one, pure `hintFor`/`missReason`, and "Why
    the rules above didn't match" in every verdict), topologies (a wrong pick says what that layout looks like, `missNote`,
    each topology's `looks`), osi-model (`layerNote`: what the layer you picked does), ports-protocols (`pickNote`: what
    the port or protocol you picked really is), network-builder (a Hint per goal, in the builder's own words) and
    cvss-builder (a clue question per wrong metric, `CVSS_CLUES`, never the value). Tested in firewall.test and labs.test.
- Held (5 Dec, audit A9): every interactive lab (33) is now in `LabDepth.INTERACTIVE`, each with the test file that checks its
  help, and the list must match the labs (a new interactive lab fails until it's added). Each has an intro and a
  `simplification`; eight had none (OSI, topologies, ports, subnetting, TCP handshake, Telnet vs SSH, wiring, CVSS) and now
  say what they simplify. Twelve modules never showed their note (the five with one written: corridor, firewall, vishing and
  both builders), so `moduleLab` adds it when the module doesn't. The CVSS clue questions are tested (one per metric, a
  question, never a value label). Still by review, not test: the per-lab feedback wording itself.
- Question labs, 7 Dec (all 61, 347 questions): every question has a `hint` and a `where` (278 were added), so "Stuck?"
  always starts with a nudge and "Show me where" lights the exact line; `LabQuestionHelp` checks the hint is short and
  never contains the answer, and the where is on one line of that lab's own evidence. Every lab (all 156) now has a
  `simplification`: 47 question labs had none, most saying "simulated" in the evidence without saying what was left out
  (`test_every_lab_says_what_it_simplifies`). Question labs never showed the "How this differs from real life" fold, even
  the 14 that had a note; `completeLab` now does, and the smoke signature checks it on `#lab-sqli-log`. Labs that show how an attack is done carry an amber note that doing it for
  real needs permission (new notes `attacklog`, `physical`, `flood`, `intercept`; `SafetyNotes.ATTACK_LABS`), and the
  hashing lab says to use made-up passwords. Two content slips fixed on the way: one IDOR invoice had two owners, and the
  asset register called Halstead & Rowe solicitors (the shift has them as accountants, about 80 staff). The finish is
  shared by every lab (`showDoneCard`: the skill, "Where this leaves the topic", a computed next step), so labs need no
  `next` of their own; the three drills end on "All missions and labs", as they are side tasks.
- `parts-that-fit`, `pull-a-drive`, `run-the-cable`, `share-and-folder`, `clean-the-pc`, `lock-the-switch`, `which-way-out` (24 Dec): also on
  labkit.js. Every wrong choice gets its own reason, no move is a dead end, and each has three hints per objective.
- `decoy-file`, `choose-a-supplier`, `save-the-evidence` (23 Dec): built on `static/js/labs/labkit.js`, which gives a lab its
  heading, objectives with the three-step hint ladder on the current one, a `why` once each is done, and the finish. Every
  choice, wrong ones included, says what happened and why, and nothing dead-ends: change the choice and run it again.
