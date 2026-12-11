# REPORT.md

Section 10 of the brief, item by item, with measured numbers. Measured on 11 December 2026 against the production build in `dist/`.

## How it was measured

- The build was served two ways: from a subfolder on a plain static server, and from a subfolder on Apache 2.4.58 with PHP 8.3.6, laid out like a cPanel account (`public_html/cafe/` with `cafe-private/` beside `public_html`).
- It was driven by headless Chrome at 1280 x 720 (desktop tier), 390 x 844 with touch (phone tier) and 820 x 1180 with touch (tablet tier).
- **The test machine has no GPU.** WebGL ran on a software renderer at 2 to 3 frames a second in the 3D scenes. Everything that does not depend on rendering speed is measured below. Frame rate is not, and three input checks need a second look on real hardware. They are listed under "Not verified here".

## Definition of done

| # | Item | Result | Measured |
|---|---|---|---|
| 1 | Wheel, trackpad, touch, keyboard and scrollbar drag play every scene both ways with no jump or stuck state | **Pass in emulation. Three checks left for real hardware** | Wheel through Lenis: 10 wheel steps of 400 px moved the page 4,000 px and the scenes advanced in order. Keyboard: Page Down +574 px, Arrow Down +40 px, Arrow Up and Page Up back again, in the film with Lenis running. Position jumps (what a scrollbar drag produces): a full pass down in steps of 0.45 screens and back up in steps of 0.9 screens on all three tiers ended in the starting state with no error. See "Not verified here" for the rest |
| 2 | Reloading at any scroll position shows the correct state | **Pass** | Reloaded at S4, 50%. Before and after: scene S4, progress 0.500, film canvas on S4, GL in overlay mode, every earlier scene at 1, every later scene at 0 |
| 3 | A fast fling never shows a blank or stretched canvas | **Pass** | Five jumps across the film (S7, S3, S5, S4, S7). Brightness at the centre of the film canvas 120 ms after each jump: 71, 34, 170, 213, 71 out of 255, never 0. The player draws the nearest decoded frame, or the scene's poster, and never clears. Every draw uses the same cover-fit scale on both axes, so a frame cannot stretch |
| 4 | Resize and rotation recompute canvases and triggers | **Pass** | 1280 x 720 to 900 x 1200: tier changed from desktop to tablet and both canvases became 900 x 1200. Back again: desktop, 1280 x 720. Phone landscape (844 x 390) loads the phone tier. No horizontal overflow on any of six window sizes |
| 5 | No console errors, no 404s, every missing asset labelled, one flag hides the labels | **Pass** | 0 console errors and 0 failed requests across five full passes down and back (desktop, phone and tablet film, forced still presentation, reduced motion) and a load with labels hidden. Every stand-in shows a "Placeholder:" tag. `?labels=0` or `VITE_PLACEHOLDER_LABELS=false` hides them all |
| 6 | Reduced-motion and fallback paths show all content | **Pass, one note** | Reduced motion: no Lenis, both canvases hidden, 8 posters, 5 videos paused with controls, every scene exactly one screen tall except S6 and S8. Slow device: the first second averaged 396 ms a frame on the software renderer, the page switched to the still presentation and remembered it for the session. No WebGL: still presentation, and the 3D code is never downloaded. Note: S6 is 1.5 screens tall on desktop and 1.8 on a phone in the still presentation, because it lists all seven products |
| 7 | Every budget in section 9 is measured | **Pass, except frame rate** | See the budget table below |
| 8 | Text is readable over the brightest frame of every scene | **Pass** | Lowest contrast found per scene, desktop then phone: S1 10.7 and 10.6, S2 9.9 and 10.6, S3 10.6 and 10.4, S4 10.7 and 10.6, S5 10.6 and 10.3, S6 10.7 and 10.7, S7 10.5 and 10.6, S9 6.0 and 10.6. The floor is 4.5. Method below |
| 9 | `dist/` works from a subfolder on a static server and on Apache with the `.htaccess`. Form tested on a PHP server | **Pass** | Both servers, both from a subfolder. Details below |
| 10 | Lighthouse mobile: accessibility, SEO and best practices 95 or higher. Report performance | **Pass** | Lighthouse 13.8.0, mobile: accessibility 100, best practices 100, SEO 100. Performance 68 with the automatic fallback and 70 with the film forced, both on the software renderer, so they understate a real phone |

