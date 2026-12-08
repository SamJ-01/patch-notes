# Pictures for shift-06 (Kell & Ashby)

Two pictures are still to be made for "Evening shift: Kell & Ashby" (`content/agency/shift-06.json`). Until they exist the
client shows her initials, the client file has no scene, and the shift card uses the drawn Agency art. Neither image service
had credits on 7 December 2026, so these are written for GPT, as the card photos were (`docs/card-prompts-7-dec.md`).

Attach the existing pictures named below as style references, so the new ones match.

## 1. Client contact portrait: Hollie Brennan

- File: `static/img/agency/hollie.webp`, 256 x 256, WebP.
- Style references: `static/img/agency/dana.webp`, `marcus.webp`, `nadia.webp` (same dark, cinematic look).
- She must look clearly different from everyone already in the cast (Morgan, Priya, Tomasz, Grace, Elliot, Dana, Owen,
  Marcus, Nadia).

> Photoreal head-and-shoulders portrait of a fictional woman in her mid fifties, the practice manager of a small
> architecture studio. Short cropped silver-grey hair, round tortoiseshell glasses, calm and warm expression with a slight
> smile, looking straight at the camera. Dark charcoal knit cardigan over a plain white collared shirt. Deep dark navy
> background, almost black. Low-key cinematic lighting: soft warm amber key light from one side, cool blue fill on the
> other, gentle rim light on the hair. Shallow depth of field, square framing, head in the upper middle. Match the lighting
> and framing of the attached portraits. No text, no logos.

## 2. Client scene: the studio at night

- Files: `static/img/agency/kell-ashby-studio.webp` at 1536 x 538 and `kell-ashby-studio-800.webp` at 800 x 280, WebP.
  Generate wider (21:9) and crop to 1536 x 538.
- Style references: `static/img/agency/halstead-rowe-office.webp` and `wrenfield-shop.webp`.
- Grade it like the other four scenes: dark, cool and low in saturation (average brightness about 24 to 30 out of 255), with
  the lit windows kept warm. No car badges or readable plates (the other scenes had to be fixed for this).

> Photoreal cinematic wide shot at night of a small architecture studio in a converted red-brick Victorian warehouse on a
> quiet street in an English town. Tall arched ground-floor windows glow warmly from inside, showing drawing desks with
> large monitors and a white architectural model of a building on a table. A dark green front door with a small brass
> plaque beside it that reads exactly "KELL & ASHBY". Wet stone pavement reflecting the light, one old street lamp, dark
> cool blue night sky, bare trees. No people, no cars, no other text, signs or logos. Match the attached scenes' darkness
> and colour.

Check the plaque spelling: KELL & ASHBY, nothing else legible.

## Once they exist

1. In `content/agency/shift-06.json`, add `"photo": "img/agency/hollie.webp"` to the client contact, and add:
   ```json
   "clientImage": {
    "src": "img/agency/kell-ashby-studio.webp",
    "small": "img/agency/kell-ashby-studio-800.webp",
    "width": 1536,
    "height": 538,
    "alt": "Kell & Ashby's architecture studio at night: a converted brick warehouse with tall lit windows, drawing desks and a model building inside"
   }
   ```
   Rewrite the alt text to describe what the finished picture really shows.
2. Take `shift-06` off `AWAITING_PICTURES` in `tests/desk.test.mjs` (the test fails if you forget).
3. Run `node --test tests/*.test.mjs` and look at the client file on a phone and on a desktop.
