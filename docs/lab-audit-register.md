# Lab audit and disposition register

**Scope:** all 149 records in `content/labs.json`, checked against the 17 paths in `content/paths.json` and the current lab catalogue implementation.

**Status key**
- **Pathway core:** already referenced by at least one career or exam path as a lab. Keep, but review sequencing and teaching quality.
- **Course stop:** referenced as a dedicated course step (currently Network Builder). Keep as a course milestone, not a standalone catalogue item.
- **Integrate:** not currently in a path; retain and add to the named learning sequence or case.
- **Optional pathway:** placed only in optional routes such as Attack & Defence or Industrial & OT Security; this is not a core career or exam prerequisite.
- **Course exercise:** a small command/programming task; group inside its tool course rather than promoting as a standalone lab.
- **Optional reinforcement:** retain as optional practice within an existing course.

**Important:** this is a disposition and placement audit, not a claim that every activity has passed a full interaction, technical accuracy, accessibility or learner test. “Keep” does not mean “fully validated”.

## Summary

| Disposition | Count |
|---|---:|
| Course exercise | 1 |
| Course stop | 1 |
| Optional pathway | 10 |
| Optional reinforcement | 3 |
| Pathway core | 134 |

## Complete register

| ID | Activity | Type | Current category | Current path references | Proposed destination | Disposition |
|---|---|---|---|---|---|---|
| osi-model | The OSI model, layer by layer | osi | Networking | network-engineer, network-plus, it-support | Network Engineer · mapped core curriculum | Pathway core |
| topologies | Network topologies: break them | topology | Networking | network-engineer | Network Engineer · after the first switched LAN | Pathway core |
| ports-protocols | Ports and protocols | ports | Networking | network-engineer, a-plus-core-1, network-plus, it-support | Network Engineer · mapped core curriculum | Pathway core |
| bits-on-the-wire | Bits on the wire: binary, hex and text | bits | Networking | network-engineer, network-plus | Network Engineer · mapped core curriculum | Pathway core |
| subnetting | Subnetting trainer | subnet | Networking | network-engineer, a-plus-core-1, network-plus | Network Engineer · mapped core curriculum | Pathway core |
| net-detective | Network detective: name resolution | nettools | Networking | a-plus-core-1, network-plus | Network Engineer · mapped core curriculum | Pathway core |
| slow-network | Why is the network slow? | Generic evidence | Networking | network-engineer, a-plus-core-1, network-plus, it-support | Network Engineer · mapped core curriculum | Pathway core |
| ipv6-read | IPv6: read a PC's addresses | Generic evidence | Networking | network-engineer, network-plus | Network Engineer · mapped core curriculum | Pathway core |
| tcp-handshake | TCP handshake & SYN flood | handshake | Networking | network-engineer, attack-defence | Network Engineer · mapped core curriculum | Pathway core |
| finding-the-server | How a request finds its server | journey | Networking | soc, network-engineer, pentest, attack-defence | Security foundations / GRC · supporting practice | Pathway core |
| one-request | One request, start to finish | journey | Networking | network-engineer, attack-defence | Security foundations / GRC · supporting practice | Pathway core |
| telnet-ssh | Telnet vs SSH: what a sniffer sees | wiretap | Network security | a-plus-core-2, pentest-plus | Network Engineer · mapped core curriculum | Pathway core |
| man-in-the-middle | Man in the middle: ARP spoofing, watched | mitm | Network security | pentest-plus, attack-defence | Network Engineer · mapped core curriculum | Pathway core |
| cable-wiring | Build an Ethernet cable | wiring | Networking | network-engineer, a-plus-core-1, network-plus | Network Engineer · mapped core curriculum | Pathway core |
| wifi-survey | Wi-Fi survey: what's in the air? | Generic evidence | Network security | network-engineer, a-plus-core-1, network-plus, it-support | Network Engineer · mapped core curriculum | Pathway core |
| vlans | VLANs: one network, kept apart | vlan | Network security | network-engineer, network-plus | Network Engineer · mapped core curriculum | Pathway core |
| intervlan | Inter-VLAN routing: letting VLANs talk | vlan | Network security | network-engineer, network-plus | Network Engineer · mapped core curriculum | Pathway core |
| network-builder | Network builder: see who can talk to whom | netbuilder | Networking | network-engineer | Network Engineer · mapped core curriculum | Course stop |
| linux-terminal | Linux terminal basics | terminal | Linux | linux | Linux course · opening orientation | Pathway core |
| permissions | Who can read this file? Linux permissions | perms | Linux | a-plus-core-2, pentest-plus, it-support | Linux course · command practice | Pathway core |
| three-ways-to-root | Three ways to root: a privilege escalation audit | privesc | Linux | pentest-plus | Linux course · command practice | Pathway core |
| hashing | Hashing: fingerprints, MD5, SHA-1 and passwords | hashing | Cryptography | security-plus | Security foundations / GRC · supporting practice | Pathway core |
| log-detective | Log detective | Generic evidence | SOC & incident response | soc, security-plus | SOC · mapped core curriculum | Pathway core |
| header-inspector | Header inspector | Generic evidence | Identity & email | soc, security-plus | Phishing · supporting practice | Pathway core |
| cvss-builder | Score it: CVSS builder | cvss | Vulnerabilities | pentest, cloud, pentest-plus | Vulnerability management · mapped core curriculum | Pathway core |
| recon-basics | Authorised recon: staying in scope | nettools | Ethical hacking | pentest, pentest-plus | Penetration testing · mapped core curriculum | Pathway core |
| scope-roe | Scope it: the rules of engagement | doc | Ethical hacking | pentest-plus | Penetration testing · mapped core curriculum | Pathway core |
| nmap-read | Read the scan: nmap results | log | Ethical hacking | pentest, pentest-plus | Penetration testing · mapped core curriculum | Pathway core |
| validate-findings | Is it real? Validating scanner findings | log | Ethical hacking | pentest-plus | Penetration testing · mapped core curriculum | Pathway core |
| recon-script | Fix the recon script | doc | Ethical hacking | pentest-plus | Penetration testing · mapped core curriculum | Pathway core |
| automation-script | Read the automation script | doc | Ethical hacking | pentest-plus | Penetration testing · scripting and automation | Pathway core |
| physical-test | Walk-in: a physical test's notes | doc | Ethical hacking | pentest-plus | Penetration testing · physical security | Pathway core |
| write-the-finding | Write the finding: from evidence to a report and debrief | finding | Ethical hacking | pentest-plus | Penetration testing · mapped core curriculum | Pathway core |
| cleanup-log | Leave it as you found it: clean-up | doc | Ethical hacking | pentest-plus | Penetration testing · mapped core curriculum | Pathway core |
| sqli-log | Read the log: SQL injection | log | Web & cloud | pentest | Penetration testing · web application security | Pathway core |
| sqli-shop | Break into the shop: SQL injection | sqli | Web & cloud | pentest, attack-defence | Penetration testing · web application security | Pathway core |
| xss-review | The review that ran a script | log | Web & cloud | pentest, attack-defence | Penetration testing · web application security | Pathway core |
| talk-to-the-api | Talk to the API: JSON and two classic flaws | api | Web & cloud | pentest-plus | Penetration testing · web application security | Pathway core |
| idor-log | One number at a time: an IDOR | log | Web & cloud | pentest | Penetration testing · web application security | Pathway core |
| ransomware-timeline | Before the ransom note | log | SOC & incident response | a-plus-core-2 | SOC · mapped core curriculum | Pathway core |
| peel-the-payload | Peel the payload: decode an obfuscated command | peel | SOC & incident response | attack-defence | Optional Attack & Defence route · peel-the-payload progression | Optional pathway |
| malware-tree | What ran on the laptop? | log | SOC & incident response | soc, a-plus-core-2, attack-defence | SOC · mapped core curriculum | Pathway core |
| syn-flood | Hold the door: a SYN flood | synflood | Network security | attack-defence | Optional Attack & Defence route · syn-flood progression | Optional pathway |
| ddos-or-busy | Attack, or just busy? | log | SOC & incident response | attack-defence | Optional Attack & Defence route · ddos-or-busy progression | Optional pathway |
| open-bucket | The bucket left open | log | Web & cloud | cloud | Cloud · supporting practice | Pathway core |
| cert-check | Why the padlock broke | log | Cryptography | a-plus-core-2 | Security foundations / GRC · supporting practice | Pathway core |
| guard-your-account | Guard your account | account | Identity | awareness | Security foundations / GRC · supporting practice | Pathway core |
| signin-spray | One password, every account | log | Identity & email | soc, cloud, it-support | SOC · mapped core curriculum | Pathway core |
| typosquat-pr | One extra letter | log | Web & cloud | cloud | Vulnerability management · mapped core curriculum | Pathway core |
| cia-incidents | Which one was hit? | sort | Governance | grc | Security foundations · CIA triad scenario set | Pathway core |
| name-the-control | Name that control | sort | Governance | grc | Security foundations / GRC · supporting practice | Pathway core |
| map-the-attack | Map it to the frameworks | doc | Governance | grc | SOC · mapped core curriculum | Pathway core |
| zero-day-advisory | No patch yet | doc | Vulnerabilities | cloud | Vulnerability management · zero-day response case | Pathway core |
| breach-clock | The 72-hour clock | doc | Governance | awareness, grc | Security foundations / GRC · supporting practice | Pathway core |
| advisory-hunt | Hunting a quiet visitor | log | SOC & incident response | soc | SOC · threat hunting | Pathway core |
| prompt-injection | The email that gave orders | log | Web & cloud | a-plus-core-2 | Penetration testing · web application security | Pathway core |
| factory-scan | What's on the factory network? | log | Vulnerabilities | ot-security | OT security · asset discovery and exposure | Optional pathway |
| cia-which-pillar | Which pillar broke? | doc | Governance | grc | Security foundations · CIA triad scenario set | Pathway core |
| frameworks-which-fits | Which framework, which function? | sort | Governance | grc | Security foundations / GRC · supporting practice | Pathway core |
| risk-gone-wrong | Why did the register miss it? | doc | Governance | grc | GRC · risk assessment and ownership case | Pathway core |
| which-law-applies | Which rule was broken? | doc | Governance | grc | GRC · UK legal and regulatory decisions | Pathway core |
| attack-path | The attack path: where would you catch it? | attackpath | SOC & incident response | pentest-plus, attack-defence | SOC · mapped core curriculum | Pathway core |
| which-model-fits | Which model answers the question? | doc | Governance | grc | GRC · threat modelling/framework selection | Pathway core |
| controls-what-was-missing | Which control was missing? | sort | Governance | grc | GRC · control selection and assurance | Pathway core |
| zero-day-or-known | Zero-day, or just unpatched? | doc | Vulnerabilities | cloud | Vulnerability management · zero-day response case | Pathway core |
| patch-first | Which one do you patch first? | log | Vulnerabilities | cloud | Vulnerability management · mapped core curriculum | Pathway core |
| which-dependency | Which dependency betrayed the build? | log | Web & cloud | cloud | Cloud/AppSec · software supply-chain investigation | Pathway core |
| apt-or-smash-grab | Patient, or smash and grab? | doc | SOC & incident response | soc | SOC · threat actor investigation | Pathway core |
| ddos-who-stops-it | Who can actually stop this? | log | SOC & incident response | attack-defence | Optional Attack & Defence route · ddos-who-stops-it progression | Optional pathway |
| trust-the-ai-output | Can you trust what the AI said? | doc | Web & cloud | awareness | SOC · mapped core curriculum | Pathway core |
| ot-patch-window | Patch the factory now? | doc | Vulnerabilities | ot-security | OT security · safe patch decision | Optional pathway |
| rogue-or-misconfig | Rogue AP, or just a mix-up? | log | Network security | attack-defence | Optional Attack & Defence route · rogue-or-misconfig progression | Optional pathway |
| change-broke-it | The change that broke everything | doc | Network security | network-engineer, a-plus-core-2 | Network Engineer · mapped core curriculum | Pathway core |
| zero-trust-decision | Why did zero trust say no? | log | Network security | network-engineer | Network Engineer · access control and segmentation | Pathway core |
| encrypted-but-readable | 'Encrypted', but readable | log | Cryptography | cloud | Security foundations / GRC · supporting practice | Pathway core |
| why-untrusted | Why won't the browser trust it? | log | Cryptography | cloud | Cryptography · certificate troubleshooting | Pathway core |
| who-touched-the-file | Who could touch this file? | log | Linux | — | Linux/SOC · permissions and audit evidence | Course exercise |
| what-did-we-leak | What did we leak in public? | doc | Ethical hacking | pentest | Penetration testing · passive reconnaissance | Pathway core |
| port-corridor | The Port Corridor | corridor | Network security | attack-defence | Optional Attack & Defence route · port-corridor progression | Optional pathway |
| firewall-packet | You Are the Packet | firewall | Network security | attack-defence | Optional Attack & Defence route · firewall-packet progression | Optional pathway |
| vishing-call | The Call | vishing | Identity & email | awareness, a-plus-core-2 | Security · supporting practice | Pathway core |
| cyber-essentials-check | Would they pass Cyber Essentials? | doc | Governance | grc | Governance · supporting practice | Pathway core |
| risk-register | Build the risk register | doc | Governance | grc | Governance · supporting practice | Pathway core |
| allowed-or-not | Allowed or not? | doc | Governance | grc | Governance · supporting practice | Pathway core |
| threat-model | Threat model a design | doc | Governance | grc | Governance · supporting practice | Pathway core |
| asset-register | Who owns this laptop? | doc | Vulnerabilities | a-plus-core-2 | Vulnerabilities · supporting practice | Pathway core |
| soar-playbook | Automate it, safely | doc | SOC & incident response | attack-defence | Optional Attack & Defence route · soar-playbook progression | Optional pathway |
| tool-move | Where am I? | terminal | Linux | linux | Linux course · command practice | Pathway core |
| tool-make | Make a place for the notes | terminal | Linux | linux | Linux course · command practice | Pathway core |
| tool-read | Read the handover | terminal | Linux | linux | Linux course · command practice | Pathway core |
| tool-head | Read the top and bottom of a log | terminal | Linux | linux | Linux course · command practice | Pathway core |
| tool-grep | Find the failed logins | terminal | Linux | a-plus-core-2, linux | Linux course · command practice | Pathway core |
| tool-find | Find the retention rule | terminal | Linux | linux | Linux course · command practice | Pathway core |
| tool-pipe | Count the failures | terminal | Linux | linux | Linux course · command practice | Pathway core |
| tool-fix | The backup will not run | terminal | Linux | linux | Linux course · command practice | Pathway core |
| tool-py-run | Run the script | terminal | Python | python | Python course · programming practice | Pathway core |
| tool-py-count | Count with a script | terminal | Python | python | Python course · programming practice | Pathway core |
| tool-perms | Stop others reading it | terminal | Linux | linux | Linux course · command practice | Pathway core |
| tool-ps | What is running? | terminal | Linux | linux | Linux course · command practice | Pathway core |
| tool-py-edit | Change one line | terminal | Python | python | Python course · programming practice | Pathway core |
| tool-py-if | Only if it matches | terminal | Python | python | Python course · programming practice | Pathway core |
| tool-py-write | Write the script | terminal | Python | python | Python course · programming practice | Pathway core |
| tool-py-else | The other result | terminal | Python | python | Python course · programming practice | Pathway core |
| tool-drill-rm | Remove the old note | terminal | Linux | — | Linux course · optional command reinforcement | Optional reinforcement |
| tool-drill-branch | Flip the line | terminal | Python | — | Python course · optional branch reinforcement | Optional reinforcement |
| win-where | Where am I? | cmd | Windows | a-plus-core-2, windows | Windows course · CMD or PowerShell practice | Pathway core |
| win-read | Read the ticket | cmd | Windows | windows | Windows course · CMD or PowerShell practice | Pathway core |
| win-make | Make a folder for the notes | cmd | Windows | windows | Windows course · CMD or PowerShell practice | Pathway core |
| win-del | Remove the old ticket | cmd | Windows | windows | Windows course · CMD or PowerShell practice | Pathway core |
| win-ip | The address of this PC | cmd | Windows | a-plus-core-2, windows | Windows course · CMD or PowerShell practice | Pathway core |
| win-find | Find the line | cmd | Windows | windows | Windows course · CMD or PowerShell practice | Pathway core |
| win-copy | Copy the ticket | cmd | Windows | windows | Windows course · CMD or PowerShell practice | Pathway core |
| win-go | Go into the folder | cmd | Windows | windows | Windows course · CMD or PowerShell practice | Pathway core |
| win-drill-find | The other line | cmd | Windows | — | Windows course · optional search reinforcement | Optional reinforcement |
| tool-py-eq | The whole value | terminal | Python | python | Python course · programming practice | Pathway core |
| tool-who | Who is logged in | terminal | Linux | linux | Linux course · command practice | Pathway core |
| tool-wc | How many lines | terminal | Linux | linux | Linux course · command practice | Pathway core |
| tool-sort | Put the names in order | terminal | Linux | linux | Linux course · command practice | Pathway core |
| tool-cut | Just the addresses | terminal | Linux | linux | Linux course · command practice | Pathway core |
| tool-cp | Keep a copy | terminal | Linux | linux | Linux course · command practice | Pathway core |
| tool-mv | Rename the draft | terminal | Linux | linux | Linux course · command practice | Pathway core |
| tool-py-ne | Not that word | terminal | Python | python | Python course · programming practice | Pathway core |
| win-who | Which account | cmd | Windows | windows | Windows course · CMD or PowerShell practice | Pathway core |
| win-echo | Leave a one-line note | cmd | Windows | windows | Windows course · CMD or PowerShell practice | Pathway core |
| win-host | The name of this PC | cmd | Windows | windows | Windows course · CMD or PowerShell practice | Pathway core |
| win-move | Rename the old ticket | cmd | Windows | windows | Windows course · CMD or PowerShell practice | Pathway core |
| win-ps-location | Where am I in PowerShell? | cmd | Windows | windows | Windows course · CMD or PowerShell practice | Pathway core |
| win-ps-list | List files and folders | cmd | Windows | windows | Windows course · CMD or PowerShell practice | Pathway core |
| win-ps-read | Read a file | cmd | Windows | windows | Windows course · CMD or PowerShell practice | Pathway core |
| win-ps-make | Create a folder | cmd | Windows | windows | Windows course · CMD or PowerShell practice | Pathway core |
| win-ps-network | Read network configuration | cmd | Windows | windows | Windows course · CMD or PowerShell practice | Pathway core |
| win-ps-search | Search a file | cmd | Windows | windows | Windows course · CMD or PowerShell practice | Pathway core |
| win-ps-process | Inspect running processes | cmd | Windows | windows | Windows course · CMD or PowerShell practice | Pathway core |
| win-ps-services | Inspect Windows services | cmd | Windows | windows | Windows course · CMD or PowerShell practice | Pathway core |
| win-ps-copy | Copy a file | cmd | Windows | windows | Windows course · CMD or PowerShell practice | Pathway core |
| win-ps-rename | Rename a file | cmd | Windows | windows | Windows course · CMD or PowerShell practice | Pathway core |
| win-ps-pipeline | Filter process information | cmd | Windows | windows | Windows course · CMD or PowerShell practice | Pathway core |
| win-ps-computer | Inspect the workstation | cmd | Windows | windows | Windows course · CMD or PowerShell practice | Pathway core |
| win-ps-users | Review local accounts | cmd | Windows | a-plus-core-2, windows | Windows course · CMD or PowerShell practice | Pathway core |
| win-ps-events | Read Windows event logs | cmd | Windows | windows | Windows course · CMD or PowerShell practice | Pathway core |
| win-ps-defender | Check Microsoft Defender | cmd | Windows | windows | Windows course · CMD or PowerShell practice | Pathway core |
| win-ps-firewall | Check Windows Firewall | cmd | Windows | windows | Windows course · CMD or PowerShell practice | Pathway core |
| win-compare | CMD or PowerShell? | cmd | Windows | windows | Windows course · CMD or PowerShell practice | Pathway core |
| no-picture | No picture: find the faulty part | pcfault | IT support | a-plus-core-1, it-support | IT support · mapped core curriculum | Pathway core |
| power-on | Press power: what each part does at start-up | pcpower | IT support | a-plus-core-1, it-support | IT support · mapped core curriculum | Pathway core |
| printer-faults | The print room queue | doc | IT support | a-plus-core-1 | IT support · mapped core curriculum | Pathway core |
| mobile-faults | The phone and laptop pile | doc | IT support | a-plus-core-1, a-plus-core-2 | IT support · mapped core curriculum | Pathway core |
| vm-or-cloud | VM, container or cloud? | doc | IT support | a-plus-core-1 | IT support · mapped core curriculum | Pathway core |
| kit-the-office | Kit out the new office | doc | IT support | a-plus-core-1 | IT support · mapped core curriculum | Pathway core |

