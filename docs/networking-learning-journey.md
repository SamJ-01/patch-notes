# Networking learning journey blueprint

**Date:** 1 December 2026
**Status:** Blueprint implemented as the first guided career pathway; practical teaching gaps remain
**Audience:** Beginner learner, with a route that can later support Network+ depth

## The experience we are designing

The learner should feel they are discovering how a network works by building one. Each new technology appears because the network has reached a point where the learner needs it.

The primary experience is a continuous story, not a list of topics and not a concept graph. The concept relationship model may support prerequisites and links behind the scenes, but it must not become the learner's main navigation.

**Core rhythm:** Learn it → see it → build it → break it → fix it → discover what comes next.

A lab is not an unrelated exercise after a lesson. It is the practical continuation of the explanation. It should teach the learner what they are doing, ask them to make meaningful decisions, show the result, and explain mistakes. It should not reduce to following a recipe.

## Design rules

1. Start with a situation or question, not a glossary definition.
2. Introduce only the terminology needed to understand the current problem.
3. Show the network changing as the learner adds devices and services.
4. Let learners perform the action themselves where possible: connect, configure, inspect, test and troubleshoot.
5. Explain why each device or configuration is needed before asking the learner to use it.
6. Revisit earlier knowledge in later chapters. A switch should not disappear from the story when a router is introduced.
7. Every practical task should explain success, failure and the evidence behind the result.
8. Be explicit about simulator boundaries. If behaviour is simplified, say exactly what is and is not modelled.
9. End each chapter with a question that naturally creates the need for the next one.
10. Avoid creating dozens of new lessons. Reorder, connect and improve existing assets first.

## The evolving network

Use one fictional small organisation that starts with two computers and grows into a multi-department network with shared services, wireless users and internet access. Keep device names, addresses, topology and the organisation consistent between chapters.

The learner should recognise the same PCs, switch, router and server as the network grows. The topology is part of the story, not disposable artwork.

## Journey map