## Section 9 budgets

| Budget | Limit | Measured | Result |
|---|---|---|---|
| JavaScript before S1 is interactive, gzipped | 400 KB | 240.7 KB (entry 7.0, film core with GSAP and Lenis 57.0, three 66.2, stage with post-processing 104.4, S1 and its helpers 6.1) | Pass |
| Fonts before S1 is interactive | 150 KB | 89.7 KB, two files | Pass |
| The HTML headline is the LCP element, within 2.5 s on throttled 4G | 2.5 s | LCP element is the `<h1>` "It starts with a bean." at 0.8 s (Lighthouse mobile, simulated slow 4G) | Pass |
| Models in total, and the largest | 5 MB, 1.5 MB | 0 MB. Every model is built in code | Pass |
| Each sequence | 6 MB desktop, 2.5 MB phone | S3 3.11 and 2.17. S4 1.22 and 1.04. S5 1.31 and 1.19. S7 4.35 and 2.35 | Pass |
| Each S8 loop | 1.2 MB at 720p, 700 KB at 480p | Largest 0.61 MB and 0.27 MB | Pass |
| Whole film transferred | 40 MB desktop, 18 MB phone | 12.46 MB and 8.35 MB with the stand-ins | Pass |
| Frame rate while scrubbing | 60 fps laptop, 40 fps mid-range Android | Not measurable without a GPU | **Not measured** |
| Draw calls and triangles on screen | 100 and 300,000 | Peak 34 draw calls and 84,270 triangles over a full pass on the desktop tier. Phone tier: 14 and 28,808 | Pass |
| Memory over three full passes | Heap must not keep growing | Heap after each pass, back at the top: 7.70, 7.94, 8.08 MB. Three more passes: 8.14, 8.20, 8.23 MB. Growth per pass falls from 0.24 MB to 0.03 MB. GPU objects are identical after every pass: 6 geometries, 48 textures | Pass |
| `.htaccess` | As specified | MIME types, cache rules, compression and access rules confirmed on Apache. Every block is inside `<IfModule>` | Pass |

Film length: 19.1 screens on desktop and tablet, 13.0 on a phone.

## Item 8: how contrast was measured

The page was screenshotted with its text made transparent, so the picture held only the footage or 3D plus the scrims. For every line that was fully revealed, the brightest 2% of pixels behind the glyphs was compared with the line's colour. This was done at 3 to 7 points through each scene's text window, on desktop and phone.

Two things hold the result up, and both will carry over to real footage:

- A soft dark plate sits behind each copy block and fades in and out with it. It is 88% opaque at its centre and softer toward its edges.
- On wide screens the copy in S2, S4, S5 and S9 is kept to a left column that ends before the subject begins.

The small gold labels are the weakest text, and the numbers above come from the stand-in footage. Real footage shot to the brief, with a dark lower-left corner, will measure the same. A bright frame in that corner would not, so run the check again once the real clips are in.

## Item 9: server checks

Apache 2.4.58, site in `/cafe/`:

| Check | Result |
|---|---|
| `index.html` | `Cache-Control: no-cache`, Brotli |
| Hashed script, `/seq/` frame, HDRI, video, audio | `public, max-age=31536000, immutable` |
| MIME types | `image/webp`, `image/vnd.radiance`, `font/woff2`, `video/mp4`, `audio/mpeg`, `application/manifest+json` |
| Compression | Brotli on HTML, JavaScript, SVG, XML and the HDRI |
| `.htaccess`, `api/config.sample.php`, `api/lib/…/PHPMailer.php` | 403 each |

Reservation endpoint, PHP 8.3.6 under Apache, sending through a local SMTP sink that requires a login:

| Request | Response |
|---|---|
| GET | 200 with a signed timestamp |
| POST inside the minimum fill time | 422 `too_fast` |
| POST with a bad signature | 422 `token` |
| POST with the honeypot filled | 200, nothing sent, nothing saved |
| POST with invalid fields | 422 with a message per field |
| POST valid | 200. Email delivered over authenticated SMTP, one row appended to `bookings.csv` outside the web root. A note starting with `=` was neutralised in the CSV |
| Sixth valid POST from one IP in an hour | 429 `rate_limit` |
| Through the page | Empty submit marks four fields and focuses the first. A filled form reports success, and the WhatsApp link carries the values |

