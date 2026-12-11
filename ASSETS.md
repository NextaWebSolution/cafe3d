# ASSETS.md

Asset register for the [BRAND NAME] scroll film.

**Last inspection: 11 December 2026, end of Phase 7.** No asset has been supplied by the cafe yet. Every scene runs on a labelled stand-in, and the site builds and passes its checks in that state.

## Status key

| Status | Meaning |
|---|---|
| HAVE | Final. In the project now. No action from you. |
| PLACEHOLDER | A working stand-in that is in the project now. The scene is complete with it. Replace it before launch, or keep it where noted. |
| MISSING | Only you can supply it. The stand-in named in the same row is on screen until then. |

Still to come from you: 24 files (4 sequence clips, 5 loops, 7 product visuals, 6 sounds, 1 logo, 1 map image) and the text content in section 5.

## 1. Replacing a stand-in

1. Put the real file at its **Source path**, with the exact file name.
2. Run `npm run assets`.
3. The script writes web-ready files to the **Target path**, updates `src/data/assets.manifest.json` and builds the site. The scene loads the real asset and its on-screen label goes away. No code change.

Every stand-in carries an on-screen tag, "Placeholder: <asset>". One flag hides all tags: build with `VITE_PLACEHOLDER_LABELS=false`, or open the page with `?labels=0`.

## 2. Source folder layout

```
assets-source/
  logo.svg
  map.png
  footage/   s3-roast.mp4  s4-espresso.mp4  s5-latte-art.mp4  s7-walkthrough.mp4
             s7-walkthrough-mobile.mp4 (optional)
  loops/     s8-barista.mp4  s8-serve.mp4  s8-friends.mp4  s8-dessert.mp4  s8-room.mp4
  products/  cappuccino.png  espresso.png  caramel-macchiato.png  cold-coffee.png
             mocha.png  butter-croissant.png  baked-cheesecake.png
  models/    bean.glb  cup.glb  product-<slug>.glb
  hdri/      studio.hdr                                   (in the project)
  stills/    the stand-ins currently in use                (in the project)
  sfx/       ambience.wav  beans-fall.wav  roast.wav  extraction.wav
             milk-pour.wav  cup-on-wood.wav
```

A clip may have a sidecar file with the same name and `.json`, holding trim points and framing data. The briefs in section 4 list the keys each clip uses.

## 3. Register by scene

Source paths are inside `assets-source/`. Target paths are inside `public/`.

### S1 The dark opening and S2 The bean journey (real-time 3D)

| Asset | Status | What is on screen now | Source path | Target path |
|---|---|---|---|---|
| Logo | MISSING | Brand name set as a wordmark in Fraunces | `logo.svg` | `img/logo.svg` |
| Hero bean and instanced beans | PLACEHOLDER | Built in code: deformed ellipsoid with a centre crease, 5,000 triangles for the hero and 400 for each instance. Good enough to keep if you like it | `models/bean.glb` (optional) | `models/bean.glb` |
| Bean normal map, dust sprite, noise | HAVE | Generated in code at load. No file | none | none |
| Studio HDRI, environment light only | HAVE | Poly Haven "Studio Small 08", CC0 | `hdri/studio.hdr` | `hdri/studio.hdr` (512 px, 0.39 MB), `hdri/studio-m.hdr` (256 px, 0.10 MB) |
| Light cone, smoke, grain, vignette | HAVE | Shaders and CSS. No file | none | none |

### S3 The roast (film sequence)

| Asset | Status | What is on screen now | Source path | Target path |
|---|---|---|---|---|
| Roast clip | MISSING | The animated stand-in below, 120 frames | `footage/s3-roast.mp4` | `seq/s3-roast/` |
| Animated stand-in | PLACEHOLDER | A drum with tumbling beans, rendered from this project's own 3D code | `stills/s3-roast-standin.mp4` | used by the script only |
| Embers, heat haze | HAVE | Shader. No file | none | none |

### S4 The perfect espresso (film sequence)

| Asset | Status | What is on screen now | Source path | Target path |
|---|---|---|---|---|
| Espresso clip | MISSING | The animated stand-in below, 150 frames | `footage/s4-espresso.mp4` | `seq/s4-espresso/` |
| Animated stand-in | PLACEHOLDER | Group head, two streams and a filling cup, rendered from this project's own 3D code | `stills/s4-espresso-standin.mp4` | used by the script only |
| Steam, gold light wipe | HAVE | Shader. No file | none | none |

### S5 Latte art (film sequence)