| Stage | Learner's question and story beat | Concepts introduced when needed | Existing PATCH//NOTES assets to reuse | Practical lab experience and likely gap |
|---|---|---|---|---|
| 0. The problem | "What does it actually mean for two computers to be connected?" Start with two people who need to share a file or message. | Network, endpoint, NIC, link, wired connection; client and peer language introduced lightly. | `networking` lesson (rework its opening); `computer-anatomy` lesson for NIC context; `network-builder` starter scenario. | Begin with an empty/simple canvas. Learner places two PCs and connects their NICs. Show link state and explain what a NIC does. If direct PC-to-PC cabling is abstracted, state that the simulator models connectivity rather than cable auto-MDI-X details. Gap: a clear beginner explanation and guided physical connection task. |
| 1. A local conversation | "The cable is connected. How does one computer know which one should receive the data?" | Ethernet, frame, source/destination MAC, broadcast, local network; distinguish MAC from IP without teaching all of IP yet. | `bits-on-the-wire`; `network-builder`; glossary entries. | Learner sends a message and inspects the frame. Reveal the NIC's MAC address and destination. Show a local delivery. Add a short activity to identify source and destination MACs. Gap: a guided first frame journey tied to the two-PC build. |
| 2. More than two computers | "What if the office has six computers? Do we connect every PC to every other PC?" | Switch, switch ports, MAC address table, learning, forwarding, unknown unicast flooding; hub versus switch only when useful. | `network-builder` starter; `topologies`; networking lesson diagram. | Learner adds a switch, connects PCs to specific ports, sends traffic and watches the switch learn source MACs. Let them inspect the MAC table, send to a known and unknown destination, disconnect a device and observe stale learning/aging in a clearly labelled simplified model. Gap: a focused switch-learning activity if the current builder only shows reachability and not the learning process. |
| 3. The network grows | "The office now has another room or building. Why can't the switch just deliver everything everywhere?" | Separate IP networks, IPv4 address, subnet mask, network/host portions, default gateway, router, routing decision. | `subnetting`; `network-builder`; `networking` lesson; `finding-the-server` later in the journey. | Add a second LAN and router. First configure an incorrect/missing gateway and test; then configure addresses and gateway and observe communication across networks. Show that a switch forwards within a LAN while a router connects IP networks. Gap: a carefully scaffolded 'first routed packet' task. |
| 4. How does the PC get its settings? | "We have 30 computers. Are we going to configure every IP address by hand?" | DHCP purpose, scope/pool, lease, exclusions, options (mask, gateway, DNS), DORA sequence; APIPA as a clue when no DHCP response arrives. | DHCP mission; `network-builder` DHCP scenario; `win-ip` and `win-ps-network` for Windows inspection. | Learner connects a new PC, sees it has no usable lease/APIPA, configures a DHCP pool on the router, then renews the lease. Make Discover, Offer, Request and Acknowledge visible as a sequence. Let them exhaust a small pool or configure the wrong gateway and diagnose the result. Existing builder already has a DHCP scenario; enrich its teaching and feedback rather than duplicate it. |
| 5. The hidden local lookup | "The PC knows the gateway's IP address. But Ethernet needs a destination MAC address. How does it find it?" | ARP request/reply, broadcast, ARP cache, IP-to-MAC resolution, next hop. Explain same-subnet destination versus remote destination: for a remote IP, resolve the gateway's MAC, not the remote server's MAC. | `man-in-the-middle` (later security reuse); `finding-the-server`; `one-request`; glossary. | Pause a packet before it leaves the PC. Let learner inspect the routing decision, then trigger ARP for the next-hop MAC. Show the broadcast request, unicast reply and cache entry. Repeat with a remote destination to prove the PC resolves the router's MAC. Existing experience: `finding-the-server` part 1 now contains a dedicated ARP stop with local versus remote destination selection, next-hop resolution, broadcast/reply animation and an `ip neigh` cache. The optional Attack & Defence path places it immediately before `man-in-the-middle`, after the learner has seen ordinary networking. The Network Builder itself still does not model ARP. Do not start with ARP spoofing; first establish normal ARP. |
| 6. Find the service | "The network can reach another network. How does a user reach a server by name, and how does the right application receive the data?" | Client/server, server as a computer offering a service, DNS lookup, TCP/UDP, ports, TCP handshake, HTTP request/response, TLS at a high level. | `finding-the-server`; `one-request`; `ports-protocols`; `tcp-handshake`; DNS mission; `port-corridor`; `firewall-packet`. | Learner enters a website name and steps through DNS, routing to the server, transport connection and application request/response. Let them inspect changing headers and ports. Break DNS, block a port, stop the service or use the wrong protocol and ask them to identify the evidence. Existing packet-journey labs are central assets and should be placed in the pathway in a sequence that keeps normal DNS/ARP/TCP behaviour ahead of the attacks that depend on it. |
| 7. Put the journey together | "We've used all these pieces. Where does each part fit, and how would we find a fault?" | Encapsulation/decapsulation; OSI and TCP/IP models as ways to organise what the learner has already seen. Physical, Data Link, Network, Transport and Application first; Session and Presentation in natural examples. | `osi-model`; `bits-on-the-wire`; `one-request`; `net-detective`; `slow-network`. | Replay one complete request and reveal the layers/headers gradually. Give faults such as unplugged cable, wrong VLAN, duplicate IP, missing route, blocked port, DNS failure and certificate problem. Ask what evidence to gather, not just which OSI number to memorise. Gap: make the existing OSI lab a consolidation and troubleshooting activity rather than an early prerequisite. |
| 8. Wireless joins the same network | "What changes when the laptop connects without a cable?" | Access point, wireless client, SSID/BSSID, radio bands, channels, authentication/encryption, roaming and interference. Connect wireless back to the same switching, addressing and routing concepts. | `wireless` lesson; `wifi-survey`; `rogue-or-misconfig`; `slow-network`. | Add a wireless client to the existing network. Associate to an AP, obtain DHCP settings and reach the same server. Then investigate a weak signal, channel congestion or rogue AP. Gap: explicitly show that Wi-Fi changes the access medium, not the whole network journey. |
| 9. Separate departments | "The organisation has staff, guests and servers. Why should every device share the same local network?" | VLAN purpose, access ports, broadcast domains, 802.1Q trunk, inter-VLAN routing, ACL/firewall policy. | `vlans`; `intervlan`; `network-builder` college/router scenarios. | Build staff and guest VLANs using existing devices. Connect switch-to-switch links and configure trunks. Observe why same-VLAN traffic works and why inter-VLAN traffic needs routing and policy. Break the trunk, access VLAN or gateway and troubleshoot. Existing labs are strong; improve the bridge from switch learning and broadcast domains into VLANs. |
| 10. Keep the network stable and safe | "What happens if someone creates a loop, plugs in a rogue DHCP server or spoofs an address?" | Redundant links and Layer 2 loops, STP/BPDUs/root bridge, BPDU Guard; rogue DHCP and DHCP Snooping; ARP spoofing and DAI; port security. Teach each protection only after the normal behaviour it protects is understood. | `vlans`; `man-in-the-middle`; `change-broke-it`; network operations lesson. | Use short, separate experiments: observe a loop risk and STP blocking; protect an edge port; introduce a rogue DHCP offer; compare normal ARP with spoofed ARP and DAI. The Network Builder now has a bounded per-VLAN STP calculation for simple switch topologies (root election, root/designated/alternate roles, loop avoidance and recalculation after a link shutdown). The network diagram marks alternate links, a contextual status panel identifies the root and blocked port, and the switch CLI supports show spanning-tree. A prebuilt Redundant switches (STP loop protection) scenario lets learners inspect S3, shut S1 Gi0/2 and watch S3 Gi0/2 become the root port. A separate BPDU Guard exercise introduces PortFast/edge-port configuration, BPDU Guard, err-disabled status and show interfaces status. It demonstrates that a switch connected to a guarded edge port is excluded while the normal uplink keeps traffic flowing. These are bounded teaching models: STP uses equal link costs and deterministic tie-breaks, without BPDU exchange, timers, port-state transitions or path-cost configuration; BPDU Guard infers a BPDU from a switch-to-switch connection and does not latch err-disable after removal. Do not present either as a full IEEE STP/RSTP or Cisco switch implementation. Normal ARP must precede the spoofing lab. Verify vendor-specific control names before inclusion. |
| 11. Operate and troubleshoot | "The network is live. How do we know it is healthy, and how do we find the cause when users report a problem?" | Baselines, latency, jitter, packet loss, interface errors, monitoring, change control, resilience, RTO/RPO and recovery sites. | `network-ops`; `slow-network`; `change-broke-it`; `net-detective`; `wifi-survey`. | Run an incident with symptoms, topology, command output and monitoring evidence. Learner follows observe → locate → gather evidence → form theory → test → resolve → verify. Include a change record and a before/after baseline. Add only the missing measurement or evidence interactions that are needed. |
| 12. The whole network incident | "The office has lost access to a critical service. What do you check first?" | Interleaved use of all previous concepts; no new topic labels in the task. | Reuse the network builder, request journey, DHCP/DNS, VLAN, wireless and troubleshooting assets. | A cumulative scenario with multiple symptoms and one or more root causes. Learner must identify scope, collect evidence, choose tests, make a justified change and verify recovery. Include plausible distractor symptoms. Do not reveal the intended technology in the title or first prompt. |

