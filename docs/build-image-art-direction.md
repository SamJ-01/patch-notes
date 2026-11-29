# BUILD image art direction

**Status:** approved direction for the next asset pass; no generated assets are approved yet.

The previous BUILD concept pack was rejected because it looked like a generic futuristic dashboard / gaming product and did not match PATCH//NOTES. Do not copy, crop, or integrate those images.

## Reference and non-negotiable style

Follow `docs/image-style.md` exactly. The home hero `static/img/hero-soc.webp` is the visual reference.

The PATCH//NOTES look is a restrained cinematic photograph: a real object in a quiet, very dark environment. Matte black and near-black navy dominate. Any teal is a subtle reflected accent, not a neon source, halo, glowing outline, wash, or UI effect. Amber is not needed in these images.

- Photoreal, believable hardware and materials; editorial product photography, not concept art.
- No people, hands, text, labels, logos, watermarks, UI panels, holograms, circuit-board overlays, floating parts, neon, or cyberpunk styling.
- Keep the subject clearly legible against the dark background; do not crush the object into black.
- One distinct photograph per card. Do not reuse the same image with different crops.
- Do not bake explanatory labels into images. All teaching labels and hotspots must remain live HTML/SVG.
- Card exports: 2:1, approximately 1200 × 600 WebP, `static/img/cards/<id>.webp`.

## Shot list

### 1. BUILD landing hero — `static/img/build-hero.webp`
A premium, realistic open desktop PC tower on a dark workbench, three-quarter view. The side panel is removed and the motherboard, CPU cooler, RAM, GPU, PSU shroud and tidy cable routing are visible. The case is a real understated black workstation case, not a gaming case: no RGB fans, no glass reflections, no brand marks. One restrained cool-teal reflection from outside the frame gives the metal edges separation. Wide composition with generous dark negative space on one side for the page heading. The image must feel like a real photograph taken in a quiet repair workshop at night.

### 2. PC Builder — `static/img/cards/pc-builder.webp`
A different, tighter still-life from the hero: a real motherboard on an anti-static work mat, with a CPU, two RAM modules and an M.2 SSD placed neatly beside their correct sockets. No floating components and no impossible connections. Low three-quarter camera angle, tactile detail, subtle cool edge light, near-black surroundings. No hands, packaging, text or brand marks.

### 3. Network Builder — `static/img/cards/network-builder.webp`
A compact, real managed Ethernet switch on a dark workbench, with a small number of correctly seated Ethernet patch leads. Show the metal casing and physical RJ45 ports clearly. The cables should be orderly and realistic, not a glowing web of connections. Restrained cool reflection, deep dark background, no rack UI, no topology diagram, no text or logos.

### 4. System Builder — `static/img/cards/system-builder.webp`
A real small-form-factor workstation / mini PC with its removable lid beside it, showing believable internal storage, memory and cooling. Keep the object central and recognisable; avoid sci-fi server stacks or abstract cloud imagery. Dark studio-workbench setting, soft controlled edge light, no screen, no text, no logos.

### 5. Security Builder — `static/img/cards/security-builder.webp`
A real hardware security key beside a closed, compact network appliance / small server chassis on a dark workbench. The key must be recognisable as a physical authentication device, with no visible brand or readable markings. The chassis is secondary and unlit. Quiet, controlled, premium product photography; no padlock icon, shield icon, hologram, glowing circuitry or interface.

## Quality-control checklist

Reject an image if any of the following is true:

- It looks like a game loading screen, SaaS dashboard, cyberpunk poster, or generic AI-generated technology wallpaper.
- It relies on neon cyan, luminous outlines, glowing icons, teal fog, or a large coloured light source.
- Hardware is physically implausible: wrong ports, floating parts, nonsensical cables, duplicate components, or impossible geometry.
- It contains legible text, logos, watermarks, invented labels, or UI.
- It is too bright, too saturated, or visually louder than the existing site cards.
- It duplicates another BUILD image or merely crops the same source.

Before creating the full set, compare one candidate against `static/img/hero-soc.webp` and two existing card images at the same displayed size. Only proceed with the remaining set if the candidate belongs to the same visual family.

## Implementation notes

- Until replacement photography is approved, retain the existing site imagery already referenced by the BUILD page. Do not add the rejected concept pack.
- Keep all component teaching diagrams as live SVG / HTML. Photography is atmosphere and context, not a substitute for accurate interactive diagrams.
- Add the new image files only after visual approval. Then update the relevant BUILD image references and run the normal image-uniqueness and page checks.
