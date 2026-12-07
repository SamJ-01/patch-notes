# Card photo prompts, 7 December 2026 (for GPT)

Fourteen labs added since late November have no card photo yet. They show a drawn scene of their own until they get
one (6 December audit, `docs/aesthetic-audit-2026-12-06.md`). Two existing photos also need reshooting. The house style is
in `docs/image-style.md`: read its hard rules first. They win over anything here.

**The rules that matter most:** one real object in a dark room. No people, no readable text, logos or watermarks. No
neon, holograms or glowing icons. No coloured lamp, halo or wash beyond the one soft teal light. Each card has its own
picture, never a copy of another card's. Subjects below were chosen so they don't repeat an existing card (bell, lockers,
fountain pen, keys, cardboard boxes, PC interiors and laptops are already taken).

**How to deliver:** wide landscape (2:1, or the generator's widest), one file per card named `<card id>` (WebP, PNG or
JPG). Two takes each is ideal; the best is picked.

**Preamble for every prompt** (paste it in front of each one):

> Photoreal cinematic still, 2:1 landscape. A quiet dark room at night, no people. One soft teal light, everything else
> matte black. A single real object, sharply focused, shallow depth of field. No neon, no holograms, no glowing icons,
> no readable text, no logos, no watermarks. Restrained, classy, editorial product photography.

## The fourteen new cards

### bits-on-the-wire (lab: Bits on the wire: binary, hex and text)
> A row of eight small black toggle switches on a dark metal panel, some flipped up and some down, seen at a low angle.
> Teal light grazing the switch tips. No markings on the panel.

### man-in-the-middle (lab: Man in the middle: ARP spoofing, watched)
> Two old black desk telephones at either end of a dark desk, their coiled cords meeting in the middle where a third,
> smaller handset has been clipped into the line. Teal light on the clip. No buttons with numbers or letters visible.

### three-ways-to-root (lab: Three ways to root: a privilege escalation audit)
> A locked steel door in a dark plant room with three ways past it laid against the wall: a folding step ladder, a coil of
> rope and a short crowbar. Teal light from above-left catching the steel. No signs or labels.

### write-the-finding (lab: Write the finding: from evidence to a report and debrief)
> A thin, closed, spiral-bound report lying on a dark desk with one coloured index tab sticking out of its pages and a
> brass magnifying glass resting on the cover. Teal light on the lens rim. The cover is blank.

### talk-to-the-api (lab: Talk to the API: JSON and two classic flaws)
> A pneumatic tube message capsule, clear plastic with metal end caps, lying open on a dark counter beside the brass
> mouth of the tube it came from, a small rolled blank note inside. Teal light on the metal caps.

### peel-the-payload (lab: Peel the payload: decode an obfuscated command)
> A set of plain, unpainted wooden nesting dolls opened and lined up from largest to smallest on a dark shelf, the smallest
> one dark and closed at the end of the row. Teal light raking along the row.

### syn-flood (lab: Hold the door: a SYN flood)
> A take-a-number ticket dispenser on a dark wall, a long tangle of blank paper tickets spilling out of it onto the floor
> below. Teal light from the side catching the curls of paper. No numbers printed on the tickets.

### guard-your-account (lab: Guard your account)
> A small black hardware security key, a USB key fob on a plain metal ring, lying on a dark wooden desk beside a closed
> plain notebook. Teal light catching the metal contact. No markings on the key.

### attack-path (lab: The attack path: where would you catch it?)
> A chessboard on a dark table in low light, most pieces still in place, a single dark knight advanced deep into the
> other side with a faint path of moved pawns behind it. Teal light on the knight.

### install-or-upgrade (lab: Upgrade, reinstall or replace?)
> A small boxed solid-state drive, a plain USB installer stick and a precision screwdriver laid out neatly on a dark
> anti-static workbench mat. Teal light from above-right. No branding on the box or stick.

### windows-settings-desk (lab: Where's that setting? A morning of desk tickets)
> A laptop on a help desk with its lid almost closed, a thin sliver of screen light escaping from the gap, its power
> adapter coiled beside it. Teal light on the hinge. No logo on the lid.

### mac-desk (lab: The Mac on the help desk)
> A slim external backup hard drive with a short cable, standing beside a small round metal desk clock with plain hands
> and no numerals, on a dark desk. Teal light on the clock's rim. No branding.

### safe-hands (lab: Safe hands: before you open the case)
> An antistatic wrist strap with its coiled lead and crocodile clip, laid on a dark antistatic mat beside the bare metal
> edge of an open computer case panel. Teal light on the clip. No markings.

### ticket-manner (lab: Say it better: the professional technician)
> A closed laptop on a reception desk with a blank yellow sticky note on its lid and a plain wristwatch lying beside it.
> Teal light from the side. No writing on the note, no logo on the laptop.

## Two reshoots

### sqli-log (lab: Read the log: SQL injection)
The current photo is blurred lines on a screen that read as fake text.
> A long wooden library card-catalogue drawer pulled open on a dark desk, its blank index cards standing in a neat row,
> one card pushed up out of line above the rest. Teal light on the raised card.

### network-builder (optional)
Its rack and patch panel photo also appears on the Network Engineer career card and the Build page. Only if there is room:
> A small unmanaged network switch on a dark desk with four short patch cables plugged in, each running off to a
> different side of the frame. Teal light on the port lights. No branding.

## Placing them (for whoever wires them in)

1. Crop each to 2:1 and save as 1200 x 600 WebP at `static/img/cards/<id>.webp`. Brighten to match the set (the cards sit
   about 15 to 27 out of 255 on average); check for text, logos and people at full size.
2. Add each id to `CARD_PHOTOS` in `src/app/07-labs.js`, and remove it from `CardPhotos.AWAITING_PHOTO` in
   `tests/test_core.py` (the test fails if a photographed card stays on that list). Leave the drawn scene in `SCENE`: it
   is the fallback if a photo ever fails.
3. Run `python3 -m unittest discover -s tests -q`, `node --test tests/*.test.mjs`, `python3 build.py --offline` and
   `node tests/smoke.mjs`. `CardPictures` fails if two cards share a picture.
4. Look at Practise and the A+ Core 2 route at 390 and 1280 px, dark and light.
5. Update `docs/image-style.md`, the Images line in `CLAUDE.md` and the audit doc's "Still open" table.
6. Commit to `audit/module-1-computer-anatomy`, push, and fast-forward `live-preview` to it (the owner's standing rule, see
   `AI_CONTEXT.md`).
