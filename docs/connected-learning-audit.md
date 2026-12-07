# Connected learning audit and proposal

**Date:** 1 December 2026  
**Scope:** Current lesson, lab, learning-path and Network+ content on the private development branch. This is a content and learning-design audit, not a code or accessibility audit.

## Executive finding

PATCH//NOTES already contains many strong individual learning experiences. The primary weakness is not simply missing content. It is that the site has limited explicit modelling of how concepts depend on, explain, cause, prevent or appear alongside one another.

The current topic loop (Understand → Experiment → Diagnose → Prove it) is a good foundation. However, it groups activities by their owning lesson; it does not describe the knowledge relationships a learner needs to build, nor ensure that an activity revisits and applies earlier concepts. The Network+ path is a mostly linear sequence of resources, not yet a connected progression of understanding.

**Recommendation:** make the learner-facing experience a narrative journey through one growing network. Introduce each device and protocol only when the learner encounters the problem it solves. Pair each explanation with a practical build/experiment, then a fault to diagnose. Preserve the existing learning loop and reuse current lessons/labs wherever possible. A typed concept-relationship layer may support prerequisites and links behind the scenes, but it is not the primary learner interface. The detailed chapter-by-chapter plan is in [the Networking Learning Journey blueprint](networking-learning-journey.md).

## 1. What exists today

Repository inventory on this branch:
- 33 lessons.
- 149 labs.
- 14 learning paths.
- Network+ content map with 25 objectives and 84 original practice questions (three questions per objective for objectives 1.1–5.4, and twelve for 5.5).
- A four-stage topic loop in `src/app/06-learn.js`: Understand, Experiment, Diagnose, Prove it.
- Exam objectives map to lessons, labs, missions and tools.
- Lab quality standard in `docs/lab-depth-standard.md`: why before how, hint/show-me/why, guided route, explained mistakes, realistic output, accessibility and a finish.

### Existing networking material

| Concept area | Existing material | What it already does |
|---|---|---|
| OSI and data | `osi-model`, `bits-on-the-wire` | Layer overview and binary/ASCII transmission |
| Addressing | `subnetting`, DHCP and DNS missions, `ipv6-read` | Addressing, subnet masks, address assignment and name resolution |
| Packet journey | `finding-the-server`, `one-request`, `networking` lesson diagram | Follows a request to a server and back |
| Switching | `vlans`, `intervlan`, `network-builder` | VLANs, 802.1Q trunks, router-on-a-stick and ACLs |
| Wireless | `wireless` lesson, `wifi-survey`, `rogue-or-misconfig` | Bands, channels, security and survey evidence |
| Troubleshooting | `net-detective`, `slow-network`, `change-broke-it` | DNS, ping, traceroute, latency, jitter, packet loss and change evidence |
| Network attacks | `man-in-the-middle`, `tcp-handshake`, `syn-flood` | ARP spoofing, DAI and TCP queue behaviour |
| Operations | `network-ops` lesson | Monitoring, change control, racks, power, recovery objectives and hot/warm/cold sites |

The Network+ route currently contains 17 stops. It includes the networking lesson, OSI, ports, bits, subnetting, cable wiring, wireless, VLANs, inter-VLAN routing, network operations, modern networks, IPv6, DHCP, DNS and two troubleshooting activities.

## 2. What is working and should be preserved

1. **The four-stage learning loop is already a strong design decision.** Do not replace it with another generic lesson template. Extend it so the stages make meaningful use of relationships between concepts.
2. **There are substantial interactive labs.** VLANs and inter-VLAN routing each have multi-step guided activities; ARP spoofing/DAI has a five-stage experiment; the slow-network case uses collected evidence; the Wi-Fi survey uses real-style scan output.
3. **The site already uses scenarios.** Kestrel Dental's slow network, the rogue wireless access point and the ARP spoofing experiment are good examples of context creating a reason to learn.
4. **Exam coverage is mapped honestly.** The Network+ map records partial coverage and named gaps instead of implying that every objective is fully taught.
5. **The lab-depth standard is unusually useful.** Keep its accuracy, simplification notes, guided routes and explanations of wrong actions as non-negotiable.