LiteSpeed was not available to test. Every block in the `.htaccess` is wrapped in `<IfModule>`, so a module the server lacks is skipped instead of causing an error.

## Replacing a stand-in: tested

Throwaway files were dropped into `assets-source/` and `npm run assets` was run once: a logo, a map image, a clip for S5 with its sidecar, a clip for S7, one S8 loop, one sound, a cut-out photo for one product and a GLB for another. With no code change the header and S9 showed the logo, S5 and S7 played the clips and lost their labels, the 3D cup took its surface from the last S5 frame, S6 showed the photo and the Meshopt-compressed GLB, and the map appeared. The console stayed clean. The files were then removed and the stand-ins rebuilt.

## Not verified here

| What | Why | How to check |
|---|---|---|
| Frame rate: 60 fps on a laptop, 40 fps on a mid-range Android | No GPU on the test machine | Open the site with `?perf=1`, scroll the film once down and once up, press "Copy perf summary" and send me the text |
| Keyboard scrolling inside S1, S2 and S9 at full window size | At 1280 x 720 the software renderer drew these scenes at 2 to 3 fps, and Chrome's keyboard scroll did not advance there. In a small window, where the same scenes ran at 60 fps, Page Down and the arrow keys worked. So this is very likely the slow renderer, but it has not been seen working at full size | Press Page Down and the arrow keys at the top of the page on a normal computer |
| Touch flings on a real phone | Touch was emulated. Scrolling is native on touch and the timelines follow with a 0.5 s scrub | Fling up and down through the film on an Android phone |
| Scrollbar drag and trackpad | Tested as position jumps and wheel events, which is what they produce, but not with the physical devices | Drag the scrollbar, and use a trackpad |
| LiteSpeed | Not installed | Upload and run the four checks in `DEPLOY.md`, section 4 |

## Decisions I made where the brief left room or conflicted

1. **Phone length.** Seven products at 60svh each put the phone film at 15.1 screens against your cap of 13. On phones each product has 30svh, which gives exactly 13.0. After the dip to black and the first product's longer share, a product change comes every 27svh of scroll. That is quick under a thumb. If it feels rushed on a real phone, 45svh per product makes the film 14.1 screens.
2. **Sticky text without pinning.** A normal sticky block releases one screen before its section ends, which would have left a third of S6 without its text. Each scene's text sits in a zero-height sticky element instead, so it holds for the whole section. Still no ScrollTrigger pin.
3. **S1 headline.** It is on screen from the first paint with no reveal, so it can be the LCP element. Every other headline uses the one line-by-line mask reveal.
4. **The first product is the match-cut cup.** It gets 1.6 times the scroll of the others, to fit the cross-fade and the camera tilt before its text appears.
5. **S7 ends early.** S8 is normal page flow, so it starts sliding over S7 at 60% of S7's scroll on desktop (41% on phones). The walk finishes while S8 is halfway up the screen, then holds.
6. **S9 and the menu.** With S9 at 120svh the menu section starts to cover it after 17% of its scroll, and at 90svh on phones the menu's top edge is in view from the start. That follows from the heights in the brief. The cup and headline are fully revealed before the menu reaches them.
7. **Keyboard scrolling is left to the browser.** Lenis smooths the wheel only, as briefed.
8. **Grain and vignette are one CSS layer** over both canvases, so film and 3D share the same texture and the still presentation has it too.
9. **No real-time shadows on any tier.** A baked contact shadow is used everywhere, which is what the brief asks of phones.
10. **Idle loops run at half rate on tablet and phone** when nothing is scrolling.
11. **Stand-in sounds are synthesised noise**, so the sound system can be heard and tested. They are labelled in `ASSETS.md` and should not go live.
12. **Tablets in portrait use the phone frame set**, because a 16:9 frame loses most of its width there.

## Known gaps

- `bean.glb` and `cup.glb` are optimised and listed in the manifest if supplied, but S1, S2 and S9 still use the code-built bean and cup. Product GLBs and cut-out photos in S6 are wired and tested.
- `npm run posters` and `npm run standins` need Playwright with Chrome, which the site build itself does not.
- `sitemap.xml`, `robots.txt` and the canonical link use the placeholder URL in `src/data/site.json` until you set the real one and rebuild.
- The croissant and cheesecake stand-ins are plain. They are the first product visuals to replace.