## How the lab should complement each chapter

Use the same learning contract for each substantial build/experiment:

1. **Set the scene:** state the user need or problem in plain English.
2. **Show the starting point:** give the learner a visual topology or a small piece of evidence.
3. **Explain the equipment:** identify the device/port/setting they are about to use and why it exists.
4. **Ask for an action:** connect, select, configure, inspect, send, test or compare.
5. **Show a meaningful result:** animate or reveal link state, frame, table entry, address lease, route, DNS response or application response.
6. **Explain the result:** say what happened and why, including the relevant technical term.
7. **Allow a mistake:** make common misconfigurations produce understandable consequences.
8. **Help without taking over:** progressive hint, optional show-me, then explanation of the correct reasoning.
9. **Verify:** ask the learner to prove the service works using an observable test.
10. **Bridge forward:** finish with the next question that the current network cannot yet answer.

### Example: the first switch lab

**Opening:** "Two computers can communicate. Now the office has six. Connecting every computer directly to every other computer would be awkward. What piece of equipment makes this practical?"

**Build:**
- Show PC1, PC2, PC3 and a switch.
- Ask the learner to connect PC1's NIC to switch port Fa0/1.
- Explain that a port is the physical connection point and the NIC is the computer's network interface.
- Have the learner connect the other PCs.
- Let them send a message from PC1 to PC3.