| Asset | Status | What is on screen now | Source path | Target path |
|---|---|---|---|---|
| Latte-art clip | MISSING | The animated stand-in below, 120 frames | `footage/s5-latte-art.mp4` | `seq/s5-latte/` |
| Animated stand-in | PLACEHOLDER | Top-down cup with a rosetta forming, rendered from this project's own 3D code | `stills/s5-latte-art-standin.mp4` | used by the script only |
| Match-cut data: cup centre, rim radius, handle angle in the last frame | MISSING | Defaults that fit the stand-in: centre of frame, rim 40% of frame height, handle to the right | `footage/s5-latte-art.json` | written into the manifest |
| Cup-top texture for the 3D cup | MISSING | A rosetta drawn in code, the same one the stand-in clip ends on. With the real clip and its sidecar, the script crops this from the last frame | derived from the clip | `tex/latte-top.webp` |

### S6 The signature collection (real-time 3D and DOM)

One visual per product. A GLB wins if present, otherwise the cut-out photo, otherwise the stand-in.

| Asset | Status | What is on screen now | Source path | Target path |
|---|---|---|---|---|
| Cappuccino | MISSING | Code-built cup with the rosetta. It is also the cup of the S5 match cut | `products/cappuccino.png` or `models/product-cappuccino.glb` | `img/products/` or `models/` |
| Espresso | MISSING | Code-built small cup with crema | `products/espresso.png` or GLB | as above |
| Caramel Macchiato | MISSING | Code-built glass with layered drink | `products/caramel-macchiato.png` or GLB | as above |
| Cold Coffee | MISSING | Code-built tall glass | `products/cold-coffee.png` or GLB | as above |
| Mocha | MISSING | Code-built cup with a dark top | `products/mocha.png` or GLB | as above |
| Butter Croissant | MISSING | Code-built croissant on a plate. The weakest stand-in: replace first | `products/butter-croissant.png` or GLB | as above |
| Baked Cheesecake | MISSING | Code-built wedge on a plate. Replace early | `products/baked-cheesecake.png` or GLB | as above |
| 3D cup and saucer | PLACEHOLDER | Built in code from LatheGeometry | `models/cup.glb` (optional) | `models/cup.glb` |
| Contact shadow | HAVE | Generated in code. Used on every tier, so no device needs real-time shadows | none | none |
| Product names | HAVE | From the brief | none | `src/data/menu.json` |
| Product descriptions and prices | MISSING | Draft one-liners marked `"draft": true`. Prices are blank and not rendered | none | `src/data/menu.json` |

### S7 The cafe reveal (film sequence)

| Asset | Status | What is on screen now | Source path | Target path |
|---|---|---|---|---|
| Walk-through clip | MISSING | The still below with a slow push, 90 frames | `footage/s7-walkthrough.mp4` | `seq/s7-cafe/` |
| Vertical take for phones | MISSING, optional | Centred 4:5 crop of the main clip | `footage/s7-walkthrough-mobile.mp4` | `seq/s7-cafe/mobile/` |
| Stand-in still | PLACEHOLDER | CC0 photo of a cafe interior by Drew Coffman. It is not your cafe, so it must not go live | `stills/s7-walkthrough.jpg` | used by the script only |

### S8 The human experience (ordinary video)

Each stand-in is a still with a slow push that eases out and back, encoded as a 4 second loop.

| Asset | Status | What is on screen now | Source path | Target path |
|---|---|---|---|---|
| Barista loop | MISSING | CC0 photo by Nathan Dumlao, cropped to the machine | `loops/s8-barista.mp4` | `video/s8-barista-720.mp4`, `-480.mp4`, `-poster.webp` |
| Serve loop | MISSING | CC BY 2.0 photo by Shixart1985, cropped | `loops/s8-serve.mp4` | `video/s8-serve-*` |
| Friends loop | MISSING | CC0 photo by Luke Chesser, cropped. No friends in it: the search for an open-licence photo of people came back empty | `loops/s8-friends.mp4` | `video/s8-friends-*` |
| Dessert loop | MISSING | The code-built cheesecake, rendered | `loops/s8-dessert.mp4` | `video/s8-dessert-*` |
| Room loop | MISSING | The S7 interior photo | `loops/s8-room.mp4` | `video/s8-room-*` |
| Stand-in stills, five | PLACEHOLDER | As listed above | `stills/s8-*.jpg` | used by the script only |

### S9 Final brand reveal (real-time 3D)

Uses the cup, the beans, the HDRI and the logo already listed. No new asset.

### After the film and shared

