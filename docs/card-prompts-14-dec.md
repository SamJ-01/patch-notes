# Card prompts, 14 December 2026 (twelve reshoots)

Why: `docs/audit-images-14-dec.md`. Make them as two grids of six (3 x 2), attaching an existing grid as the style
reference, then crop. Ask for the tool's largest size; export each crop at 1200 x 600, WebP quality 82 to 85.

Preamble for every grid (from docs/image-style.md):
> Photoreal cinematic still. A quiet dark room at night, no people. One soft teal light, everything else matte black and
> charcoal. A single real object per panel. No neon, no holograms, no glowing icons, no readable text, no logos, no brass,
> no wood, no plants. Restrained film photograph, sharp focus, fine detail. A 3 x 2 grid of six separate panels with thin
> black gutters.

## Grid A
1. `vlans`: a black 1U 24-port network switch on a dark shelf, seen from the front at a slight angle. Six grey patch leads,
   each plug pushed fully into its own port, every lead running straight forward and down out of frame. No lead loops back
   to the switch. The other ports empty.
2. `sqli-shop`: a small black card-payment counter in a closed shop at night: a matte black order book lying open, a plain
   steel key resting in its centre fold. Charcoal counter, nothing else.
3. `web-sqli`: a black metal filing drawer pulled all the way out, every index card standing upright and visible, as if
   asked for one and given everything.
4. `hashing`: a dark steel hand mincer clamped to a black table, a small steel bowl of fine grey powder beneath it.
5. `ipv6-read`: two plain steel keys side by side on black slate: one short with four teeth, one much longer with many fine
   teeth.
6. `which-model-fits`: four plain steel keys in a row beside a matte black padlock, on a charcoal surface.

## Grid B
1. `slow-network`: a black steel hourglass, sand half run through, beside a small black router with four dim green lights.
2. `data-breach`: a charcoal steel filing cabinet in a dark office, one drawer pulled open and empty.
3. `wireless`: a white ceiling-mounted Wi-Fi access point on a dark ceiling, seen from below at an angle, in sharp focus.
4. `rogue-or-misconfig`: a second small white access point stuck under a desk edge with tape, cable hanging, in sharp focus.
5. `wifi-survey`: a laptop's dark lid half open on a desk, a small black USB Wi-Fi adapter with its antenna plugged in beside
   it. The screen is off.
6. `certificates`: a black leather card holder, open, holding a plain blank card with an embossed (not printed) seal.

## After cropping
- Check each at 100%: cables seated, keys with real teeth, no text, no logo, no brass.
- Replace `static/img/cards/<id>.webp`; run `python3 -m unittest discover -s tests -q` (CardPictures checks no two match).
