# PATCH//NOTES aesthetic audit

**Date:** 3 December 2026

**Scope:** Initial cross-site aesthetic and asset audit of the development source, asset catalogue, and owner-provided screenshots. This is a design/consistency review, not a complete rendered-browser or accessibility sign-off.

## Executive finding

The site has a recognisable visual language: near-black surfaces, restrained cyan accents, compact mono labels, clear card hierarchy and practical technical illustrations. The strongest pages use the same visual grammar while allowing the learning activity itself to dominate.

The main issues found in this pass are not a need for a redesign. They are small inconsistencies that make parts of the site feel less deliberate: repeated imagery on distinct career paths, a BUILD image that describes the wrong experience, and first-run Network Builder guidance that points to the wrong place and leaves the learner to infer the next action.

## Changes made in the working development tree

1. **Network Builder first action:** corrected the first instruction to point to the toolbar directly below the guide, not "above the picture". Updated the first hint to match.
2. **Empty canvas:** replaced the generic instruction with a clear empty state: "Your network starts here" and a direct instruction to select `+ PC` in the toolbar.
3. **Action emphasis:** the `+ PC` toolbar control is now highlighted only while the guided course is on its first step and the canvas is empty. The highlight clears as soon as the learner adds a device. The animation respects `prefers-reduced-motion`.
4. **Contextual status text:** corrected the step-by-step status text to refer to the guide and network diagram, and explain that the highlighted toolbar button shows the next action.
5. **Career-card imagery:** IT Support and Network Engineer no longer reuse the same `networking` image. Network Engineer now uses the existing `network-builder` image.
6. **BUILD imagery:** System Builder now uses the existing `permissions` image rather than a Linux terminal image. Security Builder now uses the existing `security-controls` image (badge reader and camera) rather than a plain door image.
7. **Card-grid balance:** the final card is centred when an odd number of role or BUILD cards leaves a single item on the last desktop/tablet row. On mobile the cards return to the normal full-width single-column layout.
8. **Regression coverage:** added tests for the first-step instruction, the contextual first-PC emphasis, reduced-motion handling, the empty-canvas prompt and distinct existing career-card images.

## Findings from the supplied screenshots

| Priority | Area | Finding | Recommendation |
|---|---|---|---|
| High | Network Builder onboarding | "Press + PC above the picture" points to the wrong location. The toolbar is below the guide and above the diagram. | Corrected in this pass. |
| High | Network Builder onboarding | The empty canvas gives a generic instruction but does not visually identify the next control. | Corrected with a specific empty state and highlighted `+ PC` action. |
| Medium | Career path cards | IT Support and Network Engineer show the same switch image, so two different destinations look interchangeable. | Corrected by giving Network Engineer its own existing image. |
| Medium | BUILD cards | System Builder used a terminal image, although the activity is about workstation accounts, services and permissions. Security Builder used a plain door image. | Corrected to the existing permissions and security-controls images. |
| Low | Card-grid balance | Seven role cards and five BUILD cards left a single card stranded at the left of the final desktop row. | Centred the final card on desktop/tablet; kept full-width cards on mobile. |
| Low | Network Builder status copy | The short status line repeated the inaccurate "panel above the picture" description. | Corrected. |

## Asset inventory findings

- The repository contains 157 image assets under `static/img` (approximately 4.57 MB total).
- No exact byte-for-byte duplicate image files were found in that directory.
- The source-reference scan found no missing image files in the paths it checked; its only apparent missing name (`....webp`) was a validation-message example in `static/js/concept.js`, not an actual asset reference.
- The BUILD art-direction document describes a future dedicated set: `build-hero.webp`, `pc-builder.webp`, `system-builder.webp` and `security-builder.webp`. Those dedicated files are not present in the current asset catalogue. Existing images are still wired into the cards, so these are planned bespoke assets rather than broken image URLs.
- The art-direction document explicitly says to retain current imagery until replacement photography is visually approved. No new generated imagery was introduced in this pass.
- A rendered check after scrolling to the career cards confirmed all seven role images load on both desktop and phone. The apparent blank card area in the automated full-page home screenshot was the existing scroll-reveal behaviour: the cards appear when the learner scrolls into that section, not missing assets.

## Rendered checks