## 3. Main gaps found

### A. Activity ownership is not the same as conceptual connection

The learning loop in `src/app/06-learn.js` finds labs by their `lesson` field and optional `also` values. It then groups them into Experiment or Diagnose. This tells the site which topic an activity belongs to, but not:
- what knowledge the learner needs before starting it;
- which earlier concept it builds on;
- what problem makes the concept relevant;
- which later concept uses it;
- which misconceptions or competing explanations it should distinguish.

Across the content, there are fields such as `lesson`, `also`, `stage`, `series`, `part`, `prev` and `next`, but no consistent typed concept graph for prerequisites, causes, dependencies, contrasts or application.

### B. The Network+ path is coherent as a list, but not yet as a learning progression

The path contains useful resources, but the sequence moves between topic groups without consistently making the bridge explicit. For example:
- OSI appears early, before the learner has had a guided, connected experience of diagnosing a fault through the layers.
- VLANs and inter-VLAN routing are present, but the pathway does not lead the learner through the full chain from Ethernet/MAC learning to switching, broadcast domains, trunks, STP, BPDUs and switch-port protections.
- The two-part request journey exists, but is not part of the Network+ path's 17 stops.
- The network builder, topologies, TCP handshake, ARP/DAI and several other useful experiences are available elsewhere but are not all woven into that route.
- Some lessons are broad reference summaries. They give useful facts but do not always create a practical reason to retain them.

This means a learner can complete the path without necessarily experiencing all the relationships that a mixed mock question expects them to recognise.

### C. Some mock concepts are missing, shallow or disconnected

A targeted search of the current content found:

| Concept from the learner's mock experience | Current position in PATCH//NOTES | Audit finding |
|---|---|---|
| Duplicate IP addresses | Appears in Network+ PBQ material and a practice question; IP addressing and OSI are taught separately | The scenario-to-Layer-3 reasoning needs a connected teaching activity |
| VLAN trunking | Taught hands-on in `vlans` and `intervlan`; 802.1Q is in the glossary and questions | Present, but needs stronger links to VLAN purpose, tagging, access ports, routing and faults |
| STP | Mentioned in VLAN lab and Network+ questions | The VLAN lab explicitly says STP is not modelled; no progressive STP/BPDU experiment found |
| BPDU Guard | No direct content match found in the content or source search | A genuine content gap; explain BPDU, edge ports, STP and the protection before testing the control |
| Spectrum analyser | No direct content match found | A genuine content gap; wireless survey covers bands/channels and scan output, but not spectrum analysis as a tool |
| Flood Guard | No direct content match found | Do not add this term until the mock's exact intended feature/vendor terminology is verified |
| Hot site | Explained in the Network Operations lesson and glossary; tested in questions | Present as a definition, but would benefit from a scenario that makes recovery time and data currency matter |
| Wireless interference | Touched in wireless content and slow-network evidence | Needs a stronger visual distinction between Wi-Fi channel congestion, non-Wi-Fi RF interference, signal strength and roaming |

The exam map itself already identifies wider partial-coverage gaps. Examples include IDS/IPS, NAS/SAN, CDN and QoS depth; fibre and transceivers; static/dynamic routing protocols; STP; wireless antennas, roaming and heat maps; physical installation practice; active-active/active-passive availability; NTP and DNS record types; VPN types; port security, NAC and screened subnets; cable testing, interface errors and PoE; and further troubleshooting tools.

These are not all equally urgent. They should be prioritised by exam relevance, prerequisite value and the number of other concepts they unlock.

### D. OSI is at risk of being taught as a memorisation exercise

The existing OSI lab gives learners a way to explore layers, but the key learning outcome needs to be stronger: use the model as a troubleshooting lens.

A learner should be able to reason:
- Is there a physical signal or link?
- Can local devices exchange frames?
- Is IP addressing/routing correct?
- Is the transport connection/port working?
- Is the application service responding?

Then show how the seven-layer model expands that view. Teach common mappings, but explicitly explain that real faults can cross layers. Duplicate IP, for example, is an IP-addressing problem at Layer 3, but ARP behaviour and symptoms may be visible at Layer 2.

