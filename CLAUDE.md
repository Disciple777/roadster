# RoadsterThruster

Browser racing game (three.js, no build step). Live at https://guatermelon.com/roadster/.

## Always ship, after every change
Every change, however small, ends with all of these, without asking first:
1. Commit (end the message with the Co-Authored-By line). Don't commit `models/source/*.blend1` or `tools/__pycache__/`.
2. Push `main` to GitHub.
3. Deploy live with `node tools/deploy.mjs`, then open the live site and check that it loads with no console errors.

Never print `.env.deploy` (it holds the FTP credentials).

## Cars
Full workflow and specs: **[docs/cars.md](docs/cars.md)**. In short:
- The cars in the game are **hand-modelled in Blender** by `tools/model_<id>.py` on the shared kit `tools/carlib.py`,
  from two ChatGPT concept images (`models/source/<id>_front.png`, `<id>_rear.png`). Show the user the concepts and wait
  for an OK before modelling.
- Garage roster and locks: `G.GARAGE_CARS` and `G.START_CARS` in `js/car.js`. Ctrl+Shift+U unlocks every car (testers); on a phone, tap the GARAGE heading 7 times within 3 s.
- `showroom.html` lists every car, including the older AI-generated ones (COMET, BASTION from Meshy, PEBBLE from Tripo),
  which are not in the Garage. Their pipeline (Tripo multi-view → `tools/prep_car.py`) is at the end of docs/cars.md.

## Realistic graphics
Process for any track: **[docs/graphics/README.md](docs/graphics/README.md)**; what each track got: `docs/graphics/<track>.md`. In short:
- Done, all eight tracks: CANYON, LAKE ATITLÁN (its land, lake and trees are in `js/lake.js`), EXPRESSWAY (`js/freeway.js`), SKYWAY (bridge, harbour, decks: `js/skyway.js`), ALPINE (snow, spruces, timber: `js/alps.js`), DEVIL'S FJORD (`js/fjord.js`; it borrows textures from the other two, see `BORROW` in `js/pbr.js`)
  CITY (street lamps, wet mirror road, shops and neon: `js/street.js`) and VOLCANO ISLAND (lava, jungle, palms, huts: `js/isle.js`). Textures are made in ArtCraft (MaterialCraft, TextureCraft) by the scripts in `tools/materials/`.
- The game loads them from `textures/<track>/` through `js/pbr.js`; raise `V` there when the files change.
- Contact shadows and haze (high and ultra): `js/air.js`, one entry per track in `AIR`.
- Before/after pictures, timing and video: `tools/gfx_shots.mjs`.
- Slow devices: `js/perf.js` offers to optimize and lowers effects step by step ("Optimize for speed" in SETTINGS). Give any new expensive effect a flag in its `LEVELS`.

## Full game ($4.99, one-time)
Full details: **[docs/full-game.md](docs/full-game.md)**. In short:
- The free web demo has only the CITY, HIGHWAY, CANYON and LAKE ATITLÁN tracks, Multiplayer, Stunt Challenge Act I (levels 1–5) and the starter cars.
  World Tour and the Course Editor are full-game only, and so is Ctrl+Shift+U (and its 7-tap phone gesture).
  Tester mode: 10 taps on the menu title turn the full game on in that browser only (no account, no full-game leaderboards).
  The demo's limits live in `G.FREE` (`js/account.js`) and `FREE_TRACKS` (`api/index.php`). Keep the two in step.
- Accounts, PayPal buying (IPN) and licenses: `api/shop.php`, tables `rdstr_accounts/tokens/payments` in the `_games` DB.
- Oscar turns the game on by hand at **admin.html** (race-control passkey): gifts, other payment methods, password resets.
- PayPal's receiving email is `PAYPAL_EMAIL` in `.env.deploy`, pushed to the server with `node tools/push-config.mjs --yes`.