**Reveal:**
- Show the Ethernet frame with source and destination MAC addresses.
- Show the switch learning PC1's source MAC on Fa0/1.
- Show the switch learning PC3's source MAC when PC3 transmits.
- Show how the switch forwards a known destination out of the correct port.
- Show what happens when the destination is not yet in the table (flooding within the relevant VLAN, excluding the incoming port).

**Experiment:**
- Ask the learner to predict which port receives the next frame.
- Add a new PC and send traffic before its MAC is known.
- Disconnect/reconnect a device and explain table ageing at an appropriate level.
- Misconfigure a port or disconnect a cable and ask the learner to use link state and evidence to diagnose it.

**Finish:** "All six computers can now communicate on their local network. But what if the accounts server is in another building, on a different network? A switch alone cannot make that decision. What can?"

This is the quality bar for the journey: the learner should want the next chapter.

## OSI: teach through experience, consolidate afterwards

Do not make the seven layers a memory test at the beginning. The learner should encounter the responsibilities in context:

- **Physical:** connecting the NIC and cable; link and signal.
- **Data Link:** Ethernet, MAC addresses, frames, switching and VLANs.
- **Network:** IP addresses, subnetting, gateways and routing.
- **Transport:** TCP/UDP, ports and connection behaviour.
- **Application:** DNS, HTTP and the service the user is trying to reach.
- **Session and Presentation:** introduce through real examples such as session continuity, data formats, encoding and TLS/encryption where appropriate. Do not invent a rigid one-protocol-per-layer mapping.

After the first end-to-end request, revisit the OSI model and show where the responsibilities fit. Explain that OSI is a useful conceptual model; real protocols and faults do not always fit into one neat layer. TCP/IP grouping should be compared only once the learner has a reason to see the difference.

## Existing assets: proposed placement

| Existing ID | Proposed role in the journey | Action |
|---|---|---|
| `networking` | Orientation and later reference | Rewrite opening to start with two devices; move dense IP/ports/DNS/TCP facts into the chapters where they become relevant. |
| `network-builder` | Persistent build environment across the journey | Reuse and extend; avoid treating its scenarios as unrelated one-off demos. |
| `topologies` | Explain why different physical/logical arrangements exist | Place after learners have experienced a simple switched LAN. |
| `bits-on-the-wire` | Explain how data is represented and transmitted | Use as a short supporting experiment after the first frame is visible. |
| `cable-wiring` | Physical medium and pinout practice | Use as an optional deeper physical-layer activity, not a barrier to the first network. |
| DHCP mission and builder DHCP scenario | Automatic configuration | Bring into the main journey after manual addressing has demonstrated the scaling problem. |
| `subnetting` | Understand network boundaries and address planning | Split/sequence its teaching so the first gateway decision comes before complex subnet calculations. |
| `finding-the-server` | Name-to-service and routing journey | Promote into the main path. |
| `one-request` | End-to-end request and encapsulation | Promote into the main path and use for OSI consolidation. |
| DNS mission and `net-detective` | Name resolution and evidence | Put after the learner understands IP reachability; use `net-detective` as a diagnosis, not first exposure. |
| `tcp-handshake` and `ports-protocols` | Transport and application service | Introduce after DNS and basic client/server need. |
| `osi-model` | Consolidation and troubleshooting lens | Move later; avoid making seven-layer recall a prerequisite for networking basics. |
| `vlans`, `intervlan` | Network segmentation and routing | Keep as the advanced build chapters, with explicit prerequisites and bridges. |
| `man-in-the-middle` | Security consequence of ARP behaviour | Keep after normal ARP has been taught. |
| `wireless`, `wifi-survey`, `rogue-or-misconfig` | Wireless access and investigation | Show wireless joining the existing LAN before wireless security and survey diagnosis. |
| `network-ops`, `slow-network`, `change-broke-it` | Operational practice and cumulative troubleshooting | Use later, with prior concepts intentionally revisited. |