## Actions arising from this register

1. Keep the existing pathway core, but complete a content and lab-mechanics review before calling the paths finished.
2. No entries remain marked **Integrate** in the current register; the 20 activities identified in the first audit have now been placed in named journeys. Revisit these placements during the content-quality review.
3. Treat Linux, Windows and Python command entries as exercises inside their respective tool courses; expose the course as the destination, not every command as an equally prominent independent experiment.
4. Keep the three short drill entries as optional reinforcement, not progression blockers.
5. Review the two currently distinct DDoS investigation activities together with `syn-flood`; preserve their different learning objectives while connecting the sequence.
6. Place the normal networking concepts before their attack counterparts: teach ordinary ARP before ARP spoofing, normal TCP connection behaviour before SYN flood, and normal wireless access before rogue AP investigation.
7. Build the reusable Network Builder/Attack & Defence capability in increments. Do not describe it as a realistic emulator until its protocol and telemetry behaviour has been implemented and tested.

## Known catalogue issues to resolve

- Five lab records have no declared `kind`: `slow-network`, `ipv6-read`, `wifi-survey`, `log-detective`, `header-inspector`. Their fallback renderer may work, but each needs an explicit renderer decision and a tested route.
- The current content categories are inconsistent with the lesson taxonomy (for example `Identity` vs `Identity & email`; `Cryptography`, `Governance`, `Vulnerabilities` and `Network security` do not map cleanly to the eight lesson subject categories). Do not bulk-rename without updating the category UI and tests together.
- Several paths reference mission IDs (`dhcp`, `dns`, `ssh-brute`, `phish-triage`) that the simple lab-only path reference check does not resolve. They are mission records, not missing lab records; validate them against the mission data separately.
- Four short course exercises remain outside ordinary pathway steps; they are intentionally not promoted as standalone progression stops.
- `network-builder` is a guided course stop. Its simulator currently does not model switch MAC tables, ARP caches or STP; those remain explicit feature gaps.