### E. Assessment is too easy to keep separate from learning

The Network+ bank has 84 questions, generally three per objective. Questions provide explanations and distractor notes, which is good. However, an objective-mapped question bank does not automatically test whether the learner can transfer knowledge across topics.

A learner can answer a question immediately after a lesson through short-term recognition, yet fail a mixed scenario several days later. We need deliberate interleaving, cumulative cases and spaced retrieval, not simply more questions.

## 4. Proposed solution: a concept graph plus a progressive case

### 4.1 Add a typed concept relationship model

Create a private content data file such as `content/concept-map.json`. It should reference existing lesson/lab/mission/objective IDs rather than duplicate their explanations.

Each concept should have:
- a stable concept ID and plain-English name;
- a short statement of the problem it solves;
- prerequisite concept IDs;
- typed relationships to other concepts;
- linked lessons, experiments, diagnosis cases and exam objectives;
- common misconceptions or confusions;
- one or more scenario IDs where the concept is applied.

Use a small controlled relationship vocabulary:
- `requires`: knowledge needed first;
- `builds_on`: develops an earlier concept;
- `explains`: helps explain an observed behaviour;
- `causes`: one condition can produce another;
- `prevents`: a control reduces or blocks a problem;
- `contrasts_with`: concepts learners commonly confuse;
- `applied_in`: where the learner uses the concept;
- `assessed_by`: linked question/objective.

Keep relationships directional where direction matters. Validate IDs and detect broken links/cycles in tests. Do not infer prerequisites automatically from lesson order.

### 4.2 Keep concept relationships backstage and useful

A typed concept relationship model can support prerequisites, content mapping and optional reference links. It must not become the main learner-facing navigation. The learner should experience the growing network story first. If relationships are shown, keep them local and contextual. For a substantial lesson or lab, show a compact, useful connection panel:
- **Why this matters:** the problem this knowledge helps solve.
- **You need to know:** the small number of prerequisites, with links.
- **Connects to:** related concepts and the relationship explained in a few words.
- **You'll use this when:** a scenario or later activity where the concept matters.
- **Come back to this:** a later mixed scenario that deliberately reuses the concept.

Avoid turning every page into a huge spider diagram. Use a small local map around the current concept, with an optional larger interactive map for exploration.

### 4.3 Build a progressive networking journey (primary learner experience)

The primary experience is a continuous story, not a concept graph. Use one fictional organisation and one network that grows over time. Each chapter introduces a real need or failure, then teaches and lets the learner build or experiment with the technology that solves it. The learner should connect devices, configure equipment, inspect traffic, observe consequences, make mistakes and troubleshoot. The next chapter should answer a question created by the previous one. See [networking-learning-journey.md](networking-learning-journey.md) for the complete mapping to existing assets and lab design.

Suggested progression:
1. **Get two devices talking:** Ethernet, physical link, MAC addresses, frames, switch learning.
2. **Reach another network:** IPv4, subnet masks, gateway, ARP, routing.
3. **Find a service:** DHCP, DNS, ports, TCP/UDP and the application request journey.
4. **Understand where it fails:** OSI as a troubleshooting method, using evidence rather than memorised layer labels.
5. **Separate departments:** VLANs, access ports, 802.1Q trunks, native VLANs and inter-VLAN routing.
6. **Keep switching stable:** redundant links, loops, STP, BPDUs, root bridge and BPDU Guard.
7. **Protect address assignment and local traffic:** rogue DHCP, DHCP Snooping, ARP spoofing, DAI and port security.
8. **Make wireless reliable:** bands, channels, signal, interference, spectrum analyser, site survey and roaming.
9. **Keep services available:** monitoring, baselines, QoS, resilience, hot/warm/cold sites, RPO/RTO.
10. **Investigate a mixed incident:** combine addressing, switching, routing, wireless and operations clues without naming the topic for the learner.

The network should evolve; later cases should reuse earlier equipment, addresses and design decisions. This creates continuity and gives each new technology a reason to exist.