## Genuine gaps versus sequencing problems

### Mostly sequencing/connection work
- Existing packet-journey labs are not currently in the Network+ pathway.
- The existing OSI experience is introduced before enough of the network journey has been experienced.
- DHCP, DNS, subnetting, routing and request-journey resources need stronger narrative bridges.
- Wireless should be shown as another way to join the same network, not as an unrelated subject.
- VLAN and inter-VLAN labs need a clearer progression from switching and broadcast domains.

### Likely new or materially expanded practical teaching
- First-time physical connection and NIC/link explanation.
- Switch MAC learning/forwarding/flooding visualisation, if not already provided by the builder.
- A normal ARP request/reply/cache teaching experiment before ARP spoofing.
- First routed packet and next-hop MAC reasoning.
- DHCP DORA sequence with visible lease options and failure clues.
- One end-to-end client-to-server flow that links DNS, ARP, routing, TCP/UDP, ports and HTTP/TLS.
- STP/BPDU and BPDU Guard experiment.
- DHCP Snooping experiment.
- Cumulative troubleshooting scenario that combines previously learned concepts.

These are candidate gaps, not authorisation to create all-new standalone lessons. Prefer small interactive stages embedded in existing labs or the learning journey.

## Pathway and interface implications

- Keep the existing Understand → Experiment → Diagnose → Prove it pattern, but make it serve the chapter's story.
- The learner should see one next recommended step, with optional deeper exploration where appropriate.
- Keep a visible progress view of the evolving network so the learner sees what they have built.
- Let the learner return to previous stages and see how the concept is reused.
- The concept graph remains an internal relationship model and optional reference tool, not the primary learner-facing experience.
- Avoid presenting a long checklist of 12 unrelated topics. Present chapters as milestones in the life of one growing network.
- Existing Network+ exam mapping should remain available, but should not dictate the beginner teaching order.

## Delivery sequence

1. **Content mapping:** inspect each relevant lab's actual mechanics and map its current teaching/actions to the journey. Mark reuse, re-sequence, improve or gap.
2. **Pilot chapters 0–3:** build the first connected experience (two devices → switch → IP networks/router). This tests whether the story and build/experiment loop work.
3. **Pilot chapters 4–7:** add DHCP, ARP, client/server and end-to-end request; consolidate OSI afterwards.
4. **Integrate chapters 8–11:** wireless, VLANs, network protections and operations.
5. **Cumulative case:** add the final incident only when the preceding chapters are connected and stable.
6. **Learner test:** ask a beginner to complete the journey without coaching. Observe where they lose the reason for a device, confuse MAC/IP, fail to understand the gateway, or cannot explain why a service is unreachable.

## Acceptance criteria

A successful journey should enable a beginner to:
- explain what a network is and why a NIC, cable, switch and router are used;
- connect devices and predict the result of a simple communication;
- explain the difference between MAC and IP addresses in context;
- explain why a gateway is needed for another network;
- describe how DHCP supplies configuration and what DORA represents;
- explain why ARP is needed on an Ethernet LAN and why a remote destination uses the gateway's MAC;
- follow a client request to a server and back, including DNS, transport and ports;
- use OSI as a troubleshooting aid without treating it as seven isolated facts;
- build and troubleshoot VLAN, wireless and routed scenarios using earlier knowledge;
- solve an unfamiliar mixed incident by gathering evidence and testing a theory.

**The emotional acceptance test:** after completing a chapter, the learner should naturally ask the question that the next chapter answers.


## First journey pilot: local network foundations

**Implementation started:** 1 December 2026
**Scope:** The existing Network Builder's guided course, not a new standalone simulator.

The existing guided course has a useful interaction framework (step checks, three-level hints, optional "Do this step for me", saved progress). Its opening sequence now starts with the physical network before introducing IP configuration. The builder also has bounded MAC-table and ARP-cache teaching models, but these are summaries attached to successful reachability checks rather than packet-level exchanges.

