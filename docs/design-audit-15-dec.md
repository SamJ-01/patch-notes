# Design audit of the See it views (15 Dec)

The owner's bar: "elite level". Diagrams use the house device drawings (hw.js), never bare rectangles that look
quickly made. Every lesson's See it view was shot at 1280 and 390 px in dark and light (51 views), then ranked.

## Already strong (left alone)
Photo scenes, ransomware, Wi-Fi planner, outage clock, IPv6 reader and SDN view, risk matrix, kill chain, computer
anatomy, identity map, the phishing mail, the networking flow.

## Rebuilt in this pass
| View | Was | Now |
| --- | --- | --- |
| Malware "Stop the spread" | seven plain boxes with emoji | cabled office of hw.js devices, way in marked, Infected / Isolated / Restored / Blocked |
| Supply chain "Trust, but check" | four status tiles | each attack's chain, attacker to supplier to your firewall to the machine, return path for what's stolen |
| Nation-state "Catch the quiet intruder" | four status tiles | IT and OT network map, four numbered stages coloured by the plan |
| DDoS, certificates, SQL injection, XSS, IDOR, cloud key, zero trust | a status pill and a sentence | a device picture that changes with the toggle (`xplpics.js`) |
| Incident response attack chain | five text cards | the shift-03 network, each stage lighting its part, caught at 5 |
| OSINT "What gives you away?" | seven text tiles | footprint-to-attack map, one line per piece an attack needs |

Shared kit: `static/js/explore/netpic.js` (`node`, `wire`, `route`, `zone`, `marker`, `gate`, `pair`, `chainPic`).
Every rebuilt view was checked for axe (dark and light, 390 and 1280), text outside its SVG, sideways scroll and
errors, and looked at by eye in every state.

## Finished later on 15 Dec
- Frameworks and law: a coverage grid above the results (`gridHtml` in chooser.js): needs against frameworks, each
  column shown only once picked; duties against incidents, an incident filled once something is ticked there, with
  your ticks ringed. axe clean in dark and light at 390 and 1280, no sideways scroll.
- The doubled intros are gone: chooser lessons no longer carry `explore.why`; the brief says it once.
- Linux "Pick the command for the job" already shows real terminal output; left as it is.
