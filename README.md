# [BRAND NAME] scroll film

A scroll-driven cinematic site for a specialty coffee cafe. The build is a folder of static files plus one PHP endpoint, made for cPanel shared hosting.

Stack: Vite, vanilla JavaScript modules, plain HTML and CSS, three (WebGLRenderer), GSAP with ScrollTrigger and SplitText, Lenis, postprocessing.

## Run it

Node 20.19 or newer (22 recommended).

```
npm install
npm run dev        # http://localhost:5173  (the reservation endpoint is mocked)
npm run build      # writes dist/
npm run preview    # serves dist/ on http://localhost:4173
```

`dist/` is already built and can be uploaded as it is. See `DEPLOY.md`.

## While you look at it

| Do this | To get this |
|---|---|
| Press **D** | Debug overlay: scene name, progress 0 to 1, fps, draw calls, triangles, loaded scenes, heap |
| Add `?perf=1` | Overlay open with the frame-time logger running. Scroll the film, then press "Copy perf summary" |
| Add `?labels=0` | Hide every placeholder label |
| Add `?gl=off` | Force the still presentation (what reduced motion and slow devices get) |
| Add `?gl=force` | Skip the slow-device check |

## Content

| File | Holds |
|---|---|
| `src/data/site.json` | Brand name, address, hours, phone, WhatsApp, email, map link, Instagram, currency, site URL |
| `src/data/menu.json` | The seven items. Scene 6, the menu section and the JSON-LD all read from it |

Values still holding a bracketed token from the brief are shown as plain text and produce no link.

## Assets

`ASSETS.md` lists every asset and its status. To replace a stand-in, put the real file in `assets-source/` under the name given there and run:

```
npm run assets
```

That one script rebuilds the web-ready files, updates `src/data/assets.manifest.json` and builds the site. It needs ffmpeg on your machine.

| Script | Does |
|---|---|
| `npm run assets` | Everything below except posters, then the production build |
| `npm run frames` | `scripts/make-frames.mjs`: clips to WebP sequences, graded, inside the byte budget |
| `npm run posters` | Captures the 3D scene posters and `og.jpg` from a served build. Needs `npm i -D playwright` |
| `npm run standins` | Re-renders the animated stand-in clips from `scripts/studio/`. Needs the dev server and Playwright |
| `npm run measure` | Reports every byte budget from `dist/` |

## How the film is put together

- Three fixed layers sit under normally scrolling HTML: a 2D canvas for image sequences, one WebGL canvas for all real-time 3D and the effects that cross scenes, and the DOM.
- Each scene is a tall `<section>`. Its text sits in a zero-height sticky element, which keeps it on screen for the whole section without ScrollTrigger pinning.
- Each scene owns one GSAP timeline of linear tweens, tied to its section by one ScrollTrigger (`top top` to `bottom top`). The tweens only write numbers into that scene's state object (`src/core/scenes.js`).
- `src/core/director.js` turns those nine state objects into one frame. It keeps no history, so scrolling back or reloading mid-page gives the same picture.
- Frames are drawn on demand: only when scroll progress changed, an idle loop is on screen, or the window resized.
- Scene code and assets load when the previous scene passes 50% and are disposed two scenes later (`src/core/manager.js`).
- Reduced motion, missing WebGL and slow devices all get the same still presentation (`src/core/static.js`).

## Folders

```
index.html            all nine scenes and the after-film sections, as real HTML
src/core/             scroll, timelines, director, scene loading, still presentation, debug
src/film/             image-sequence loader and 2D player
src/gl/               stage, post-processing, shaders, code-built models
src/scenes/           one module per scene
src/ui/               form, sound, loops, in-page links
public/               copied to dist/ as is: .htaccess, api/, sequences, video, audio
scripts/              asset pipeline, budget report, stand-in studio
assets-source/        originals: HDRI, stand-ins, and where your real files go
```
