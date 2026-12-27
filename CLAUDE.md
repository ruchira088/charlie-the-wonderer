# Charlie at Home

Browser game (three.js, Vite, plain JavaScript modules) where you play as Charlie, the user's real dog, in the user's real house. **The most important requirement is that Charlie looks as much like the real dog as possible.** Judge changes to him against the photos. He is a white and cream Maltese type, he/him.

## Privacy

- Never send photos, videos, names, the address or other personal details to an outside service. Use a generic User-Agent for downloads.
- Don't publish or deploy the game, or push it to a public repository, unless asked: it shows the inside of the user's home. Pushing to `main` deploys to charlie.ruchij.com, so that needs asking too.
- Family photos inside the house are soft blocks of colour. Never put real faces in them.
- Strip metadata (GPS) from any photo added to `public/`.

## Commands

```sh
npm run dev                  # http://localhost:5199, needed by the browser tools below
npm run charlie              # tools/build-charlie.mjs -> public/charlie, ~35 s, same output every time
npm run bake                 # lighting at full quality, 4-5 min; run it in the background
node tools/bake.mjs .08      # rough bake for a quick look, ~30 s; do a full one before finishing
node tools/solids.mjs        # finds hard things without a collider, ~20 s, needs the dev server
node tools/soft.mjs [all]    # settles fabric folds into src/world/soft-data.js
npm run phone-files          # public/phone, the lighter copy; needs uv
npm run phone                # builds and serves to phones on the Wi-Fi, port 5200
```

A fresh clone needs `npm install` and `npm run charlie` before the game will start.

## What to run after a change

| Changed                                                              | Run                                  |
| -------------------------------------------------------------------- | ------------------------------------ |
| Any mesh or face in the house (`src/world/house.js`, `home.js`, ...) | `check-house`, `bake`, then `solids` |
| Only colliders or spots                                              | `solids`                             |
| Size of soft furniture, or new fabric                                | `soft`, `bake`, `solids`             |
| `tools/build-charlie.mjs` or `src/charlie/rig.js`                    | `charlie`, then `phone-files`        |
| `public/tex` or `public/props`                                       | `phone-files`                        |

Don't edit `src/world/solids.js`, `src/world/soft-data.js` or anything in `public/bake/` by hand: tools write them.

## Checks

There is no test suite. Before calling something done:

- `node tools/check-house.mjs` should say `house is clean`.
- `npm run build` should finish without errors.
- `node tools/play.mjs <folder>` plays the real game with key presses and saves screenshots.
- `node tools/shot.mjs out.png "?test&..."` takes one picture. Look at it; numbers alone miss visual faults.

The browser tools use the system Google Chrome on macOS through puppeteer-core. Keep checks to about a minute.

Useful URL options: `?test` skips the start screen and sets `window.READY`; it does not run the game loop, so call `G.step(1/60)` yourself. `?phone` and `?full` force a tier, `?nosolids` drops the measured colliders, and `?pose=`, `?outfit=`, `?pos=`, `?yaw=`, `?cam=` and `?frames=` set up a shot. The global `G` exposes `me`, `world`, `view`, `anim`, `step`, `draw`, `press` and more.

## Layout

- `src/main.js`: input, movement, collisions for Charlie's body, camera, prompts, saving, game loop.
- `src/tier.js`: the one place for computer and phone quality settings.
- `src/ui.js`, `index.html`: touch controls, to-do list, photo mode, start screen and styles.
- `src/charlie/`: `rig.js` (skeleton, shared with the build tool), `animator.js` (all motion, procedural), `fur.js` (hair shaders), `charlie.js` (assembly, eyes, collar), `outfit.js`.
- `src/world/`: `house.js` (structure, from the floorplan), `home.js` (furniture), `builder.js` (collects faces, meshes, colliders and spots), `world.js` (turns that into a scene; ground, collide and camera queries).
- `vite.config.js`, `cdk-deploy/`, `playbooks/`, `.github/workflows/`: building and deploying the website, see README.
- `src/viewer.js`, `viewer.html`: neutral studio for comparing Charlie with photos.

Units are metres and +y is up. Charlie faces +z in his rest pose. The upper floor is at y = 3. In plan code, `gx/gz` convert ground-floor plan pixels to metres and `ux/uz` the upper floor.

## Things that are easy to get wrong

- What you see and what Charlie stands on are separate. If a cushion's height changes, change its collider too, or he sinks or floats.
- Colliders tagged `solid` (measured by `tools/solids.mjs`) are ignored by the camera's `world.cast` and by door swings, but block Charlie.
- `public/bake/near.bin` is a map of visible surfaces that keeps the camera out of furniture. `solids.mjs` writes it.
- Hair follows a delayed copy of the skeleton. For a still picture, step until it settles, or the fur looks windswept.
- The ears hang from the head bone, so any head roll needs a counter-turn in `animator.js`.
- `src/start.jpg` is a real photo, not a screenshot.
- The website lets browsers keep everything but `index.html` for a year. Load files from `public/` through `folder()` in `tier.js`, which gives the fingerprinted name, and list any new folder in `vite.config.js`. A plain path works in dev but shows players old files after an update.
- Phones have little memory: keep new textures small and check `?phone`. The user plays on an iPhone.

## Style

- Run `npm run format` after editing: Prettier for JavaScript, HTML, CSS and Markdown, Ruff (through uv) for Python. Generated files are skipped.
- Prettier leaves shader code inside strings alone, so lay that out by hand: one statement per line.
- Some shader patches search for exact text, such as `getShadow( directionalShadowMap[ i ]` from three.js or `directLight.color *= sunSeen;` in `world.js`. Changing the spaces makes the search miss without an error, so compare pictures before and after touching shader text.
- Short plain-English comments that say why. Text in the game is short, warm and simple.
