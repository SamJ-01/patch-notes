# Patch Notes

**Learn it. Break it. Understand it.** A free site for people getting into cyber security and IT, covering both sides: how attacks work (offensive security) and how to stop them (defensive security). Hands-on labs, missions and games, plus the day's security news with every headline explained.

**Live:** https://patchnoteslab.com/

![Home page: the animated network hero, suggested learning path and daily challenge](docs/screenshots/today.png)

Most security news is written for people already in the industry, and most courses aren't connected to what's happening this week. Patch Notes joins the two, and teaches by letting you poke at things: break a network cable and see who loses connection, drag a subnet mask and watch the bits move, watch a word cross a cable as ones and zeros, practise Linux commands in a simulated terminal against a log file.

## What's on it

Everything runs in the browser. Nothing is installed and no real network traffic is sent. Tool output matches the real tool or OS it imitates (each lab says which), and anything simplified says so.

| | What you do |
|---|---|
| **148 labs** | Networking: binary and hex on the wire, the OSI model (watch each header go on and come off), topologies, ports, subnetting, cabling, Wi-Fi surveys, VLANs and inter-VLAN routing on a simulated Cisco CLI, a slow network (ping, tracert, `show interfaces`), and a network builder with a step-by-step course for beginners (one PC with a typed address, then a switch, two PCs, a router, DHCP and VLANs) or free building with as many devices as you like. Network security: ARP spoofing you can watch, a SYN flood filling a server's queue, a firewall to pass packets through. Web and API security: SQL injection on a working shop, an API to talk to in JSON (and two classic flaws to find and fix). Defensive and penetration testing work from the defender's side: Linux privilege escalation to close, an obfuscated payload to decode layer by layer, an attack path to place detections on, a scan sweeping its authorised range, and a pen test finding to write up and debrief. Plus IT support (inside a computer, start-up faults, printers and phones), cloud, governance, and 56 short command-line stops on the Linux, Windows and Python paths (the Windows stops imitate the real Command Prompt and Windows PowerShell 5.1: their own output, their own error messages, and a plain tip under each one). Evidence labs have "Show me where" to point at the line that answers each question |
| **4 missions** | DHCP and DNS faults to diagnose and fix, an overnight SSH brute force to investigate in `auth.log`, and a phishing triage across raw email headers. Guided, Practice and Challenge modes |
| **PATCH//AGENCY** | Five simulated SOC shifts for four fictional clients (the first is open to everyone): work an alert queue, search the logs and mailboxes behind each alert, ask other teams to act, close with evidence and write the handover. Shadow your shift lead first, then work it Guided (hints, suggested searches) or on your own |
| **3 evidence tools** | Bring your own evidence: an email header checker, a log search for `auth.log` and web server logs, and a CVSS vector decoder. All run in the browser only |

<table>
<tr>
<td><img src="docs/screenshots/subnet-calc.png" alt="Subnet calculator with a live network diagram, class and address type"></td>
<td><img src="docs/screenshots/lab-topologies.png" alt="Topology lab with a broken link"></td>
</tr>
<tr>
<td><img src="docs/screenshots/mission-dhcp.png" alt="DHCP mission simulation"></td>
<td><img src="docs/screenshots/lab-linux-terminal.png" alt="Simulated Linux terminal"></td>
</tr>
<tr>
<td><img src="docs/screenshots/lab-osi-model.png" alt="OSI model walkthrough"></td>
<td><img src="docs/screenshots/lab-ports-protocols.png" alt="Ports and protocols flip cards"></td>
</tr>
</table>

## Stuck? Every lab helps

Nobody is left stuck, and nothing is given away before you ask:

- **Hints in steps.** Every objective and question has a hint, then more help, then the answer, one step per press. In a quiz, help can rule out a wrong option first. An answer you were shown doesn't count towards your score.
- **Do this step for me.** Every lab with objectives can set itself up for the step you're on, then leave the deciding press to you: the command to run, the request to send, the switch to flip. In the network builder it adds the device, cables it, or types the real Cisco commands for you to see.
- **Mistakes are explained.** A wrong command gets the real tool's own error, then one plain line saying why it failed and what to type instead. Two misses in a row open the hint by themselves.
- **No dead ends.** Every quiz offers a retry of the questions you missed, and every lab has a reset button.

## Site sections