The first three chapters have now been reordered and rewritten:

1. **Build your first network:** add PC1, add a switch, connect PC1, add PC2 and connect it to the same switch. Introduces the NIC, switch purpose, ports, cable/link and the local network.
2. **Give the computers addresses:** assign distinct IP addresses in the same /24, inspect PC1 with `ipconfig`, then test reachability with `ping`. The explanation explicitly says the builder models reachability, not ARP or MAC learning.
3. **What if the address changes?:** move PC2 to another /24, observe the failure, restore the address and establish the need for a router/default gateway.

The DHCP and VLAN chapters remain in place, with chapter introductions added. The course progress key was versioned so existing saved step numbers do not resume against a changed sequence; the network builder's saved topology and Free build mode remain separate.

### Depth-preservation approach

- Keep the Network Builder's existing Free build mode, IOS-style command lines, VLANs, trunks, router subinterfaces, DHCP pools, reachability checks and detailed topology model.
- Use the guided course to introduce a small number of actions at a time, with the technical explanation directly attached to each action.
- Keep advanced controls available in Free build and later chapters rather than deleting them to simplify the first experience.
- Describe the current models precisely: simplified MAC learning and forwarding traces, ARP next-hop cache entries, and calculated STP port roles exist. They are not full packet-level Ethernet/ARP exchanges or complete IEEE STP/RSTP implementations.
- Continue to reuse specialist labs (bits, cabling, subnetting, packet journey, OSI, VLANs and troubleshooting) at the point in the journey where their detail becomes useful.

### Validation

- `git diff --check`: passed.
- `python3 build.py --offline`: passed; built 33 lessons, 4 missions, 149 labs and 14 paths.
- `python3 -m unittest discover -s tests -q`: 100 passed.
- `node --test tests/*.test.mjs`: 647 passed.
- `node tests/smoke.mjs`: not run successfully; the local Mac environment does not have the Playwright package at the path expected by the smoke script. Browser checks at 390px and 1280px remain outstanding.
- No production files, deployment configuration, DNS or Cloudflare were changed.


## Integration into the Network Engineer career pathway

**Implemented:** 1 December 2026 on `audit/module-1-computer-anatomy`.

The journey now has a learner-facing home: `Path to Network Engineer` in `content/paths.json`. It is a guided 21-stop route and reuses the existing networking lesson, the Network Builder guided course, cable and bits labs, subnetting, DHCP/DNS missions, packet journey, TCP/ports/OSI activities, wireless, VLANs, IPv6 and network operations/troubleshooting. The Network Builder course is a distinct pathway stop: completing its guided chapters unlocks the next stage; optional Free build goals do not block progression. The builder returns the learner to the career path. It leads to the existing Network+ exam preparation route.

This is an initial curriculum integration, not a claim that every stage is fully taught in depth. In particular, the Network Builder currently models topology, IP reachability, VLANs, trunks, router subinterfaces and DHCP, but does not model switch MAC learning or ARP caches. Those remain genuine practical gaps for later stages of the work. The path currently ends with the existing `change-broke-it` Diagnose lab.

The four networking lessons (`networking`, `wireless`, `network-modern`, `network-ops`) are now associated with the Network Engineer role in their on-the-job panels. The Learn catalogue has been regrouped into eight subject areas and uses an explicit lesson order within each category. The complete 33-lesson placement is recorded in [the curriculum map](curriculum-map.md).

Next work is deliberately incremental: audit every lab's category, prerequisites and position; review each lesson's actual content and assumptions; then add the missing practical bridges (switch MAC learning, normal ARP and first routed packet) before expanding the later network engineering stages.


## Optional Attack & Defence learning route — 1 December 2026

A separate optional route now reuses existing lessons and labs to connect normal behaviour, simulated attacks and defensive investigation. It is surfaced in Practise beside the Network Engineer and SOC journeys, but it does not gate either career route.

