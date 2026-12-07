# Aesthetic audit, 6 December 2026

**Why:** the owner's screenshot of Practise showed "Guard your account" with a network drawing instead of a photo, and
asked what else was missing plus a full look at the site.

**How:** an offline build, screenshotted in dark and light at 390 px and 1280 px (some pages also at 760 and 900 px):
home, Learn, Practise, Agency, Exams, News, CVE Radar, Build, your progress, a path, a lesson (phishing) and two labs.
Every card's picture was checked in code as well as on screen.

## Card pictures

| What | Count | State |
|---|---|---|
| Lessons | 33 | All have photos |
| Missions | 4 | All have photos |
| Labs and other cards | 14 | **No photo yet.** Six of them showed the generic network drawing (the bug in the screenshot) |
| Command-line stops (`tool-*`, `win-*`) | 70 | A drawn terminal by design, not a gap |

The 14 waiting for a photo: bits-on-the-wire, man-in-the-middle, three-ways-to-root, write-the-finding, talk-to-the-api,
peel-the-payload, syn-flood, guard-your-account, attack-path, install-or-upgrade, windows-settings-desk, mac-desk,
safe-hands, ticket-manner.

**Fixed:** each of the six now has a drawn scene of its own (a key and phone for Guard your account, a refresh and chip
for Upgrade or reinstall, `.pdf.exe` for the Windows desk, Time Machine and FileVault for the Mac, a warning and shield
for Safe hands, people, a ticket and a clock for Ticket manner). The new test `CardPhotos.test_every_card_has_its_own_picture`
fails if any card would show the network drawing, if a new card arrives without a photo, or if a photographed card is
left on the waiting list. `docs/image-style.md` and `CLAUDE.md` no longer claim every card has a photo.

**Blocked:** making the 14 photos. Both image services this session can use have 0 credits (Higgsfield, Everygen).
Planned subjects in the house style (one real object, dark room, one teal light):

| Lab | Subject |
|---|---|
| bits-on-the-wire | copper network cable with its twisted pairs fanned out |
| man-in-the-middle | two desk phones with a third handset clipped into the cord between them |
| three-ways-to-root | a ring of three old keys hanging from a server rack lock |
| write-the-finding | a fountain pen on a closed blank report folder |
| talk-to-the-api | a pneumatic tube message capsule |
| peel-the-payload | nested plain wooden boxes, lids off |
| syn-flood | a ticket dispenser spilling a tangle of blank tickets |
| guard-your-account | a hardware security key beside a closed notebook |
| attack-path | a chessboard with one dark knight advancing |
| install-or-upgrade | an open PC tower beside a boxed SSD and a USB installer stick |
| windows-settings-desk | a laptop on a help desk with a blank abstract window on screen |
| mac-desk | a closed unbranded aluminium laptop beside an external backup drive |
| safe-hands | an antistatic wrist strap coiled beside an open PC case |
| ticket-manner | a service desk bell and a blank clipboard on a counter |

**Filled, 7 December:** GPT made all 14 photos from `docs/card-prompts-7-dec.md` (1200 x 600 WebP, average brightness
16 to 30 out of 255), plus the sqli-log and network-builder reshoots. Reviewed by eye: one object each, dark room, teal
light, no people, text or logos. The Network Engineer career card used the network-builder file, so the reshoot alone
would still have left it shared with the Build page: the career card now uses the vlans photo (a rack switch with
bundled patch leads), and the Build page's alt text describes the new picture.

## Fixed in this pass

| Priority | Page | Finding | Fix |
|---|---|---|---|
| High | Practise and paths | Six cards showed the network drawing | Their own drawn scenes, plus a test (above) |
| High | Home, desktop | "Start with the basics" filled the width with a 460 px photo and its text sat against the card border. A later `.role-card { display: flex }` had overridden the card's grid | `.role-card.role-feature` keeps the grid: photo beside the text, text centred. Checked at 1280, 900, 760, 390 |
| Medium | Home, Learn | Network Engineer and Cloud Security Engineer used two near-identical server-aisle photos; Penetration Tester's showed blurred fake text | Cloud Security uses the storage-warehouse photo (open-bucket), Penetration Tester the shop bell and key (sqli-shop). Six distinct pictures |
| Medium | Practise, Learn | Three looks for one kind of label: "▸ FOLLOW A LEARNING JOURNEY" large and uppercase, "▸ CAREER PATHS" smaller, "START HERE" small mono | An eyebrow inside a panel title now reads like every other eyebrow (small grey mono, no marker) |
| Medium | Lesson, phone | The phishing lesson's mail window was 287 px wide inside a 343 px column: its search box clipped and the sender's address broke over three lines | No side inset under 640 px; the window uses the column |
| Low | Guard your account | Its safety note said "Commands run inside this page", but the lab has no commands | Its own note, `account`: nothing typed is sent or saved; use made-up passwords (the lab's module has no storage or network calls) |

## Second pass (6 December, later)

| Priority | Page | Finding | Outcome |
|---|---|---|---|
| Medium | Practise | The five journey cards ran from one line of text to nine | Fixed: paths can carry a short `card` line (as lessons and labs do); four long ones now have one, and the card shows it instead of the full blurb |
| Medium | Home, phone | Six career cards about 385 px tall each | Fixed: under 560 px they are rows, a square crop of the photo beside the words (about half the scroll) |
| Low | Guard your account | Header, safety note, topic strip and the three panels touched, with no gap | Fixed: the lab's wrapper spaces its parts like other labs (14 px) |
| Low | Every lab with several experiments | "Next" sat 10 px in when it wrapped under the chips | Fixed: the row's own gap spaces it beside the chips, so it lines up when it wraps |
| Note | News | A VPN Black Friday deal appeared as a story | Fixed: `NOT_NEWS` drops sale offers ("Black Friday deal", "60% off") but keeps business deals and news about sale-season scams (tested both ways) |
| Low | Home | "How it works" tiles have empty space between icon and title at desktop width | Kept: the square tiles were the owner's choice (20 Nov) |
| Note | Identity topic | "Read the automation script" is an Experiment beside "Guard your account" | Kept: the script checks for default logins, which is an account weakness, so the pairing holds |

## Still open

| Priority | Page | Finding | Suggestion |
|---|---|---|---|
| Low | Practise | The new network-builder photo (a small desk switch with patch leads) is close to the topologies photo (a small white switch with three leads) | Reshoot one if it bothers; both are distinct files |
| Low | Practise | windows-settings-desk and ticket-manner are both a closed laptop on a desk (the brief asked for a sliver of screen light on the first) | Reshoot windows-settings-desk with the lid slightly open |
| Low | Every page, phone | Patch sits over content (the hero terminal, the lesson mail window) | Known trade-off; he can be closed |

## What looks right

The dark, one-teal-light photography is consistent across lessons, labs and the Agency; the Agency's amber is kept to the
Agency. Light mode holds up: cards, chips and the mail app read cleanly, and the hero stays a dark screen on purpose.
Headers, tabs and the progress badge are consistent on every page, and the exam hub's five readiness rings line up.

## Checks after the fixes

- Python 112 tests OK, Node 701 pass.
- Smoke test passed (40 routes at desktop and phone, signature features on 41 pages).
- Box check on home, Learn, Practise, the phishing lesson and Guard your account at 390, 760 and 1280 px: 0 findings.
- axe (WCAG A and AA) on home, Learn, Practise, the phishing lesson, Guard your account and Safe hands, dark and light,
  390 and 1280 px: 24 runs, 0 problems.