| Section | What it does |
|---|---|
| **Home** | How it works, a route for the job you're aiming at, the exams, the tools to learn, this week in security and the vulnerabilities to patch first |
| **Learn** | 33 short lessons, each opening with three key ideas and a picture, a sourced real-world case and checks; a basics route, routes for five jobs (IT support, SOC analyst, penetration tester, cloud security, GRC), five exams and three tools (Linux, Windows, Python); a glossary of 466 terms |
| **Practise** | The labs, missions and tools above, grouped by track |
| **Agency** | The SOC shifts: a staff badge, the rota and your best reports |
| **Build** | Hands-on building: inside a computer, a network builder, a system and a security builder, and a Python workshop that runs Python in the browser |
| **Exams** | CompTIA A+ Core 1 (220-1201, 27 objectives) and Core 2 (220-1202, 36), Network+ (N10-009, 25), Security+ (SY0-701, 28) and PenTest+ (PT0-003, 26), each mapped to what practises it, with honest coverage notes, 539 practice questions, 20 performance-based questions, timed mock exams and an "Am I ready?" check. Preparation, not a guarantee; no real exam questions |
| **News** | Headlines from 12 outlets, auto-tagged by topic, linked to lessons and CVEs, with "What this means" explanations (AI-written, fact-checked against each article and official records) |
| **CVE Radar** | Every new CVE, enriched with CISA KEV and FIRST EPSS, prioritised by real-world risk, with trend charts; "Am I affected?" for the tech you use |
| **Your progress** | XP, access levels (guest to root), 17 badges, games ("Phish or Legit?", a quiz, a 3-flag CTF hidden in the site) and career paths |

Everywhere: jargon has a dotted underline (hover or tap for an explanation), a command palette (`/` or `Ctrl+K`) lets you navigate like a terminal, and there's a light and a dark theme. Patch, the mascot in the corner, tells you what each page is for, takes you to the nearest hint and suggests what to do next.

### Points system

| Action | XP |
|---|---|
| Complete a mission | +30 to +60 (by mode) |
| Complete a lab | +30 |
| Finish a lesson | +25 |
| Daily challenge (correct) | +20 |
| Capture a hidden flag | +50 |
| Complete a learning path | +100 |
| Unlock a badge | +20 |

Progress is stored only in the visitor's browser (no accounts, no tracking). Finishing anything sets off fireworks (or a quiet card, if you've asked your device for reduced motion).

## How it works

```
news.py        12 RSS/Atom feeds ─► de-dupe ─► topic tagging ─► CVE ID extraction
cve_watch.py   NVD API ─► CISA KEV ─► FIRST EPSS ─► risk priority ─► SQLite (what's new)
content/       lessons, labs, missions, quiz, phishing emails, careers, glossary (plain JSON, easy to edit)
static/js/     the Mission Engine and lab modules (terminals, Cisco CLI, subnetting, the network and attack labs), loaded on demand
static/js/wire.js  moves data along the wires in every animated diagram (reduced motion respected)
static/js/hw.js  the device library: one drawing per device (PC, laptop, phone, server, database, switch, hub,
               router, firewall, access point, internet, attacker), used by every diagram on the site
build.py       builds site/: the app, lazily loaded CVE data, a page per lesson, RSS feed and sitemap
tests/         Python unit tests + Node tests of the page logic, Mission Engine and every lab
.github/       GitHub Actions rebuilds and redeploys the site every morning
```

Standard-library Python only, with no frameworks or packages to install. The page is static HTML with no backend, tracking or cookies. The Python workshop loads Pyodide (Python compiled to WebAssembly) and the CodeMirror editor from a pinned CDN version only when it is opened. The browser smoke and accessibility checks use Playwright and axe-core in CI only. XP and progress are stored only in the visitor's own browser.

## Run it locally

```bash
python3 build.py                        # full refresh (a few minutes: NVD rate limit)
python3 build.py --reuse-cves --serve   # refresh news only, then preview at http://localhost:8000
python3 build.py --offline --serve      # rebuild from saved data (for editing content/design)
python3 -m unittest discover -s tests   # Python tests
node --test tests/*.test.mjs             # page logic, Mission Engine, labs, Agency and tools
```

