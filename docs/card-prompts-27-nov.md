# Card photo prompts, 27 November 2026

Ten cards needed a picture: four new A+ labs and six older cards whose photo was near-blank.

**Done 28 November:** the owner made the stills (21 at 2128 x 912, two or three per subject). Picked per card: printer 02
(the streaked sheet shows), laptop-phone 03, rack-server 06, dock 08, sticky-note 09, keys 12, fuses 15 (the blown fuse
close up), control-panel 17, security-key 19, clock 20 (tick marks, no numerals). Each was centre-cropped to 2:1,
resized to 1200 x 600, lifted by gamma towards mean luminance 44 (never below 0.64) and saved as WebP 82. None has
readable text or a logo.
House style: `docs/image-style.md` (one real object, dark room, one soft teal light, no people, no readable text, no logos).

**How to deliver:** 2:1, about 1200 x 600, WebP (PNG or JPG is fine too; it can be converted), named `<card id>.webp`.
Put them in `static/img/cards/` (replacing the six old files), or send them over and they'll be placed, lifted to match
the other cards' brightness, and the four new ids added to `CARD_PHOTOS` in `src/app/07-labs.js`.

**Preamble for every prompt:**
> Photoreal cinematic still, 2:1 landscape. A quiet dark room at night, no people. One soft teal light, everything else
> matte black. A single real object, sharply focused, shallow depth of field. No neon, no holograms, no glowing icons,
> no readable text, no logos, no watermarks. Restrained, classy, editorial product photography.

## New A+ labs

| Card id | Lab | Subject (add after the preamble) |
|---|---|---|
| `printer-faults` | The print room queue | A small office laser printer on a dark desk, one sheet half out of the output tray with a single faint grey streak running down it. |
| `mobile-faults` | The phone and laptop pile | A closed laptop on a dark bench with a smartphone resting on it, a short charging cable coiled beside them, and a small precision screwdriver. |
| `vm-or-cloud` | VM, container or cloud? | A single 1U rack server sliding out of a dark rack, its front panel lit by one soft teal status light, cables neatly bundled behind. |
| `kit-the-office` | Kit out the new office | A compact laptop docking station on an empty dark desk with a single USB-C cable plugged in, a flat monitor stand just out of focus behind. |

## Replacements for near-blank cards

| Card id | Topic | Subject (add after the preamble) |
|---|---|---|
| `web-xss` | Cross-site scripting | A single sticky note stuck to the edge of a dark monitor bezel, its writing blurred and unreadable, a faint teal glow from the screen. |
| `ipv6-read` | IPv6: read a PC's addresses | A long brass key with a very long, intricate blade lying next to a short ordinary key on dark slate, the long one lit. |
| `patch-first` | Which one do you patch first? | Three small fuses in a row on a dark workbench, one of them visibly blackened, lit from one side. |
| `iot-ot` | IoT and industrial systems | A small industrial control panel with two rotary switches and a single teal indicator light, mounted on a dark metal wall. |
| `identity` | Passwords, MFA and passkeys | A small hardware security key with a metal loop resting on a dark leather notebook, a keyring with one ordinary key beside it. |
| `ot-patch-window` | Patch the factory now? | A large analogue wall clock above a dark factory control cabinet, the clock's face catching one soft teal light. |

Check each result: no readable text or logos (paint any out), one object as the subject, and the same dark, quiet feel
as `static/img/cards/cia-triad.webp`.