The current sequence establishes ordinary networking and a normal request (including DNS, ports, routing and ARP) before the ARP-spoofing/MITM simulation, then teaches the TCP handshake and full HTTP/TLS request journey before introducing the SYN flood. It then asks learners to distinguish an attack from legitimate demand, understand mitigation responsibilities, inspect ports and firewall decisions, and investigate a rogue access point only after the wireless lesson. SQL injection and XSS each follow their explanatory lesson. The later steps connect incident response, malware evidence, payload decoding and safe automation, and finish with the cumulative `attack-path` diagnostic case.

The normal ARP exchange, cache and next-hop resolution are already simulated in part 1 of `finding-the-server`; the optional route places the MITM lab after that step. The request-journey lab animates a simplified ARP request/reply, while Network Builder records a bounded next-hop cache entry after a successful ping. These are different teaching models and neither is a full packet-level ARP implementation.


## Switch MAC-learning pilot — 1 December 2026

The Network Builder now has a first, deliberately bounded MAC-learning model connected to its command-line experience. Windows `ipconfig /all` displays a stable fictional locally administered MAC address for each PC. After a successful same-broadcast-domain PC-to-PC ping, the simulator records each PC's source MAC on the switch port(s) that the simulated exchange traverses. On the switch, `show mac-address-table` displays those dynamic entries by VLAN, MAC address, type and port. The guided course now asks the learner to inspect this table immediately after the first successful local ping.

**Important fidelity boundary:** this is a learning-table approximation attached to a successful local ping, not a packet-level Ethernet simulator. It does not yet animate ARP frames, unknown-unicast flooding, broadcast propagation, frame-by-frame forwarding, MAC ageing, STP port states or topology reconvergence. The learner-facing explanation says so explicitly. Failed or cross-VLAN pings do not create entries. A two-switch path test verifies that both switches learn the source MACs on the correct ingress ports.

The next increment should be a visible frame trace for unknown destination flooding and known-unicast forwarding, then ARP resolution and gateway next-hop behaviour. Do not describe the current feature as a full switching data-plane simulation.


## Unknown-destination flooding and known-unicast trace — 1 December 2026

The PC ping console now appends a simplified Ethernet forwarding trace for successful same-broadcast-domain PC-to-PC exchanges. Before the first exchange has populated the destination entry, each switch on the path reports that the destination MAC is unknown and lists the active ports in that VLAN it floods out, excluding the ingress port. After the exchange has taught the source MACs in both directions, a repeat ping reports a known destination and the single learned egress port. The trace works across a tested two-switch path.

The output labels itself as a simplified teaching trace. It summarises the request direction and notes that the reply teaches the reverse source MACs; it does not time or animate individual frames, simulate collisions or loss, model ageing, or handle STP topology changes. This is still an explanatory model layered over the reachability simulator, not a complete Ethernet switch implementation.


## ARP cache and next-hop resolution pilot — 1 December 2026

The Network Builder's PC console now supports the Windows-style arp -a view and arp -d * cache clearing. A successful same-subnet ping records the destination host's IP-to-MAC mapping in that PC's ARP cache. For a successful ping to a different subnet, the PC resolves and caches the default gateway's IP-to-MAC mapping instead; it does not cache the remote PC's MAC address. The ping output labels whether it resolved a local destination or the gateway and whether the entry was already cached. The guided course asks learners to inspect PC1's ARP cache after the local ping and switch MAC-table inspection.

This is still a bounded teaching model: the cache is populated after a successful ping, not by a simulated ARP request/reply packet exchange. It has no timers or automatic ageing; arp -d * clears it manually. The guided course now builds a two-subnet, two-switch, one-router topology and asks the learner to inspect PC1’s ARP cache after reaching PC4 remotely. Do not imply that router-side ARP tables or ARP packet-level behaviour are modelled.


## First routed network in the guided course — 1 December 2026

The Network Builder journey now builds the second room rather than merely describing the need for a router. It keeps PC3 on the original LAN for the later DHCP/VLAN exercises, adds PC4 to a second switch, and connects the two switches through R1. R1 receives 192.168.1.1/24 on G0/0 and 192.168.2.1/24 on G0/1. PC1 uses 192.168.1.1 as its gateway; PC4 uses 192.168.2.1. A ping from PC1 to PC4 then demonstrates routed reachability. The final step inspects PC1's ARP cache and confirms it contains the gateway 192.168.1.1, not remote PC4 at 192.168.2.20.