### 4.4 Use a repeatable reasoning pattern in scenarios

Teach learners to work through:
1. **Observe:** what is the user reporting?
2. **Locate:** who or what is affected, and where?
3. **Gather evidence:** what do the outputs, diagrams or measurements show?
4. **Form a theory:** which concept explains the evidence?
5. **Test:** what check would confirm or reject that theory?
6. **Resolve:** which change addresses the cause?
7. **Verify:** what proves the service now works?

Do not reveal the topic in the scenario title. Use evidence and feedback to teach the distinction between a tempting answer and the right explanation.

### 4.5 Make retention deliberate

Use:
- short retrieval prompts at the start of later lessons;
- mixed-topic questions after each small group of concepts;
- delayed revisits to earlier concepts in new scenarios;
- cumulative cases that combine three or more concepts;
- confidence ratings alongside answers, so correct guesses can be distinguished from secure understanding;
- feedback that explains why distractors are tempting and what evidence rules them out.

Do not rely on XP or completion alone as evidence of mastery. Track recent accuracy, confidence and performance on unfamiliar mixed scenarios separately.

## 5. OSI-specific design recommendation

Do not begin with seven labels to memorise. Start with a real packet journey and a practical troubleshooting ladder.

First teach five operational questions:
1. Physical: is there a working signal/link?
2. Data Link: can devices communicate on the local link/VLAN?
3. Network: are IP addresses, masks, gateways and routes correct?
4. Transport: can the correct port and transport connection be established?
5. Application: does the required service/protocol work?

Then map these to the full seven-layer OSI model, explaining Session and Presentation in context and noting that TCP/IP models group responsibilities differently.

Let learners inspect a single request as it is encapsulated and decapsulated. Then present faults (bad cable, wrong VLAN, duplicate IP, missing route, blocked port, DNS failure, TLS/certificate issue) and ask which evidence would narrow the fault. Make clear that layer mappings are useful heuristics, not a claim that every fault belongs to exactly one layer.

## 6. Delivery plan

### Phase 1: finish the audit and model the relationships
- Complete a content-to-concept inventory for all major learning tracks, not only Network+.
- Identify duplicate explanations, isolated activities, missing prerequisites and unlinked follow-up activities.
- Build the first concept map for networking.
- Validate every reference against actual content IDs and exam objectives.

### Phase 2: build a small pilot
- Improve the OSI learning experience as a troubleshooting tool.
- Connect the existing addressing, packet journey, VLAN, wireless and troubleshooting experiences.
- Add only the highest-value missing concepts revealed by the audit.
- Build one cumulative network case that reuses earlier learning.

### Phase 3: test whether it sticks
- Write mixed scenarios that combine earlier and later concepts.
- Test them immediately and after a delay.
- Compare performance on familiar questions with unfamiliar scenarios.
- Ask learners to explain their reasoning, not only select an answer.
- Use observed failures to refine the graph and pathway.

### Phase 4: extend the pattern
Apply the same approach to security, operating systems, cloud, scripting and IT support. Reuse the relationship model and scenario framework; do not force every subject into a network-style simulation.

## 7. Success criteria

The pilot is successful when a learner can:
- explain a concept and the problem it solves;
- identify its prerequisites and related technologies;
- recognise when it applies in a scenario that does not name it;
- choose evidence that distinguishes it from similar explanations;
- apply it alongside previously learned concepts;
- retain and reuse it after a delay.

## 8. Decisions to preserve

- Keep the existing four-stage topic loop. Improve its relationships rather than replace it.
- Keep the existing content and labs where they are already effective.
- Use a data-driven relationship model, not manually maintained hardcoded links on every page.
- Start with networking because the mock experience exposed the gap there, but design the system to work across the whole site.
- Verify ambiguous vendor-specific terms (including "Flood Guard") against the exact question source before teaching them as universal networking concepts.
- Do not create a huge all-in-one simulator as the first step. Build a connected pathway from reusable, focused learning experiences.

## Audit limitations