| Asset | Status | What is in the project now | Source path | Target path |
|---|---|---|---|---|
| Fraunces, display serif, OFL 1.1 | HAVE | Variable, Latin, weight and optical-size axes, 67 KB | npm package | `dist/assets/` |
| Manrope, UI and body, OFL 1.1 | HAVE | Variable, Latin, 25 KB | npm package | `dist/assets/` |
| SVG icons: sound on, sound off, arrow, pin, clock | HAVE | Five, drawn for the project, inlined | none | none |
| Still posters for S1, S2, S6, S9 | HAVE | Captured from the live scenes by `npm run posters`. Capture again if a scene's models change | derived | `posters/` |
| Still frames for S3, S4, S5, S7 | PLACEHOLDER | Taken from each sequence by `make-frames`. Final when the footage is | derived | `seq/<scene>/still.webp` |
| Static map image | MISSING | A palette-toned card with the address | `map.png`, 1600 x 900 | `img/map.webp` |
| Open Graph image, 1200 x 630 | PLACEHOLDER | Captured from S4 with its headline. Capture again once S4 and the brand are final | derived | `og.jpg` |
| Favicon set and web manifest | PLACEHOLDER | A neutral bean mark in the palette. Rebuilt from `logo.svg` when supplied | derived | `favicon.svg`, `favicon-32.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `site.webmanifest` |
| Ambience loop and five cues | MISSING | Stand-ins synthesised from filtered noise, so the sound system can be heard working. They are not pleasant: replace all six before launch | `sfx/<name>.wav` | `sfx/<name>.mp3` |

Sound files are requested only after the first unmute, and only those listed in the manifest, so a missing sound never causes a 404. To ship with no sound until the real files exist, run `node scripts/make-sfx.mjs --no-standins` and build: the header toggle then hides itself.

## 4. Asset briefs for MISSING files

### 4.1 Rules for all four sequence clips

| Item | Requirement |
|---|---|
| Resolution | 3840 x 2160 preferred, 1920 x 1080 minimum. 16:9 landscape |
| Frame rate | 50 or 60 fps preferred, 25 or 30 accepted |
| Format | MP4 or MOV, H.264 or H.265 at 50 Mbit/s or more, or ProRes. No burnt-in text or logos |
| Take | One continuous take. No cuts, no speed ramps |
| Motion | Slow, steady and in one direction only. Scrolling back plays the clip in reverse, so a move that goes out and returns looks wrong |
| Shutter | 1/100 s or faster. Each frame is seen as a still while scrubbing, and motion blur reads as smear |
| Camera settings | Exposure, white balance and focus locked for the whole take. Neutral or flat picture profile. The script applies one shared grade to every clip |
| Lighting | Low-key. Warm key from upper left as the camera sees it, cooler rim from behind, background falling to black. Protect highlights on crema, milk and steel |
| Phone safe area | The phone set is a centred 4:5 crop, and tall phones crop the sides again. Keep the subject inside the central quarter of the frame width. Nothing outside the central 45% of the width ever shows on a phone |
| Detail and budget | Each scene has 6 MB for the desktop set and 2.5 MB for the phone set. A dark background costs almost nothing. A busy, evenly lit frame forces the script to lower quality. The low-key look is also what keeps the picture sharp |
| Speed | The script samples frames evenly between the in and out points, so real-time speed does not matter. Smoothness does |
| Sidecar | Optional `<clip name>.json` with `in` and `out` in seconds, and `center` as `[x, y]` fractions of the frame to move the crop. Extra keys are listed per clip |

### 4.2 `s3-roast.mp4`

| Item | Brief |
|---|---|
| Shot | The front of a drum roaster with beans tumbling behind the sight glass or in the open drum mouth |
| Camera move | Slow straight push-in on a slider or gimbal, 40 to 60 cm of travel, lens axis on the drum centre, horizon level |
| Duration | 8 to 10 s usable, sampled to 120 frames |
| Lighting | Warm light on and around the drum, a cool edge on the drum body, room dark |
| Note | Smoke covers the first and last 10% of the scene, so the very start and end of the take are forgiving. The headline sits lower left: keep that corner dark |
| Source path | `assets-source/footage/s3-roast.mp4` |
| Target path | `public/seq/s3-roast/` |

### 4.3 `s4-espresso.mp4` (the hero shot)

| Item | Brief |
|---|---|
| Shot | Group head and portafilter spouts above one cup, black background (black cloth behind the machine) |
| Camera move | None. Tripod, locked off. The push-in is added digitally so the cup centre cannot drift |
| Framing | Cup centre exactly on the frame centre. Cup about 14% of the frame width and the saucer no more than 22%, so both survive the phone crop. Group head visible above. The stand-in clip shows this framing |
| Action | Empty cup held still for 2 s. Extraction starts, the stream thickens, crema forms, the stream stops. Hold 2 s on the full cup. Nothing else moves |
| Duration | The full real extraction, about 30 to 35 s, sampled to 150 frames |
| Lighting | A rim or backlight through the stream so it glows, warm key from upper left on the cup, everything else black. The left third of the frame must stay dark: the headline sits there |
| Sidecar keys | `extractStart`, `extractEnd` in seconds. The script retimes so extraction fills scroll progress 0.15 to 0.8 |
| Cup | The same cup and saucer as S5 and the product photos |
| Source path | `assets-source/footage/s4-espresso.mp4` |
| Target path | `public/seq/s4-espresso/` |

### 4.4 `s5-latte-art.mp4`

| Item | Brief |
|---|---|
| Shot | Top-down macro of one cup on a black or very dark matt surface. Milk pours, a rosetta forms |
| Camera move | None. Overhead rig, lens axis exactly vertical, locked off. The 1.0 to 1.15 zoom is added in the draw code |
| Framing | Cup rim centred. Rim diameter 40% of the frame height, so the whole rim stays visible on a tall phone. Shoot 4K so the desktop set can be cropped tighter with `desktopZoom` |
| Action | Cup with espresso held still for 1 s. The pour starts, the rosetta forms, pitcher and hand leave the frame. Hold 2 s perfectly still |
| Last frame | Cup and saucer only, no hand, no pitcher. This frame cross-fades to the 3D cup, which appears at the same size and position |
| Duration | 8 to 12 s, sampled to 120 frames |
| Lighting | Soft warm key from upper left, no hard reflection of the rig in the milk, surface falling to black |
| Sidecar keys | `cupCenter` as `[x, y]` and `rimRadius` as a fraction of the frame height, both measured on the last frame. `handleAngle` in degrees, 0 when the handle points right. `desktopZoom` for the tighter desktop crop |
| Source path | `assets-source/footage/s5-latte-art.mp4` |
| Target path | `public/seq/s5-latte/`, and `public/tex/latte-top.webp` cropped from the last frame |

### 4.5 `s7-walkthrough.mp4`

| Item | Brief |
|---|---|
| Shot | One continuous walk from the entrance, past the espresso counter, to the window seats |
| Camera move | Gimbal, forward only, constant slow walking pace, lens height about 1.4 m, 16 to 24 mm full-frame equivalent, horizon level, no pan faster than about 10 degrees per second. Settle and hold 2 s at the window seats |
| Duration | 15 to 25 s, sampled to 150 frames |
| Lighting | Interior lights on and warm. Shoot at dusk so the windows give the cool rim and the room stays low-key. Shutter matched to mains frequency to avoid flicker |
| Budget note | An interior is the most detailed shot in the film. The stand-in photo needed quality 28 and softening to fit 90 frames in 6 MB. A darker room will hold far more detail |
| People | Empty room or staff only. Written consent from anyone recognisable |
| Phone option | `s7-walkthrough-mobile.mp4`, a 9:16 take of the same path. Used for the phone set when present |
| Timing | The S8 block starts to slide over this scene at 60% of its scroll on desktop and 41% on phones. The script has the walk finish while S8 is halfway up the screen |
| Source path | `assets-source/footage/s7-walkthrough.mp4` |
| Target path | `public/seq/s7-cafe/` |

### 4.6 The five S8 loops

Common to all five: 3 to 5 s, tripod or a very slow slide, an action that can repeat without a visible jump, 1920 x 1080 or larger at 25 or 30 fps, shallow depth of field, the same warm key and cool rim as the film, subject centred because tiles crop, no sound needed, written consent from anyone recognisable. The script outputs 720p at 1.2 MB or less and 480p at 700 KB or less, plus a poster.

| File | Tile shape | Shot |
|---|---|---|
| `loops/s8-barista.mp4` | 4:5 | Barista at work, waist-up or hands: tamping or steaming milk |
| `loops/s8-serve.mp4` | 1:1 | A cup set down on a wooden table, close, the hand leaves |
| `loops/s8-friends.mp4` | 1:1 | Two or three people talking at a window seat, shot from the side or behind, soft focus |
| `loops/s8-dessert.mp4` | 4:5 | Close-up of the cheesecake, a slow slide or a fork cut |
| `loops/s8-room.mp4` | 3:2 | Wide view of the room with a slow slide |

Target path for all: `public/video/`.

### 4.7 Product visuals, seven

Supply one of these per product. Slugs: `cappuccino`, `espresso`, `caramel-macchiato`, `cold-coffee`, `mocha`, `butter-croissant`, `baked-cheesecake`.

| Option | Requirement |
|---|---|
| Cut-out photo | PNG with a transparent background, 2400 px or more on the long side. Same camera height, angle (about 20 degrees above the table) and lens for all seven. Key light from upper left. No props, no cast shadow; the contact shadow is added in 3D. Path: `assets-source/products/<slug>.png` |
| GLB model | Real-world proportions, origin at the centre of the base, PBR metal-roughness, 40k triangles or fewer, about 0.5 MB after optimisation. Path: `assets-source/models/product-<slug>.glb` |

If the cappuccino is supplied as a photo or GLB, the S5 match cut becomes a plain cross-fade, because the 3D cup it was matched to is gone.

### 4.8 Optional models

| File | Requirement |
|---|---|
| `models/bean.glb` | Two meshes named `bean_hero` (8k triangles or fewer) and `bean_lod` (about 600 triangles). One material |
| `models/cup.glb` | Nodes named `cup`, `saucer` and `liquid` (the flat top surface). 30k triangles or fewer. Textures 2048 px or smaller |

`npm run assets` optimises every GLB with glTF Transform (Meshopt geometry, WebP textures, 2048 px, and a 1024 px phone set) and reports its size. All models together must stay under 5 MB, the largest under 1.5 MB.

The product GLB path is wired into S6. Swapping the code-built bean and cup for `bean.glb` and `cup.glb` in S1, S2 and S9 is not wired yet: the files are optimised and listed in the manifest, and the scenes still use the code-built versions.

### 4.9 Logo

`assets-source/logo.svg`: one colour, text converted to outlines, tight viewBox, horizontal lockup. It replaces the wordmark in the header, S9 and the footer, and the icon set is rebuilt from it.

### 4.10 Sound, six files

WAV, 44.1 or 48 kHz, 16 or 24 bit, no clipping. The script trims silence, sets loudness and encodes MP3.

| File | Content | Length | Plays at |
|---|---|---|---|
| `sfx/ambience.wav` | Quiet cafe room tone. No music, no recognisable speech. Must loop without a click | 30 to 60 s | Whenever sound is on |
| `sfx/beans-fall.wav` | Beans pouring onto metal or wood | 1 to 3 s | S2 at 86% |
| `sfx/roast.wav` | Drum rumble with light crackle | 2 to 4 s | S3 at 12% |
| `sfx/extraction.wav` | Pump start and pour | 2 to 4 s | S4 at 16% |
| `sfx/milk-pour.wav` | Milk pour, soft | 1 to 3 s | S5 at 10% |
| `sfx/cup-on-wood.wav` | Ceramic cup set on a wooden table | under 1 s | S6 at 6% |

## 5. Text content still needed

All of it lives in two files: `src/data/site.json` and `src/data/menu.json`.

| Item | Used in |
|---|---|
| Brand name, and the logo decision (SVG file or wordmark) | Header, S9, footer, title, JSON-LD, web manifest |
| Address, opening hours, phone | `#visit`, JSON-LD |
| WhatsApp number with country code | The "Reserve on WhatsApp" link |
| Reservation email, SMTP host, port and user | `cafe-private/config.php` on the server only. Enter the password there yourself |
| Google Maps URL, Instagram URL | `#visit`, footer |
| Currency, and for each of the seven items a one-line description and a price | S6, `#menu`, JSON-LD |
| Final site URL | Canonical link, `sitemap.xml`, `robots.txt`, Open Graph |

Until a value is set, its bracketed token from the brief is shown as plain text and no broken link is rendered.

## 6. Licences

- CC0 and CC BY are accepted. Non-commercial licences are not.
- Every model, texture, HDRI, clip, still and sound has a row in `CREDITS.md` with source URL, author and licence.
- For any file you supply that came from a library, send those three details with it.

## 7. Transfer budget, measured with the stand-ins

Real footage will sit closer to the caps. `make-frames` holds each scene inside its budget whatever the clip.

| | Desktop, cap 40 MB | Phone, cap 18 MB |
|---|---|---|
| Sequences, four | 9.99 | 6.75 |
| Sequence posters | 0.08 | 0.05 |
| S8 loops and posters | 1.21 | 0.67 |
| Models | 0.00 | 0.00 |
| HDRI | 0.39 | 0.10 |
| Audio, only after unmute | 0.41 | 0.41 |
| JavaScript and CSS (gzipped), fonts, HTML | 0.38 | 0.38 |
| **Total, MB** | **12.46** | **8.35** |

With real footage at the full caps (24 MB desktop, 10 MB phone for sequences; 6 MB and 3.5 MB for loops) and 5 MB of models, the totals come to about 36.6 MB and 16.0 MB.