- Offline build completed successfully.
- Python suite: 104 passed.
- Node suite: 676 passed.
- Browser smoke: 40 routes at desktop and phone widths; signature features on 41 pages; the lab, shadowed Agency shift, route, two PBQs and offline checks all passed.
- Browser visual check: Today, Learn, BUILD, Network Builder entry, Network Engineer path and Network Builder lab were checked in dark/light at desktop/phone widths. The run also checked Agency client files, mission rooms and the Agency shift. **0 problems** were reported for page errors, failed local requests, broken images or horizontal overflow.
- The browser visual-check runner now falls back to the installed macOS Google Chrome executable when the Playwright-managed browser is absent.
- `axe-core` was not installed, so automated WCAG A/AA checks were not run. This is not an accessibility pass.


## Second-phase section audit — 3 December 2026

### Pages reviewed

| Section | Desktop and mobile observations | Outcome |
|---|---|---|
| Learn | The topic map gives a useful orientation before the path cards. Learning paths, tools and lesson catalogue share a consistent card language. The top-level hierarchy is clear and the six career paths remain distinct. | No layout change required. |
| Practise | The four guided journeys are separated from the featured activity, starter picks, track filters and grouped catalogue. The card grid and category folds keep a large catalogue manageable on a phone. The featured activity can also appear in its full category catalogue; this is a deliberate distinction between a featured entry point and the complete catalogue, but is worth watching for perceived repetition. | No change; keep under review. |
| Agency | The amber PATCH//AGENCY treatment is distinct without breaking the site's overall visual language. The fictional-client notice, staff badge and next-shift scene make the workflow understandable. On mobile the hero copy and badge stack cleanly. | No layout change required. |
| Exams | The readiness summary gives a clear overview across A+ Core 1/2, Network+, Security+ and PenTest+. The certification cards are consistent, and the two-column mobile summary remains readable. | No layout change required. |
| News | Search, source selection and topic filters have a clear hierarchy. The local offline build contains zero news stories, so the story-card presentation and populated filter states could not be assessed in this pass. | Live-data visual check still required. |
| CVE Radar | The priority tiles, explanatory folds, trend area, search, sort and filter controls have a sensible order. The local offline build contains zero CVE records, so chart rendering, populated risk cards and watchlist results could not be visually assessed. | Live-data visual check still required. |
| Learning paths | The Network Engineer and Linux paths retain clear progress, stage labels and a visible next action. | No layout change required. |
| Lessons | Computer Anatomy and Web Application Security retain a strong text/diagram hierarchy and a clear path from explanation into practice. | No layout change required. |
| Labs | VLANs and representative Linux/PowerShell activities were included in browser checks. SVG text remained inside its diagram bounds at phone and desktop widths. | No layout change required. |
| Progress | The progress page loads in both themes and at both widths without browser errors or horizontal overflow. | No layout change required. |

### Responsive and structural findings

- The mobile navigation is horizontally scrollable. At 390px only part of the later tabs is visible at the right edge; this is not document overflow, but the scroll affordance could be clearer. Consider a subtle edge fade or another cue that more tabs are available. No change made because this is a shared global header treatment and should be reviewed as a separate navigation decision.
- On the Practise page, the featured activity may also appear in its full category list. The feature is an intentional prominent entry point, while the category list is the full catalogue. It is not a duplicate in the starter-pick row, but the repeated card can still feel redundant when both areas are visible. Review with the owner before changing the catalogue behaviour.
- News and CVE Radar are data-driven. The offline build generated empty datasets, which correctly produce an explicit empty state, but a visual audit of populated story/CVE cards requires a real-data build. Do not interpret zero records in this offline snapshot as a live feed outage.

### Additional verification

- Browser visual check: 16 routes × 2 themes × 2 viewport sizes = 64 checks, all passed with zero reported page errors, failed local requests, broken images or horizontal overflow.
- Box check: 10 representative routes at 390px, 700px and 1000px; 0 findings.
- SVG check: 10 representative routes at 390px and 1280px; 0 findings.
- Learner coherence check: 10 representative routes at 390px and 1280px; 0 findings.
- The box, SVG and coherence check runners were updated to use the installed macOS Chrome when the Playwright-managed browser is unavailable. This changes only test-runner portability, not site runtime behaviour.


## Third-phase populated-data and full-catalogue audit — 3 December 2026

### Live data and populated UI

Built against the live public feeds using `env -u NVD_API_KEY python3 build.py --days 7` (no API key was used). This build completed successfully:

- **News:** 138 stories from 12 feeds, dated 26 November to 3 December. Every story had a title, HTTPS link, date and source; there were no duplicate titles or empty snippets.
- **CVE Radar:** 5,012 unique CVE records (5,009 in the NVD publication window plus three older CVEs added through CISA KEV). Five were on KEV. 3,036 had CVSS scores, 3,404 had EPSS scores and 4,733 had affected-product data. Missing scores are not treated as zero.
- News source counts: The Hacker News 42, The Register 25, BleepingComputer 15, Dark Reading 15, SecurityWeek 10, CISA 7, SANS ISC 6, UK NCSC 5, The Record 5, Schneier on Security 5, Graham Cluley 2 and Krebs on Security 1.
- Browser checks at 1280px and 390px verified the populated news list, topic filter, show-more behaviour, CVE list, exploited filter, plain-English explanations, three trend panels and the daily trend table. Both widths returned the expected counts: 138 news stories, two ransomware-tagged stories, 5,012 CVEs and five KEV/exploited CVEs.
- The chart and table views rendered with the full dataset. The trend table contained 33 daily rows.

### Full route accessibility and responsive pass

- Discovered **250 routes** from the built application data: core pages, 33 lessons, 149 labs, missions, paths, certification pages, PBQs and Agency shifts.
- Ran axe-core 4.10.3 WCAG 2.0 A/AA checks at four combinations: desktop 1280px and phone 390px, each in dark and light themes.
- **1,000 route/theme/viewport checks; zero violating nodes, zero page or local-request errors, zero horizontal-overflow routes.**
- The main browser matrix also exercised representative pages and special states: Agency client files, all four mission rooms and Agency shifts in both themes and viewport sizes. It completed with 0 reported problems.

### Remaining limitations

- axe-core checks automated WCAG A/AA rules; they do not replace keyboard-only testing, screen-reader testing, human contrast/reading-order review or a full manual accessibility assessment.
- The mobile header navigation is horizontally scrollable. A clearer cue that additional tabs are available remains a design consideration, not a confirmed overflow defect.
- Practise's featured activity may also appear in its full category catalogue. This is a deliberate featured entry point plus complete catalogue, but the perceived repetition remains an owner decision.
- These checks use a local build of the current development worktree. They do not verify the hosted Cloudflare preview or production deployment.

## Broader design observations

### Preserve

- The dark technical palette and cyan as the primary interaction colour.
- The compact mono eyebrow labels for metadata, status and technical context.
- The card hierarchy: image/illustration first, then category, title, concise description and a clear action.
- The use of live diagrams and SVG for teaching. Photographs should provide context, not replace interactive technical diagrams.
- The distinct visual treatment of terminals, labs, learning paths and hands-on BUILD experiences, provided they continue to share the same underlying design tokens.

### Review in the next visual pass

1. **Image system:** review every home, Learn, Practise, career, path and BUILD card at its actual rendered size. Check subject relevance, crop, contrast, focal point and consistency. Do not replace images simply to make every card photographic; drawn scenes are appropriate when they teach the concept more clearly.
2. **Image reuse:** establish where reuse is intentional (a topic image appearing in a lesson and its related path) versus accidental (two different career destinations sharing the same hero image). Avoid a blanket rule that every image must be unique.
3. **Card rhythm:** compare card heights, image aspect ratios, text density and CTA alignment across the home page and section landing pages. The odd final role/BUILD card is now centred; keep checking this when card counts change.
4. **Vertical rhythm:** inspect the gap between page title, introductory copy, filters, cards and section transitions. The supplied screenshots show a clear hierarchy, but only a rendered pass can identify inconsistent spacing across routes.
5. **Interactive states:** inspect hover, focus, active, selected, disabled, completed and empty states. The Network Builder first-step highlight is a targeted improvement, not a site-wide interaction audit.
6. **Responsive layouts:** inspect 390px, tablet widths around 700–800px, and desktop. Check card grids, navigation, long titles, toolbars, terminal panels, SVG labels and horizontal overflow.
7. **Light theme:** compare contrast and imagery against the dark theme. The Network Builder intentionally uses its own dark canvas; verify that surrounding controls remain clear in both themes.
8. **Motion:** keep animation purposeful, brief and disabled/reduced when the user requests reduced motion.

## Limits and remaining verification

- The connected browser extension was unavailable in this session, so I used the local development build and installed Chrome rather than the hosted preview.
- The supplied screenshots and local rendered checks provide direct visual evidence for Today, BUILD, the Network Engineer path and the Network Builder first-run flow. The route coverage is targeted, not a full visual sign-off for every page.
- A full aesthetic sign-off still requires a populated live-data review of News and CVE Radar, a route-by-route pass beyond the representative sample, and a deliberate review of keyboard/focus states and interactive states. The mobile navigation scroll cue also deserves a separate design decision.
- No production files, production deployment, DNS or Cloudflare configuration were changed.