This audit inspected the current development branch's lesson, lab, path and Network+ JSON content, the topic-loop implementation, concept-diagram renderer, lab-depth standard and project documentation. It did not independently review every one of the 149 labs in a browser, every exam bank, or external exam-provider terminology. The targeted content searches above are evidence of presence/absence in the inspected repository, not proof that a concept cannot appear under another wording or in an unsearched external source.

## Implementation follow-up — 3 December 2026

The 1 December findings above describe the state at the time of that audit. Since then, the Network Builder has gained bounded teaching models for switch MAC learning/forwarding, ARP next-hop cache entries, per-VLAN STP roles, BPDU Guard and DHCP Snooping. Their limits are documented in the Network Builder lab's `simplification` field and in `docs/networking-learning-journey.md`. They should not be described as full packet-level or vendor-complete implementations.

The first-run Network Engineer route has also been reviewed end to end. The Networking basics lesson is only an orientation; the guided Network Builder course, physical/bits practice, subnetting and DHCP/DNS missions supply the additional foundations before the Hopper request journey. The Hopper primer now makes the change from the office topology to a phone/home-network example explicit, and links learners back to the complete pathway. Part 1 now orders DNS, ARP, routing, NAT, server ports and network tiers; part 2 states its dependency on part 1.


## Implementation follow-up — 3 December 2026 (networking concept map pilot)

The first implementation of the relationship model is now in the development worktree:

- `content/concept-map.json` began as an 11-concept networking pilot and has since been extended across the full catalogue. The current map contains 37 concepts and 107 typed relationships, referencing existing lesson and lab IDs rather than copying their teaching content.
- The concepts cover physical links/Ethernet, switching and MAC learning, addressing/subnets, ARP/neighbours, routing, ports/transport, DNS/application requests, OSI troubleshooting, VLAN segmentation, wireless and network operations/change.
- The controlled relationship vocabulary includes `requires`, `builds_on`, `explains`, `causes`, `prevents`, `contrasts_with`, `applied_in` and `assessed_by`. Each relationship includes a plain-English reason. The prerequisite subgraph is validated as acyclic.
- `build.py` includes the map in the generated client data. Lesson and lab pages use a compact contextual **How this connects** panel, showing no more than two relevant concepts per page. It presents prerequisite links, useful onward connections and the scenario in which the concept is applied. It does not replace the existing learning loop or become a giant graph.
- Regression coverage: `tests/concept-map.test.mjs` validates IDs, references, relationship types and prerequisite cycles; `tests/concept-panel.browser.mjs` checks six mapped lesson/lab pages at desktop-dark and mobile-light.

This is a pilot, not a completed site-wide concept graph. Review the rendered panels and mappings before extending the same schema to Security, Linux/Windows, Cloud and IT Support. Do not infer prerequisites solely from lesson order; keep them explicit and defensible.


### Site-wide extension — 3 December 2026

The initial networking pilot has been extended across the catalogue. The current map contains 37 concepts and 107 typed relationships and references every one of the 33 lessons and all 149 labs. The coverage includes IT support/computer hardware, Linux, Windows CMD/PowerShell, Python, security principles, identity, phishing, malware/ransomware, vulnerability management, SOC/incident response, cryptography, cloud, web application security, governance/risk/law, threat modelling, OSINT, supply chain, OT and AI security.

The learner-facing panel remains deliberately small (at most two relevant concepts per page). It is a local signpost for prerequisites and application, not a new catalogue or graph-first interface. Full-coverage, reference integrity and prerequisite-cycle tests are in place. The targeted browser matrix now checks 19 lesson/lab pages across subjects at desktop-dark and mobile-light.


### Learning-path sequence review — 3 December 2026

The relationship map was then used to inspect all 17 career, exam and tool paths in `content/paths.json`. The first pass exposed a few sequencing problems and some overly broad concept associations. The model was refined so that:

- The short Networking lesson is an overview only; it no longer falsely counts as completion of physical links, addressing, routing, transport and troubleshooting prerequisites.
- The request-journey lab can teach ARP/routing/application flow in one activity without listing concepts taught in that same activity as prerequisites.
- Web application security and web authorisation are separate concepts; identity is a prerequisite for the API/object-access chapter, not for SQL injection and XSS generally.
- Authorisation/scope, virtualisation/cloud models and network firewall policy have their own concepts rather than being folded into broad neighbouring topics.
- The Network+ route now follows the learning sequence: orientation → guided Network Builder → physical links/topologies → addressing → DHCP/DNS → request journey → ports/TCP → OSI troubleshooting → wireless → VLANs/inter-VLAN routing → modern networks/IPv6 → network operations and diagnosis. It reuses existing material and now has 24 stops.
- Existing foundation activities were placed before the relevant later work in PenTest/PenTest+, SOC, Attack & Defence, IT Support and A+ paths. No new labs or lessons were created.

A model-based regression test now checks every `requires` relationship against every path's step order. Current result: zero unmet mapped prerequisites across all 17 paths. This is a consistency check against the authored map, not proof that the teaching content itself is complete; manual curriculum review remains necessary.


### Cumulative scenario connections — 3 December 2026

The existing four focused missions and five PATCH//AGENCY shifts were reviewed before commissioning any new scenarios. The Agency shifts already form a useful progression of mixed-topic work: SOC/identity/incident response (shift 01); phishing, MFA and business email compromise (shift 02); endpoint malware, credential theft, server access and ransomware (shift 03); SQL injection, stored XSS, access control, cloud credentials and customer-data exposure (shift 04); and identity lifecycle, risk, legal duties and compliance (shift 05).

The focused missions supply narrower practice for DHCP failure, DNS diagnosis, SSH compromise and phishing triage. The missing connection was discoverability: the concept map previously referenced lessons and labs only, so it could not point learners from a concept into these mixed scenarios.

The concept records now include validated `practice` references to existing mission and Agency IDs. The contextual connection panel can offer up to two relevant mixed-practice links alongside the existing concept relationships. This reuses the existing simulations; it does not add another scenario catalogue or duplicate content. `tests/concept-map.test.mjs` validates every mission and Agency reference, and the 24-page browser matrix checks that the addressing concept links to the DHCP mission and identity learning links to the MFA/mailbox shift.

This is a navigation and traceability improvement, not yet proof of cumulative mastery. The shifts still need a separate pedagogical review of whether learners must independently combine evidence, explain competing hypotheses and retain concepts after a delay. Do not treat XP, successful closure or a correct final verdict alone as proof of transfer.

### Containment completion check — 3 December 2026

A review of the Agency debrief found that a required containment request still marked `pending` (sent, but with no department reply yet) was counted as successful containment. That was too generous: an unanswered request is not evidence that the action happened. The debrief now passes containment only when the required request has reached `done`; in-flight requests remain visible in the handover's pending list. The existing perfect-shift fixtures now wait for outstanding replies before expecting a clean containment result, and a regression test covers the in-flight case. This does not claim post-action technical verification (for example, independently checking that an endpoint is isolated); that remains a separate limitation in the simulation.

### Python workshop assessment precision — 3 December 2026

A review of the nine-step Python workshop found several completion checks accepted partial or unrelated output: for example, the loop check looked only for the first and last values, and the list/dictionary checks accepted almost any non-empty output. Tightened the checks to require the requested output exactly (including all five loop values in order, all three list items in order, the requested dictionary value, and the expected function/condition/input/debugging result). Added regression cases for missing middle values, extra output, and unrelated output. The workshop still starts with a blank editor, runs real CPython in-browser, and retains staged hints; this change improves assessment accuracy rather than changing the curriculum.

### Windows troubleshooting evidence sequence — 3 December 2026

A focused review of the Windows tool path confirmed that CMD and PowerShell are taught as distinct shells: CMD's text-oriented commands and PowerShell's cmdlets/object pipeline have separate simulators, command behaviour, errors and exercises. The path includes file/folder work, network configuration, processes, services, event logs, local accounts, Defender and firewall inspection. The comparison exercise explicitly contrasts CMD text filtering with PowerShell property-based filtering.

