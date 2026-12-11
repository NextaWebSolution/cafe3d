# CREDITS.md

Every model, texture, HDRI, clip, still and sound in the project, with its source, author and licence. Licences of third-party photos are as recorded on Wikimedia Commons on 11 December 2026.

## Final assets

| Asset | File in the project | Source | Author | Licence |
|---|---|---|---|---|
| Fraunces, display serif | `dist/assets/fraunces-latin-opsz-normal-*.woff2` (from npm `@fontsource-variable/fraunces` 5.3.1) | https://github.com/undercasetype/Fraunces | Undercase Type and the Fraunces Project Authors | SIL Open Font License 1.1 |
| Manrope, UI and body | `dist/assets/manrope-latin-wght-normal-*.woff2` (from npm `@fontsource-variable/manrope` 5.3.2) | https://github.com/sharanda/manrope | Mikhail Sharanda | SIL Open Font License 1.1 |
| Studio HDRI "Studio Small 08" | `assets-source/hdri/studio.hdr`, `public/hdri/studio.hdr`, `public/hdri/studio-m.hdr` (downsized) | https://polyhaven.com/a/studio_small_08 | Sergej Majboroda | CC0 1.0 |
| Five SVG icons | inline in `index.html` | Drawn for this project | Project | Project-owned |
| Bean normal map, dust sprite, contact shadow, liquid surfaces | generated at load by `src/gl/textures.js` | Made in code for this project | Project | Project-owned |
| Posters for S1, S2, S6, S9 and `og.jpg` | `public/posters/`, `public/og.jpg` | Captured from this site's own scenes by `scripts/make-posters.mjs` | Project | Project-owned |

## Stand-ins (replace before launch)

| Asset | File in the project | Source | Author | Licence |
|---|---|---|---|---|
| S7 stand-in still, and the S8 "room" loop | `assets-source/stills/s7-walkthrough.jpg`, `assets-source/stills/s8-room.jpg` | https://commons.wikimedia.org/wiki/File:Empty_coffee_shop_interior_with_wooden_table_and_water_skis.jpg | Drew Coffman | CC0 1.0 |
| S8 "barista" loop still (cropped) | `assets-source/stills/s8-barista.jpg` | https://commons.wikimedia.org/wiki/File:Passion_Pour_(Unsplash).jpg | Nathan Dumlao | CC0 1.0 |
| S8 "serve" loop still (cropped, graded) | `assets-source/stills/s8-serve.jpg` | https://commons.wikimedia.org/wiki/File:Warm_cup_of_coffee_on_a_table_at_a_cafe.jpg | Shixart1985 | CC BY 2.0, https://creativecommons.org/licenses/by/2.0/ |
| S8 "friends" loop still (cropped) | `assets-source/stills/s8-friends.jpg` | https://commons.wikimedia.org/wiki/File:Coffee_in_Montreal_(Unsplash).jpg | Luke Chesser | CC0 1.0 |
| S8 "dessert" loop still | `assets-source/stills/s8-dessert.jpg` | Rendered from this project's code-built cheesecake (`scripts/studio/`) | Project | Project-owned |
| S3, S4, S5 animated stand-in clips | `assets-source/stills/s3-roast-standin.mp4`, `s4-espresso-standin.mp4`, `s5-latte-art-standin.mp4` | Rendered from this project's own 3D code (`scripts/studio/`) | Project | Project-owned |
| Bean, cup and saucer, glasses, croissant, cheesecake | built at load by `src/gl/beans.js` and `src/gl/cup.js` | Made in code for this project | Project | Project-owned |
| Six stand-in sounds | `public/sfx/*.mp3` | Synthesised from filtered noise by `scripts/make-sfx.mjs` | Project | Project-owned |
| Favicon mark | `public/favicon.svg` and the PNG icons | Drawn in `scripts/make-media.mjs` | Project | Project-owned |

The sequence frames in `public/seq/` and the loops in `public/video/` are built from the files above by `npm run assets`.

The CC BY 2.0 photo must keep this credit wherever it is published. It was cropped to a square and colour graded.

## Code shipped with the site

| Library | Version | Licence |
|---|---|---|
| three | 0.187.0 | MIT |
| gsap, with ScrollTrigger and SplitText | 3.15.1 | GSAP standard "no charge" licence, https://gsap.com/standard-license |
| lenis | 1.3.30 | MIT |
| postprocessing | 6.39.6 | Zlib |
| PHPMailer, in `api/lib/PHPMailer/` | 7.5.0 | LGPL 2.1 only. Its licence file ships beside it |

## Build tools only (not shipped)

| Tool | Version | Licence |
|---|---|---|
| Vite | 8.4.2 | MIT |
| sharp | 0.35.6 | Apache 2.0 |
| glTF Transform CLI, run on demand for GLB files | 4.5.1 | MIT |
| ffmpeg, on your machine | any recent | LGPL or GPL, depending on the build |