A free [NVD API key](https://nvd.nist.gov/developers/request-an-api-key) makes CVE fetching about 10× faster: `export NVD_API_KEY=...`

To use it in the daily GitHub build, add it as a repository secret (it's read as `NVD_API_KEY`):

```bash
gh secret set NVD_API_KEY
```

## Put it online for free

1. Create a GitHub repository and push this folder.
2. In the repo: **Settings → Pages → Source: GitHub Actions**.
3. Optional: **Settings → Secrets → Actions** → add `NVD_API_KEY`.
4. The workflow in `.github/workflows/daily.yml` builds and publishes the site every day at 06:00 UTC.

## Daily automation

1. **GitHub Actions** (`.github/workflows/daily.yml`) runs the tests, then rebuilds and deploys the site every day at 06:00 UTC and on every push. A failing test blocks the deploy.
2. **A scheduled Claude task** on the maintainer's Mac runs each morning. It fetches the news and drafts beginner explanations for new stories and glossary entries for new jargon.
3. **Every draft is fact-checked before it goes live.** The same task gathers evidence for each draft with `python3 explain.py sources`: the original article (or, when a site blocks downloads, the publisher's own summary and other outlets' coverage of the same event) plus NIST NVD and CISA KEV records for every CVE named. Each claim is checked; drafts are published, corrected or rejected with `python3 explain.py publish`, and every decision is recorded in `content/verification_log.json`. Glossary terms are confirmed against vendor or standards-body documentation. To review by hand instead:

```bash
python3 explain.py review         # story explanations: approve / edit / reject, then push
python3 explain.py review-terms   # glossary drafts
```

If the Mac is off, step 1 still runs: news and CVEs stay current, only new explanations are skipped.

## Adding content

- **A lesson:** add an entry to `content/lessons.json`. If its `id` matches a topic in `news.py`, news stories link to it automatically.
- **Quiz questions:** add to `content/quiz.json` (`topic` links a question to a lesson).
- **Phishing emails:** add to `content/phish.json`. Use fictional companies only.
- **Your name in the footer:** set `author` in `content/site.json`.

## Skills demonstrated

- API integration and resilience: pagination, rate limits, retries, parallel fetching
- Parsing untrusted external data (RSS/Atom XML, JSON) and escaping it safely into HTML
- Vulnerability management: CVE, CWE, CVSS v2/v3/v4, EPSS, KEV, risk-based prioritisation
- Automation and CI/CD with GitHub Actions and Pages
- Security awareness content design: phishing simulation, plain-language explanations
- Networking: DHCP, the OSI model, topologies and failure analysis, ports and protocols, IPv4 subnetting maths
- Linux: a simulated shell with pipes, permissions and log analysis, and a privilege escalation audit (SUID, cron, sudo)
- Windows: simulators of cmd.exe and Windows PowerShell 5.1 with their real output layouts, error wording, parameter binding and object pipeline
- Simulation design: a SOC shift engine (pure rules, tested so every shift can be finished from its own content, with a shadow mode generated from those rules) and a simulated Cisco IOS command line with VLANs, trunks, router-on-a-stick and extended ACLs
- Hands-on training design: log analysis, email header forensics, CVSS 3.1 scoring (implemented from the FIRST spec and tested)
- Attack and defence simulations, each with pure tested rules: ARP spoofing, SYN floods, broken API authorisation, payload obfuscation and an ATT&CK-mapped attack path
- Guided learning design: three-step hints and a "do this step for me" route in every lab, each route tested to finish its lab using only the lab's own rules
- Automated testing in CI: a failing test blocks the deploy
- Accessibility: keyboard support, screen-reader labels, reduced motion, contrast-checked light and dark themes (no axe-core violations across every view, in both themes)
- Accessible, tested data visualisation (colour palette validated for colour-blind readers)

## Security

- **Untrusted data is escaped:** headlines, summaries, CVE text and saved progress are treated as untrusted. Text is escaped before it reaches the page, feed links must be `https://`, and the embedded data can't break out of its `<script>`.
- **Content Security Policy:** GitHub Pages can't send headers, so `build.py` writes the policy into each page and allows only that build's inline scripts, by SHA-256 hash. Static lesson pages allow no scripts at all.
- **Pipeline:** workflow permissions are per job (the build job can only read; only deploy can publish), checkout keeps no credentials, every action is pinned to a commit, and Dependabot keeps the pins current. The NVD key is only visible to the build step.
- **Progress:** XP lives in the browser, so anyone can edit it. It's for motivation, not proof. Restored progress files are validated field by field.
- **Rollback:** every deploy comes from a commit. To undo a bad one, `git revert` it and push, or re-run an older successful workflow from the Actions tab.

## Copyright

© 2026 SamJ-01. All rights reserved: no licence is granted to reuse the code or original content (see [COPYRIGHT](COPYRIGHT)). Third-party data, fonts and feeds are listed in [THIRD_PARTY.md](THIRD_PARTY.md).

## Responsible publishing

- Headlines link to the original publishers. Only a title and a short snippet are shown.
- Phishing examples use fictional organisations.
- This product uses data from the NVD API but is not endorsed or certified by the NVD. KEV data from CISA; EPSS from FIRST.org; CWE © MITRE.

## Read more

- [How I built Patch Notes](docs/how-i-built-it.md)