One weakness was that the Windows event-log exercise asked learners to read a timeline but did not require them to check the service whose failure was being investigated. It now requires both `Get-Service -Name Spooler` and `Get-WinEvent -LogName System -MaxEvents 5`. Completion requires both evidence sources; the debrief distinguishes the observed stopped state and event timing from the cause, which the available evidence does not establish. A regression test proves that one command alone cannot complete the exercise and checks the simulated output and interpretation.

This is a small improvement to an existing lab, not another Windows topic or lab. The CMD and PowerShell simulators remain fictional, bounded training environments; neither runs commands on a learner's actual Windows machine.

### Linux command-line assessment precision — 4 December 2026

A review of the Linux tool path, its Bash-like terminal simulator, the Linux lesson and the dedicated permissions/privesc labs found that both pipeline-count exercises (`linux-terminal` and `tool-pipe`) could be completed by running any `grep | wc` pipeline. The check verified command names but not whether the learner searched the intended authentication log, found the expected four failed-login lines or produced the right count. It could also combine evidence from separate commands.

The simulator now records each pipeline's own segments and final output. Those two exercises require a single `grep Failed /var/log/auth.log | wc -l`-equivalent pipeline that returns `4`. Regression cases cover an empty search, the wrong file, evidence split across separate commands and the valid four-line result.

The process-inspection exercise also used `ps aux | grep wget` while the simulator omitted grep's own matching process. That hid a common real-shell false positive. The fixture now includes the grep process, and the task requires `ps aux | grep wget | grep -v grep`; its completion check verifies the final output contains the downloader but not the search command. A regression test checks both the unfiltered and filtered results. The Linux lesson's wording was also narrowed: many system logs live under `/var/log`, but not every event or application log necessarily does.

This is a targeted assessment/content correction, not a new Linux lab. The simulator remains a bounded training model, not a real shell or a complete Linux distribution. Group/ownership and advanced administration behaviour are not fully represented in the basic terminal; the dedicated permissions and privilege-escalation labs model those topics separately.

Final verification for this tranche: Node suite 688/688 passed; Python suite 104/104 passed; offline build passed (33 lessons, 4 missions, 149 labs, 17 paths); general browser smoke passed (40 routes at desktop and phone, signature features on 41 pages, a lab, a shadowed shift, a route, two PBQs and offline); `git diff --check` passed.

### Linux-to-career-path sequencing — 4 December 2026

A journey review found that the SOC career route already placed the Linux lesson and full Linux tool path before the SOC analyst lesson and investigation work. The Penetration Tester career route, however, went from network discovery and scope straight into OSINT and reconnaissance without exposing learners to the Linux tool path at all. The PenTest+ exam route did include Linux, but only after the web/API testing section; its Bash reconnaissance-script exercise therefore appeared before the Linux command-line foundation.

Reused the existing Linux lesson and tool path in the Penetration Tester career route, after the scope/ROE exercise and before OSINT. This preserves the rule that permission and boundaries come before reconnaissance, while giving learners a shell foundation before they move into testing techniques. In the PenTest+ exam route, moved the already-mapped Linux lesson and terminal exercise ahead of the Bash and Python automation-script exercises. Kept Linux permissions immediately before the privilege-escalation audit. No new content or exam activities were added; the exam route still contains only activities mapped to its existing objectives.

The SOC route remains unchanged: its Linux path is already positioned before SOC investigation. These route changes are sequencing and signposting, not a claim that completing the simulated Linux path makes a learner operationally competent on a production Linux host.

The updated SOC, Penetration Tester and PenTest+ path pages were also checked in the browser across dark/light themes and desktop/phone layouts; all 12 route/theme/viewport combinations passed.

### Windows-to-IT Support and SOC integration — 4 December 2026

A route review found the IT Support path repeated the Ports and Protocols lab after it had already been completed earlier in the same route. Removed the duplicate so each stop contributes a distinct practice activity.

The SOC career path had Linux foundations but no explicit Windows endpoint investigation practice, despite the existing Windows tool path already containing focused exercises for local accounts, processes, service/event-log correlation and Defender health. Reused four existing PowerShell labs after the SOC lesson and before the broader log-investigation lab: review local accounts, inspect processes, correlate service state with Windows event logs, and check Defender protection. The full 29-stop Windows tool path was deliberately not inserted into SOC; CMD file-management foundations are useful for support but would add unnecessary length to an analyst route.