The DHCP chapter now reuses R1 and its existing first-network interface instead of asking the learner to add a duplicate router. PC3 remains on S1 so the subsequent DHCP and VLAN stages retain their intended topology. This is still a connected-network reachability model, not a packet-level router implementation; route traces and the ARP cache are teaching summaries with their own explicit fidelity notes.


## DHCP Snooping — trusted server-facing ports

The Network Builder includes a bounded DHCP Snooping teaching model. Enable snooping globally on a switch and for a VLAN, then mark the router/server-facing ingress port as trusted. DHCP leases fail when the server reply would enter an enabled switch through an untrusted port; trusting the legitimate uplink allows the lease. Client-facing ports remain untrusted.

CLI examples: `ip dhcp snooping`, `ip dhcp snooping vlan 1`, `interface gi0/1`, `ip dhcp snooping trust`, and `show ip dhcp snooping`.

**Fidelity boundary:** this is a path-and-port teaching rule, not a packet-level DHCP implementation. It does not model DHCP message types, transaction IDs, rate limits, Option 82, binding-table persistence, or rogue-server packet injection. The simplified model checks the server-side ingress port on each snooping-enabled switch along the client-to-server path.

## DHCP Snooping — trust the server-facing port

The Network Builder's DHCP Snooping scenario starts with a router providing DHCP to two PCs through S1. Snooping is enabled for VLAN 1, but the router-facing switch port is untrusted, so the simulated DHCP offer is blocked and clients fall back to link-local addresses. The learner inspects `show ip dhcp snooping`, trusts the router-facing interface with `ip dhcp snooping trust`, and renews a PC's lease. Client-facing ports remain untrusted.

**Fidelity boundary:** the model checks the server-side ingress port on each snooping-enabled switch along the client-to-server path. It does not exchange DHCP packets or implement message types, transaction IDs, rate limits, Option 82, persistent binding tables, or rogue-server packet injection. This is a teaching abstraction, not a complete Cisco DHCP Snooping implementation.


## First-run pathway review and Hopper bridge — 3 December 2026

The first-run route was reviewed from the actual Network Engineer pathway and its linked source, rather than treating the Networking lesson as a complete prerequisite.

### What the review found

- The `networking` lesson is intentionally an orientation: it introduces a network, NIC, link, switch and router, and explicitly says addressing, DHCP, ARP and services will come later. It is not sufficient on its own to prepare a beginner for the Hopper request journey.
- The Network Engineer path supplies the missing progression: Networking basics → guided Network Builder course → cable and bits practice → topologies and subnetting → DHCP and DNS practice → Hopper part 1 → Hopper part 2. The path gates each stop in order.
- The guided Network Builder course starts with two PCs and a switch, then addresses, a failed cross-subnet test, a router/gateway, DHCP and VLAN separation. It now returns learners explicitly to the path on completion. The VLAN finish explains that separate VLANs need a Layer 3 gateway to communicate; the dedicated VLAN labs return to that later.
- Hopper changes setting from the small office to a phone on a home network reaching a fictional ride-booking service. That is a useful transfer example, but the transition was previously implicit. The first journey now states that it is the same networking principles in a different setting, and explains that the Networking lesson alone is not the full prerequisite.
- The first request journey now follows DNS → ARP → routing → NAT → server ports → network tiers. Part 2 explains that it builds on the path through the network and returns learners to part 1 when needed.
- The Network Builder's old simplification note incorrectly claimed that STP, MAC tables and ARP caches were not modelled. It now describes the implemented bounded models and their limits, including DHCP Snooping and BPDU Guard.

### Remaining teaching boundary

The Network Engineer route is the recommended beginner route into Hopper. Other paths can still link directly to the journey, so the primer now points learners to the full route instead of assuming that a six-minute overview lesson is enough. The builder still does not animate individual Ethernet frames or ARP request/reply frames, and its routing/STP/security models remain bounded teaching abstractions.

### Validation

Record the final build, Python, Node and browser smoke results in the current engineering handover after they complete. Do not claim browser validation until the full smoke run exits successfully.
