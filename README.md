# Charlie at Home

A realistic 3D game where you play as Charlie, a small white fluffy dog, and wander around his own house. It runs in the browser on a computer or an iPhone.

**Play it at [charlie.ruchij.com](https://charlie.ruchij.com)**

<img src="src/start.jpg" alt="Charlie on the lawn in his red jumper" width="480">

Charlie is modelled on his photos and videos, and the house on its floorplan, listing photos and a walk-through video.

## Run it yourself

You need [Node.js](https://nodejs.org) 22.12 or newer.

```sh
npm install
npm run charlie   # first time only: grows his coat, about half a minute
npm run dev       # opens http://localhost:5199
```

### On an iPhone

```sh
npm run phone
```

Point the phone's camera at the square code it prints. The phone must be on the same Wi-Fi, and the window has to stay open while you play. This also needs [uv](https://docs.astral.sh/uv/), which makes the lighter copy of the game that phones use.

For the full screen, tap Share, then Add to Home Screen.

### As a Mac app

`godot/` holds a second, more realistic version for Apple silicon Macs, made with Godot. It has the same house, rules and controls, but Charlie has a million hairs that are lit and moved one by one, polished floors mirror the room, and light is baked four times as finely.

```sh
brew install --cask godot    # version 4.8
npm install
npm run godot-assets         # grooms, bakes and packs everything, about 20 minutes the first time
npm run godot                # play it
npm run godot-app            # makes "godot/build/Charlie at Home.app"
```

`npm run godot-app` also needs the export templates: open Godot once and choose Editor > Manage Export Templates. The app is signed only for the Mac that built it. Like the website, it shows the inside of the house, so be careful who gets it.

## Controls

| Key            | What Charlie does                         |
| -------------- | ----------------------------------------- |
| WASD or arrows | walk                                      |
| Shift          | zoomies                                   |
| Space          | jump up on things                         |
| E              | doors, beds, bowls                        |
| G              | sniff out treats                          |
| T              | chase the ball                            |
| F              | up on his back legs                       |
| B              | bark                                      |
| C / Z          | sit / lie down                            |
| X / Q          | shake / spin                              |
| O              | change outfit                             |
| V              | change the camera                         |
| P              | take a photo                              |
| L              | things to do                              |
| H              | show or hide the controls                 |
| K              | nudge a nearby or carried ball            |
| 1              | turn roaming on or off                    |
| 2              | open or close the kitchen island cupboard |
| Y              | ring the front doorbell                   |
| M              | start or stop the robot vacuum            |
| N              | change the time of day                    |
| R              | toggle rain                               |
| I / U          | switch the lights / raise or lower blinds |
| J              | switch the theatre TV on or off           |

Drag to look around and scroll to move closer or further away. On a phone, use the stick and the buttons.

### Things to try

- On a phone, tap **More** and swipe up for the second half of the controls.
- Start in the hallway, switch on **Roam** and ring the doorbell. Charlie investigates nearby sounds and toys in short trips. Steering interrupts him immediately. He avoids drops and stops at obstacles. Toggle Roam off for full manual control.
- Try nudging the ball across the tiles and then on the lawn. Bump the loose cushion by the dog bed or the low stool in the living area. A closing swing door can be pushed back open.
- Visit the bowls beside the kitchen island. Dinner visibly empties, while drinking sends ripples across the water. The next meal refills the bowl.
- Try rain in the garden, then go inside and shake dry. The coat gets darker and heavier outside. Listen for the rain through the glass door.
- A day lasts 24 minutes of play. **Time** cycles through golden hour, midnight, sunrise, noon and back to the moving clock. Try the lights and TV at midnight. Lighting combines the existing daytime bake with changing live shadows, colour and exposure.

The moving objects, weather, clock and roaming settings reset on launch. Game progress still saves separately.

### Checking these interactions

With the development server running and phone files generated, run `node tools/check-living.mjs` in a second terminal. It runs desktop and touch tests in Chrome. On Mac, run `mkdir -p /tmp/charlie-play && godot --path godot -- --play /tmp/charlie-play` to exercise the same controls and the full game. Neither test writes over the player's saved round.

After edits to the shared models or material effects in `src/world/visitors.js` or `src/world/life.js`, refresh an already built Mac project with `node tools/godot/export.mjs world` followed by `npm run godot-app`.

## Deploying

Pushing to `main` runs [the pipeline](.github/workflows/build-pipeline.yml): it checks and builds the game, uploads it to S3, then deploys it to `charlie.ruchij.com`. Other branches are only checked and built.

To deploy by hand, with AWS credentials set up and everything committed:

```sh
npm ci && npm run charlie && npm run phone-files && npm run build
ansible-playbook playbooks/s3-upload.yml
cd cdk-deploy && npm ci && npm run synth && npm run deploy
```

Each job of the pipeline has its own AWS role with only the access it needs. They are in [github-roles.ts](cdk-deploy/bin/github-roles.ts); after changing them, run `npm run deploy-roles` in `cdk-deploy`.

The site is an S3 bucket behind CloudFront, made by [react-app-cdk-deploy](https://github.com/ruchira088/react-app-cdk-deploy).

## How it is made

The game uses [three.js](https://threejs.org) and [Vite](https://vite.dev). There are no model files for Charlie or the house: both are described in code and built by the tools.

| Folder         | What is in it                                                   |
| -------------- | --------------------------------------------------------------- |
| `src/`         | the game: movement, camera, sound, menus                        |
| `src/charlie/` | his skeleton, fur, outfits and the way he moves                 |
| `src/world/`   | the house, furniture, plants, garden and street                 |
| `tools/`       | scripts that build his coat, the lighting and the phone version |
| `public/`      | textures, scanned objects and baked lighting                    |

`public/charlie/` and `public/phone/` are not in git, because the tools can rebuild them.

| Command               | What it does                                |
| --------------------- | ------------------------------------------- |
| `npm run dev`         | play and develop on this computer           |
| `npm run phone`       | play on a phone on the same Wi-Fi           |
| `npm run charlie`     | rebuild Charlie's body and coat             |
| `npm run bake`        | work out the lighting again, 4 to 5 minutes |
| `npm run phone-files` | remake the lighter phone copy               |
| `npm run build`       | make a production build in `dist/`          |
| `npm run format`      | tidy the layout of the code                 |

[CLAUDE.md](CLAUDE.md) explains which command to run after which change.