## Audit boundaries

The register evaluates catalogue placement and intended role using the current JSON metadata, path references, renderer dispatch and the networking journey blueprint. A separate deep review is still required for each lab’s technical accuracy, instructions, hints, failure states, safety, accessibility, mobile behaviour and whether its simulation is truthful about what it models.

## Implementation update — 1 December 2026

Added and surfaced the optional `attack-defence` path (22 stops), which leads into the SOC path. It teaches ordinary networking and ARP via `finding-the-server` before ARP spoofing/MITM, normal TCP behaviour before SYN flood, wireless basics before rogue-AP investigation, and web vulnerability lessons before their corresponding labs. It ends with the cumulative `attack-path` diagnostic case.

Integrated 20 previously unplaced activities into existing specialist routes, following the relevant lesson or foundational exercise. This includes network topologies and zero-trust decisions in Network Engineer; nation-state and advisory analysis in SOC; physical testing and automation in PenTest+; OSINT disclosure review in PenTest; certificate, dependency and zero-day work in Cloud; CIA, risk, law and control exercises in GRC; and a Linux terminal introduction in the Linux route.

Added a separate optional `ot-security` route: the IoT/OT lesson, then a contained factory asset-discovery scan, then an OT patch-window decision scenario. It leads into Network Engineer and is not a core prerequisite. Practise now surfaces it alongside Attack & Defence, Network Engineer and SOC.

Five records remain outside ordinary lab steps: `network-builder` is a dedicated course stop; `who-touched-the-file`, `tool-drill-rm`, `tool-drill-branch` and `win-drill-find` remain small course exercises or optional reinforcement rather than new pathway blockers.

The register is a placement audit, not a full quality sign-off. Technical accuracy, simulator fidelity, interaction, hints, accessibility and mobile behaviour still need individual review.