The Windows concept-map entry now indexes every stop in the Windows tool path, including the introductory CMD and PowerShell navigation/read/search exercises that were previously missing from its lab references. Regression tests check full concept coverage, the focused SOC sequence and the absence of duplicate IT Support activities. These changes reuse existing labs and do not expand the curriculum.

### Networking journey sequence check — 4 December 2026

Reviewed the Network Engineer and Network+ routes against the guided Network Builder course, networking lesson, focused networking labs and the concept map. The guided course already teaches a deliberate progression from a two-PC switched LAN, through IP configuration, switch MAC learning and ARP, to subnet separation, a router/default gateway, routed traffic, DHCP and VLAN separation. Its step checks verify that each individual action changes the simulated network as expected; the course can be completed from an empty canvas and its progress is what advances the Network Engineer route.

The Network Engineer route then reuses the builder as its foundation and deepens the individual skills with cable construction, binary/hex, topologies, subnetting, DHCP/DNS diagnosis, request tracing, TCP/ports, OSI, Wi-Fi, VLAN/inter-VLAN, IPv6, zero trust and operational troubleshooting. The final activity is an integrated change-failure diagnosis. The Network+ route remains exam-objective focused and does not add the full guided builder course as a separate requirement.

No extra networking labs were needed in this pass. Added a route-order regression test to protect the builder-first sequence, the progression from addressing into DHCP/DNS and request tracing, the later operational troubleshooting and the unique final diagnostic. Browser verification of the Network Engineer route and Network Builder workspace is included in this tranche's checks.

### Cross-path consistency check — 4 December 2026

Checked all non-exam career and optional scenario routes for repeated activities and reviewed the authored prerequisite relationships against route order. The route scan found no remaining duplicate activity in the career/scenario paths after the IT Support correction. The concept-map prerequisite test also continues to report zero unmet `requires` relationships across the 17 paths. Added a regression test so a repeated stop in a non-exam route is caught automatically. This checks route consistency, not the completeness of every topic or a learner's mastery.

A further coverage check against the endpoint-troubleshooting concept found that three existing support exercises were discoverable from the computer-hardware concept but absent from the IT Support career route. Integrated `kit-the-office` and `mobile-faults` after the computer hardware/boot exercises and before networking, then added `printer-faults` after the Windows shell/service work and before permissions and account security. This gives the route realistic office-equipment, mobile-device and printer-ticket practice without creating new labs. Regression assertions protect the order.

Final verification for the Windows, networking and cross-path tranche (4 December 2026): Node suite 692/692; Python suite 104/104; offline build passed (33 lessons, 4 missions, 149 labs, 17 paths). Browser smoke passed for IT Support, SOC, Network Engineer, Windows, Network Builder and the three newly integrated IT Support labs across dark/light and desktop/phone (32 route/theme/viewport combinations). Career-path coherence check passed for all 17 paths at 1280 px and 390 px with zero findings. Targeted box and SVG checks across 10 key routes at 390 px and 1280 px returned zero findings. The concept-panel browser check passed on 24 lesson/lab pages. `git diff --check` passed. The browser harness reported that axe-core was unavailable, so this tranche does not claim an automated WCAG axe scan. All changes remain local and uncommitted; no deployment was performed.

### Interaction sweep — 4 December 2026

Added an `ONLY=route,route` filter to the optional browser interaction checker so a focused set of routes can be exercised without running the full 15-minute catalogue sweep. Ran it against 19 key routes (all career/tool paths relevant to this tranche, selected missions, Agency, Learn/Practise and the three newly integrated IT Support labs), at 1280 px dark and 390 px light. The runner pressed 301 visible buttons and reported zero page errors, console errors, failed local requests or sideways scrolling. Four question-heavy support/network labs reached the configured 20-button cap; the report marks them as capped, so this is a broad interaction sample, not an exhaustive press of every control on those four pages.
