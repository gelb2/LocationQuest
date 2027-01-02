# Game Mode

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../game-mode/README.md)

[Guide](../CANONICAL.en.md#document-tiers) · [LocationQuest PRD](../PRD.en.md) · [Map Battle Canonical Spec](../design/BATTLE-CANON.en.md) · [Game mode plan](../records/GAME-MODE-PLAN-20261219.en.md)

To try only driving the tank, open `/game-mode`; to fight in the city, open [map battle](#map-battle). The tank draft is the HT-03 triple-barrel super-heavy tank the user made with Gemini. The module version in this repository runs on three.js 0.187, and the received original is kept as its three.js r128 file. [Tank draft original](../../references/Gemini/ht_03_3_3d.html)

`npm run build:game-mode` builds into `public/game-mode/`. `npm run build` and `npm run build:cloudflare` also make this build. Run commands from the top of the repository.

```sh
npm run build:game-mode
npm run build && npm run start -- --port 43960   # open at /game-mode
```

## Code Division

The original script was moved into modules in the same top-to-bottom order. Earlier modules call functions of later modules through `late` (`src/late.js`). When placing it on the map scene, take it in units of the tank, weapons, effects, enemies, sound and input folders.

| Folder | Contents |
| --- | --- |
| `src/tank/` | Materials, hull, tracks, turret, main guns, secondary weapon slots and modules, differential track driving (`steering.js`) |
| `src/weapons/` | Weapon list (`catalog.js`: damage, radius, range, projectile speed, firing interval, traverse, engagement rules), projectiles, main gun salvo, side missile pods |
| `src/effects/` | Creating and updating smoke, shock waves, debris and shell casings |
| `src/enemies/` | Enemy materials and shapes, fighter jets and bombs, waves, damage, fire control. `factory/` is the skeletons and textures that build unit types, `units/` the unit type values |
| `src/escort/` | Shapes, positions, firing and movement of escort tanks and drop containers |
| `src/textures/` | Color, normal and roughness textures of the armor |
| `src/world/` | Terrain, buildings and landmarks and 4 kinds of collapse, placement |
| `src/audio/` | Original synthesized sounds (`synth.js`), sound file collection (`library.js`), entry point (`index.js`) |
| `src/input/` | Mouse (`pointer.js`), keyboard (`keyboard.js`), external keys reported by the app (`hardware-keys.js`) and the default actions of those keys (`key-defaults.js`), text field detection (`typing.js`), driving direction shared by keyboard and stick (`drive-keys.js`), input method detection (`mode.js`), touch (`touch.js`), held main gun button (`held-trigger.js`) |
| `src/ui/` | Panel buttons and sliders, lab (`lab.js`) |
| `src/field/hook.js` | Where it meets map battle (`game-map/src/battle`) |
| `src/compat/three.js` | three 0.187 adjustments to produce the same picture as r128 |
| `src/frame.js` | One update (`update`). Called by both the original screen and map battle |
| `src/main.js` | Frame (`animate`) and startup of the original screen |

## What Was Adjusted from r128 to 0.187

| Difference | Adjustment |
| --- | --- |
| 0.187 treats hex colors as sRGB and converts them to linear | `ColorManagement.enabled = false`, only the output is `outputColorSpace = SRGBColorSpace` |
| r128 converts sRGB textures to linear after filtering | Textures are uploaded as `NoColorSpace` and converted after filtering in the `map` and `emissiveMap` shaders |
| r128 multiplies all light by π | π is multiplied into ambient, hemisphere, directional and point lights in the shader |
| Point light distance attenuation formula and the default `decay` (1 → 2) | Replaced with the r128 formula, default 1 |
| `PCFSoftShadowMap` was removed | r128's 3×3 bilinear PCF is ported into the shader on top of `BasicShadowMap` |
| `texture.encoding`, `renderer.outputEncoding` | `colorSpace`, `outputColorSpace` |
| 0.187 ignores `envMapIntensity` of materials that use `scene.environment` | The environment map is set as the material's `envMap` when the material is created |
| 0.187 multiplies `(1 − F)` and multiple scattering compensation into the diffuse component of direct light | Both multiplications are removed in the shader |

## Controls

| Method | Controls |
| --- | --- |
| Desktop | As in the original: drive with WASD and arrow keys, Space main gun, Q missile pods, F secondary weapons, T auto aim, V enemy counterattack, E wave, J air raid, C crush targets, K kill all, B restore buildings, R reset position, left drag view, right drag free view, wheel zoom, drag secondary weapons |
| Tablet keyboard | Same as desktop. Keys pressed with Cmd/Ctrl/Alt and keys during Korean input are not intercepted, so browser shortcuts work as usual |
| Tablet and phone touch | Touching the lower left shows a stick for driving (W·A·S·D); dragging the screen is view and aim; two fingers zoom and free view; the lower right buttons are main gun (holding it fires again each time reloading finishes), missiles, secondary weapons and auto aim; secondary weapons are dragged with a finger to move them. The remaining functions open with the `패널` (Panel) button |

The input method is decided by the last input used (`body[data-input]`: touch, pointer, keyboard). On touch screens the panel starts collapsed on phones.

Remaining difference: the way the environment map (PMREM) is made differs from r128, so environment reflection on rough upward surfaces differs (values read from the same sphere are in the comparison table in the work record). Still scenes captured with the same random numbers and time cannot be told apart by eye.

## Sound

`src/audio/index.js` gives each sound the name of the original function with `play` removed, and plays a file if `public/audio/sounds.json` has a file of the same name. If there is no file or it is not yet decoded, it plays the original synthesized sound. Sound turns on after the first touch, key or click (including iOS). File sounds get quieter with the distance between the camera and the sound position, are panned left and right, and each name has a number of simultaneous plays. The `gain` written on a file is multiplied only when playing that file.

```json
{ "version": 1, "sounds": {
  "CannonBlast": { "files": [{ "ogg": "CannonBlast_v1.ogg", "gain": 0.4 }, "CannonBlast_v2.ogg"], "gain": 1, "maxVoices": 4, "priority": 2 },
  "Drive_slow": { "files": [{ "ogg": "Drive_slow.ogg", "m4a": "Drive_slow.m4a" }], "gain": 0.8, "loop": { "start": 0.0, "end": 4.0 } }
} }
```

Names: CannonBlast, ShellWhoosh, ImpactExplosion_weak·_strong, AGLShot, FlameBurst, AutocannonShot, GatlingShot, MissileLaunch, HatchSound_open·_close, VehicleCrush_small·_large, BuildingChip, BuildingCollapse_low·_tall, EnemyCannon, EnemyMG, HmgShot, CasingDrop_small·_large, CasingPile, KashtanFire_start·_loop·_end, CramFire_start·_loop·_end, BulletWhiz, BulletHit_concrete·_metal·_ground, JetApproach_loop (looping), JetFlyby, JetAway, JetStrafe, BombWhistle, BreachLaunch, RodDescent, RodImpact, SalvoRush, SalvoBurst, WaterEnter, WaterWade, WaterExit, RadioSquelch_open·_close, Drive_slow·_fast·_pivot (looping), LosatShot, MlrsShot, AirburstMlrs, Autocannon30Shot, Mortar120Shot, Flak20Shot, FlakBurst, EndcapDrop, CruiseLaunch, HaropLaunch, CruiseDive, CruiseImpact, LocaasSplit, CruiseFly_loop (looping), HaropLoiter_loop (looping), LoFiBGM (looping). Files in `files` are relative to the folder containing `sounds.json`. If a file entry is `{ogg, m4a}`, ogg is used when the browser can play Ogg Opus, otherwise m4a. Sounds made by the media room go in `public/audio/`. The eight sounds of the armory secondary weapons (LosatShot, MlrsShot, AirburstMlrs, Autocannon30Shot, Mortar120Shot, Flak20Shot, FlakBurst, EndcapDrop) were synthesized by the media room from random noise, filters and volume changes (simpleMediaRoom `projects/locationquest-weapons-v2`), contain no external recordings and may be copied, edited and distributed in the game. `gain` was set by matching the 50ms maximum above 250Hz to the existing main gun and machine gun. The seven cruise missile sounds (CruiseLaunch, HaropLaunch, CruiseDive, CruiseImpact, LocaasSplit, CruiseFly_loop, HaropLoiter_loop) were synthesized the same way (simpleMediaRoom `projects/locationquest-weapons-v3`).

### Rapid-Fire Weapons and Bomber

[Rapid-Fire Weapons and Bomber Canonical Spec](../design/BATTLE-CANON.en.md#rapid-fire-weapons-and-bomber).

### Background Music

`LoFiBGM` loops one finished track file endlessly without a seam (the `loop` section if it has one). The `BGM` button turns it on and off, and if there is no file it plays the original lo-fi synthesized sound.

## Music Player

[Music Player Canonical Spec](../design/BATTLE-CANON.en.md#music-player).

## Lab

Open it with `시험실 열기` (Open lab) at the bottom of the panel, the L key, or `?lab` at the end of the address (`src/ui/lab.js`). It is on the `/game-mode/` page and in the [cheat build](../design/BATTLE-CANON.en.md#cheat-verification-build) of map battle. There is a button for each sound name so they can be heard one by one (the file if there is one, otherwise the original synthesized sound, showing which), on and off for the 3 driving sounds and BGM, and a display of units one at a time (enemy main battle tank, armored vehicle, helicopter, fighter jet, rotatable). Put new sound sources in `public/audio/` and `sounds.json`; every unit type made by the [unit automaton](#unit-automaton) appears in the lab.

## Unit Automaton

Enemy units are made from a single unit type name (2026-12-20 user instruction). One command finishes everything from finding photos to game registration and the report picture.

```sh
npm run unit-factory -- run "Leopard 2A7"          # Any of the list number, English name or Korean name
npm run unit-factory -- run --list KOR             # Four types of one country
npm run unit-factory -- run --all                  # 32 slots of 8 countries
npm run unit-factory -- run "K2 흑표" --fresh       # Rerun from the first step, keeping downloaded photos and the existing registration file
npm run unit-factory -- run "K2 흑표" --from 맞추기  # From that step
npm run unit-factory -- run --new "Merkava Mk 4" --kind tank --country ISR
npm run unit-factory -- pair T-90M                 # Real object and model large, from the same direction
npm run unit-factory -- status
```

The unit type list is the single file [units.json](../../game-mode/tools/unit-factory/units.json). Values not read automatically from text and photos are written with their grounds in that unit's `facts`. Downloaded photos, tools and intermediate results are in a cache outside the repository (`LQ_UNIT_CACHE`, or `~/Library/Caches/locationquest-unit-factory` if unset), and the repository keeps only the [source list](../../game-mode/tools/unit-factory/sources), recording for each photo its source, terms of use and creator, and the unit values ([units](../../game-mode/src/enemies/units)). Photos are used only to measure dimensions and colors and are not applied as textures. macOS, an installed Chrome and the Xcode command line tools are required.

| Process | What it does | Files |
| --- | --- | --- |
| Find (찾기) | Dimensions from Wikipedia infoboxes and Wikidata, public domain, CC BY and CC BY-SA photos from Wikimedia Commons. If there are fewer than 40, fills in from Openverse | `find.py` |
| Pick (고르기) | Removes backgrounds with macOS Vision and filters out cropped, small and non-weapon images. For helicopters, trims the rotors | `pick.py`, `mask.swift` |
| Measure (재기) | Finds the camera for each photo, flattens the side view and measures wheel spacing and count, skirt bottom line, camouflage colors and pattern size. Features such as turret and rotor counts are read from text, and the supporting phrase is kept | `measure.py`, `traits.py` |
| Build (짓기) | Four skeletons (tank, armored vehicle, attack helicopter, fighter jet) take values and build out of masses | `src/enemies/factory/` |
| Fit (맞추기) | If there is [outline data](#outline-data), the shape is left alone and only the camera is found for each photo. If not, the model is drawn from the same position as the photo and the values and camera are adjusted together until the outlines overlap. For shapes not determined from text (number of canards and tailplanes), both are built and compete against the photos | `fit.mjs`, `raster.mjs` |
| Paint (칠하기) | Transfers measured colors and pattern size into picture values | `paint.py` |
| Check (검사) | Measures the criteria below | `check.mjs` |
| Register (등록) | Once the check passes, makes `report.jpg` with real photos and the model side by side. After the report is complete, updates the unit values and sources the game reads together. A unit type made with `--new` is added to the list after saving both files and the ledger. | `report.py`, `run.py`, `common.py` |

[Dimension, part and triangle checks of unit types](../design/BATTLE-CANON.en.md#enemy-types-and-three-view-drawings).

### Outline Data

A unit type's shape is written in [forms/<unit>.json](../../game-mode/tools/unit-factory/forms/rus-t-90m.json) by looking at photos directly. `form.js` erects that outline as it is, and the registration step copies the fields the game reads into the unit values (`form` of `src/enemies/units/<unit>.json`). Adding a unit type does not modify shared code. Unit types without data use the skeletons built from values.

Units are meters and degrees. The origin is the ground at the middle of the hull, z is forward, y is up, and x is the hull's left (the right when facing it from the front). Parts attached to the turret have the turret axis (`turret.at`) as origin. Writing `two` places one more mirrored on the opposite side.

| Field | Meaning |
| --- | --- |
| `seen` | Photos of that variant seen by eye. The value is whichever of the hull's `앞` (front) or `뒤` (rear) is visible, and an empty string for partially captured photos. Fitting uses only photos with front or rear written |
| `features` · `matched` | The list of features to resemble, and what has been matched by placing side by side. The two must be equal to pass |
| `turret.layers` | Turret outlines seen from above, lowest first. `y` is height, `plan` is 8–16 [x, z] points of the half with positive x, from front to back. All layers have the same number of points. If left and right differ, write the whole perimeter with `half: false` |
| `turret.side` | Turret outline seen from the side [z, y]. Points above `top` or below `bottom` are clamped to those lines |
| `gun` | `y` is the gun height, `line` is [z from turret axis, radius] in order, `rings` are the z of bands |
| `gear` | For tracked vehicles, `wheels` (road wheel z), `idler`·`drive` ([z, y, radius]), `x` (track center), `w` (width), `r` (road wheel radius), `ribs` (number of spokes). For wheeled vehicles, `tyres` instead of `wheels` |
| `hull` | Hull masses and lamps and grilles |
| `fenders` | Mudguards. `strip` is a plate giving thickness to a bent line seen from the side |
| `skirt` | Side skirt. `z` is the bay boundaries (front to back), `y` is [bottom, top], `low` is the length the teeth come down below the bays, `tiles` is the [horizontal, vertical] count of square armor attached to each bay |
| `era` | Reactive armor. The `corners` of `tiles` are the four corners of the covered surface, `n` is the [horizontal, vertical] count |
| `screens` | Basket (`basket`), slat armor (`slats`), net (`net`), boxes behind the turret. The origin is the turret axis |
| `roof` | Sights, hatches, machine guns, smoke dischargers (`smoke`), antennas. The origin is the turret axis |
| `stowage` | Cargo such as logs and fuel cans |
| `paint` | `colors` (base and pattern colors), `cut` (position 0–1 where each color divides), `kind` (`solid`·`blotch`·`stripe`·`pixel`), `scale` (pattern size), `dust`·`wear` (0–1), `ink` (lettering color), `nose` (fore-aft position keeping the nose in one pattern color `color`. Ahead of `to` is one color, and the pattern extends up to `from`) |
| `marks` | Position, viewing side and size of national insignia and numbers |
| `ports` | Where the machine gun port (`mg`), coaxial gun (`coax`) and casings (`eject`) come out |
| `varies` | Boxes [`lo`, `hi`] of places that appear in some photos and not others. Excluded from body overlap |
| `height` | Height of the point where the real object's height is measured |

Air unit types use the same coordinate directions. The origin is placed inside the fuselage in flight. Fuselage, canopy, intakes and nozzles are made separately and put in `body`. Unit types with canards also put them in `foils`.

| Field | Meaning |
| --- | --- |
| `body[].sections` | For each z position, write the front-view cross-section `outline` as 8–16 [x, y] points. All sections use the same number of points and the same starting direction. `caps` can open the first and last sections |
| `foils` | Write the [x, z] outline `plan` of wings and tailplanes, thickness `thick`, upward bend angle `dihedral` and seam lines `seams`. Turning on `profile` makes a rounded leading edge and thin trailing edge, and `tip` sets the thickness ratio at the tip. `controls` gives the width range and fore-aft position of control surfaces. Vertical plates are stood up with `rot`. A moving leading edge writes the z position of the `at` reference axis in `hinge` |
| `rotors` · `tailRotor` | Write the axis position `at`, radius `radius`, number of blades `blades`, and hub radius and height `hub`. Coaxial rotors put two axes in `rotors` in lower, upper order. Turning on `sculpt` draws hub joints, links and drooping blades. For a tail rotor inside a duct, turn on `ducted` and put the cover in `details` |
| `fittings` · `cockpits` | Write the positions and sizes of intakes and nozzles drawn up close, suspension, access panels and stores. Seats and instrument panels are placed under the canopy, and access panels are attached along the fuselage surface |
| `details` · `chin` · `ports` | Landing gear, stores, sensors and cannons go in `details`. `chin` is the cannon axis, `ports.muzzle` is the z from the axis to the muzzle, `ports.pod` is the launch indication position relative to the fuselage. Rods connect `from` and `end` |
| `bombs` · `burners` · `shade` | Bombs and shapes to be released go in `at` and `parts` of `bombs`. For bombs inside the fuselage, write only the position. `burners` is the position and radius of the exhaust effect, `shade` is the fuselage width and wing position and length of the shadow |
| `ground` · `lengthWithRotor` | The height of a fighter jet with wheels retracted is measured from the ground y taken by looking at landing photos. Helicopters whose spec uses the overall length with rotors turning turn on `lengthWithRotor` |

The 16 air unit types are erected from hand-written outlines. The US and UK AH-64E use the same shape and paint and change only the national insignia. The Ka-52's coaxial rotors turn in opposite directions. The LAH keeps its tail rotor inside a duct. The Tiger HAD and UHT read the same fuselage with `bodyRef`. The HAD uses a roof sight and nose gun, and the UHT uses a mast-mounted sight. All air unit types use the existing battle and lab entry points at all three distance levels: near, middle and far. Gear legs, underwing weapons, intakes and access panels are present at all three levels, and only parts under 3 pixels on screen are dropped.

The bottom and rear ends of helicopter glass must be within 4cm of the fuselage at all three distance levels, and fighter jet glass at the near level. The ends of the AH-1S skid legs must be within 2cm of the skid. Writing `frameFollow` on glass probes once more the middle of sides longer than that length (m) to fit the window frame to the glass, and closes off the ends of frames running fore and aft.

[Air unit criteria](../design/BATTLE-CANON.en.md#enemy-types-and-three-view-drawings) · [Air unit test](../../game-mode/tools/unit-factory/tests/air.test.mjs) · [Joint test](../../game-mode/tools/unit-factory/tests/air-joins.test.mjs)

Masses (`is`) are `stack` (outlines per height), `side` (a side outline extruded by the width), `strip`, `tiles`, `box`, `tube`, `lathe`, `ball`, `rod`, `cable`. Parts (`part`) are `hatch`, `station`, `mg`, `block`, `smoke`, `antenna`, `basket`, `grille`, `lamp`, `shackle`, `slats`, `net`, `skirt`. `mat` is the material (`paint`·`pad`·`rubber`·`steel`·`gun`·`lens`·`cloth`), `to` of 1 or more casts a shadow, and `loose` is cargo excluded from overlap.

Middle and far models are built from the same data without writing separate data. Only parts whose longest side is under 3 pixels are dropped, measured in pixels at the largest that model is drawn (middle 700 pixels, far 280 pixels; wreckage is used closer than live enemies). The two pixel values are read from the [drawing condition table](../../game-map/src/shared/draw-rules.js). Round parts are divided finely enough not to deviate more than 0.55 pixels from the true shape, and plates thinner than one pixel keep only the front and back faces. [Code that builds parts](../../game-mode/src/enemies/factory/kit.js)

Check unit types that used drawings with `npm run unit-factory -- plan "KF-21" --output ./KF-21-plan.jpg`. The near mesh is orthographically projected from top, side and front. The error is the area that falls in only one of drawing or model, divided by their union. Common surfaces are dark navy, surfaces only in the drawing orange, and surfaces only in the model blue. Three real aircraft photos and the model in the same direction are placed below. Giving `--before` the unit value JSON from before a change measures the before and after error on the same drawing.

[Three-view error criteria](../design/BATTLE-CANON.en.md#enemy-types-and-three-view-drawings).

Record outlines in `plan.views` of `forms` in the order `top`, `side`, `front`. In the drawings, take one scale from overall length for top and side and from overall width for front, and divide distances measured from the game model origin by overall length. The coordinate axes are top `[-z, x]`, side `[-z, -y]`, front `[x, -y]`. Reference points record both the drawing coordinates and the cross-section, wing vertex or part position to read from the model. `plan.parts` specifies the model parts belonging to a region and the drawing outline or range where that region is exposed. For the canopy, measure the glass area actually visible. This data is removed from the unit values exported to the game. Write the original's author, address and terms of use in `sources`. Real aircraft photos and shooting direction are read from the existing photo cache.

These are the errors of the near models of eight fighter jets measured from drawings (2026-12-25). Areas are in %, and the reference point is the largest error among the six canopy points as a % of overall length.

| Unit type | Top | Side | Front | Canopy side | Canopy front | Fuselage front | Tail front | Reference point |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| KF-21 | 2.3 | 2.2 | 5.6 | 6.5 | 8.7 | 12.5 | 9.8 | 0.65 |
| F-22 | 2.4 | 2.9 | 9.8 | 9.0 | 42.0 | 20.1 | 28.4 | 0.84 |
| Su-57 | 1.4 | 2.3 | 8.8 | 2.9 | 7.7 | 17.8 | 13.2 | 0.22 |
| J-20 | 2.4 | 2.8 | 11.8 | 9.3 | 20.5 | 18.9 | 18.6 | 0.84 |
| F-2 | 2.5 | 2.2 | 4.8 | 8.5 | 18.6 | 7.0 | 13.1 | 0.62 |
| Typhoon | 2.2 | 1.4 | 7.9 | 6.3 | 6.0 | 10.6 | 1.7 | 0.68 |
| Rafale | 2.4 | 2.5 | 9.5 | 9.0 | 26.7 | 13.9 | 28.1 | 0.99 |
| Tornado | 2.2 | 2.4 | 10.0 | 8.8 | 28.1 | 10.8 | 5.6 | 0.78 |

The canopy reference points and side canopy area are within target for all eight. The front canopy is within 10% for KF-21, Su-57 and Typhoon. The front tail is within 5% for Typhoon, and the front fuselage exceeds 5% for all eight. The whole front area is within 10% for the seven excluding J-20.

On the J-20, the belly line of the side drawing is 0.36m lower than that of the front drawing. The model follows the side drawing, so the area lower than the belly in the front drawing accounts for 4.9% of the 11.8% front area error. The F-22 has the same difference of 0.21m, accounting for 2.0% of its front area error.

Fighter jet fuselage cross-sections have 10 points. A pair of points is placed between the upper corner and the shoulder to draw the concave shoulder beside the canopy. When fitting to drawings, points are moved only within the range where neighboring sections connect smoothly and the bottom of the glass stays attached to the fuselage. Fitting the F-22's front canopy without this condition reduces it to 14% but creates a bump on the nose.

On the F-22, Rafale, Tornado and J-20, the canopy height differs between the side and front drawings. The differences at the highest point are 1.3%, 0.9%, 0.6% and 0.7% of overall length. The F-2's side drawing draws as canopy only the cover excluding the fixed windscreen, while the front drawing includes the windscreen. The front fuselage outline also includes places hidden by the wing roots and vertical tail. That area is 2–12% of the drawing panel depending on the unit type.

Helicopters with three-view drawings write the top, side and front outlines of `plan.views` and `plan.parts.canopy-side` like fighter jets. Rotating rotors and hubs, removable weapons and pylons and the cannon barrel are excluded when judging the top, side and front area errors and the three side canopy points. Turn on `loose` for the model's weapon parts, and write `"thin": false` for legs and sights to be included in the outline measurement. Helicopters without three-view drawings write in `plan.sideSurvey` the photo used to measure the side profile and cockpit, and measure one side direction.

This is the order for adding one unit type.

```sh
npm run unit-factory -- run "99A식"                 # 1. Collect photos and dimensions, up to a draft built from values
# 2. Open units/<unit>/photos in the cache, look, and write tools/unit-factory/forms/<unit>.json
npm run unit-factory -- run "99A식" --from 짓기     # 3. Erect with the written outlines
npm run unit-factory -- pair "99A식"                # 4. Look at pair.jpg next to the real object and repeat from 3
# 5. Move matched features to matched, run 3 once more to confirm it passes, then commit
```

The per-unit-type texture is drawn once (`skin.js`). Parts are unfolded into five panels (front, back, left, right, top) and base color → camouflage pattern → panel seams and bolts → edge chipping → number and national insignia → scratches, grime, oil and dust are stacked in order to make three maps: color, normal, and roughness/metalness. Insignia are placed on surfaces that no handle or box crosses. The original size in the lab is 2048, and 1024 on finger-operated devices. The size in map battle follows the table in [Waves](../design/BATTLE-CANON.en.md#waves).

Model switching in map battle follows the [distance levels](../design/BATTLE-CANON.en.md#60-frames). Health, damage, speed, range and hit radius are the same per category even when the unit type differs. `fleet` in the [unit type list](../../game-mode/src/enemies/units/index.js) decides the unit types that appear in map battle.

### Slimmed Models

The triangles drawn by enemies and wreckage are selected in advance per level and baked into `src/enemies/slim.json`. The loading [worker](../../game-map/src/battle/unit-worker.js) builds parts from the unit data and then [applies the baked list](../../game-mode/src/enemies/factory/slim.js). Unit types whose model was changed are baked again. If the triangle count of the built parts differs from when baked, the list is not used and they are drawn as built.

```sh
node game-mode/tools/unit-factory/slim/make.mjs 1 2 kor-k2   # Levels (0 near, 1 middle, 2 far) and unit types. If not given, bakes all
node game-mode/tools/unit-factory/slim/escort.mjs 0 body     # Escort tank body, secondary weapons agl·kashtan·cram·hmg, containers pod·door
```

Escort tanks, secondary weapons and drop containers are models built by code, so they are baked separately. The result is `game-map/src/battle/escort-slim.json`, applied to the [geometry merged by the game](../../game-map/src/battle/escort-parts.js). There are only four and they are always beside our tank, so even middle and far models let the silhouette deviate by at most 1 pixel. If you change a model and do not bake again, the [test](../../game-map/src/battle-escort-draw.test.js) fails.

- Surfaces that never appear in 300 views, including turning the turret and the posture with turret detached from the hull, are removed. Surfaces visible through glass are kept.
- Neighboring vertices are merged into one. Outlines are compared from 137 directions (74 for air unit types). At the largest that level is drawn, merges that deviate more than 1 pixel for near models and 3 pixels for middle and far models are not made. Near models are measured in pixels at 9m, the closest the camera goes. The distance that clearly visible surfaces move from their original position is also limited to 3 pixels.
- Tolerances follow industry figures. [Simplygon](https://simplygon.com/posts/dd10914d-b7a4-4a78-9b3c-35eec441495d) says 1 pixel is a conservative default and that switches at 3–5 pixels are also usually not visible. The [Android documentation](https://developer.android.com/games/optimize/geometry) says to halve triangles at each level and keep each triangle larger than an area of 10 pixels. The values are in `loose` of `carve.mjs`.
- Thin parts are not removed entirely. For parts narrower than the tolerance, such as gun barrels, antennas and rotors, something must remain within the tolerance at that place.
- Paint and material carry over from the original triangles. Hit boxes, weak points and muzzle positions are read from the unit data, so they do not change.
- The tool measures again from directions different from those used to slim the baked model and writes the largest deviation (pixels), the share (%) of outline exceeding the tolerance and where, the average area (pixels) of one camera-facing triangle, and parts over eight pixels that were dropped (`gone`).

### Shadow Geometry

A unit's shadow is cast by two separately built geometries. The rules and triangle limits are in [Unit shadows](../design/BATTLE-CANON.en.md#unit-shadows). Unit types whose model was changed rebuild the geometry. If the shadow of the model and of the geometry differ by more than 4% near or 12% far, the [test](../../game-map/src/battle-unit-shades.test.js) blocks it.

```sh
node game-mode/tools/unit-factory/shades/make.mjs kor-k2 kor-lah   # Enemies. If no unit type is given, builds all 32
node game-mode/tools/unit-factory/shades/own.mjs tank escort       # My tank, escort tanks, drop container (pod, door), secondary weapons (weapon id)
```

Enemy geometry is written in `src/enemies/shades.json`, and the rest in `game-map/src/battle/shadow-own.json`. Vertices are integers in 1cm, and the fourth value is the number of the group that moves together.

<a id="광주-지도-전투"></a>

## Map Battle

Every device [prepares](../design/RENDERING-STRATEGY-CANON.en.md#memory-and-stutter) the Seoul map, operation map, default routes, battle models and sound effects during loading on the [first screen](../design/UI-CANON.en.md#service-screens). When loading finishes, choose a city and press `둘러보기` (Explore) or `아르고스 투입` (ARGOS Deploy). With data saver or reduced motion on, the still picture above Seoul is kept.

Sound effect files are converted during loading so they can be played. The first touch or key input turns on the audio device. Choosing `둘러보기` (Explore) plays the [map ambience](../design/UI-CANON.en.md#sound-and-vibration) after the descent finishes.

Opening a map or battle address directly brings up the first screen. In Seoul, press `아르고스 투입` (ARGOS Deploy) and choose an operation and start point. In Gwangju, the same button starts the Gwangju battle.

The battle uses the scene of the map (`game-map/src/world-real`), 960m tiles, terrain, buildings, trees, water, bridges, roads, sun, shadows, sky and time of day as they are. This folder adds the tank, weapons, effects, enemies, sound and controls. Inside a city you drive across tiles. If no path can be connected to the destination, it first moves to a nearby road and finds the path again.

| Address | What it does |
| --- | --- |
| `battle=1` | The tank fights by itself, and operating movement makes you drive it directly ([the self-fighting tank](#the-self-fighting-tank)). The old address `battle=auto` is the same |
| `to=lat,lon;lat,lon` | The tank passes through the coordinates in order. Seoul's end is Sillim-dong |
| `region=` | Starting zone in Seoul. If not given, Jongno and Gwanghwamun |
| `at=lat,lon` | Passes the map center seen in exploration to the battle. Returning from battle to exploration passes the tank's position. |
| `seed=2` | Draws the random numbers of the tank and enemies only from the seed to reproduce the same battle. Used for tests and frame measurement. Without it, it differs every time |
| `nosmoke=1` | Neither creates nor draws smoke and flames. Used to compare the share smoke takes of a frame. Damage, collapse, debris and sound are unchanged |
| Clock | The map's [timelapse](../design/LIGHTING-EFFECTS-CANON.en.md#timelapse). Turning it moves the time, and pressing the top knob lets time flow. On phones and touch tablets, tap the small clock to unfold it. Dragging the small clock or the knob of the unfolded clock moves it, and dropping it near the default position returns it. Space stays the main gun |
| `debug` | Opens `window.__battle` in the cheat build (`npm run build:cheat`). Not in the production build. `__battle.field.report()` gives totals. Adding `parts=1` draws with the unmerged original parts for pixel comparison |

### Map Battle Controls

- **Log and music.** On desktop the upper left log uses the smaller of 42% of screen width and 440px, up to 18 lines. On phones it uses 31% of screen width (24% below a height of 376px) with 10px text, up to 4 lines. Music and time are placed right above the key guide on desktop, and to the right of the control disc on tablet touch screens. For the positions and how to open them on phones and tablets, follow [Camera and screen](../design/BATTLE-CANON.en.md#camera-and-screen).

- **Going to the main screen.** From 2D and 3D exploration, use the upper right button, and from battle, the [pause screen](../design/BATTLE-CANON.en.md#pause-and-volume) to go to the first screen. Start another mode with the [two buttons on the first screen](../design/UI-CANON.en.md#screen-layout).
- **Always used.** Drive with WASD, arrow keys or the left control disc. Space is the main gun, Q missiles, R sends the target-switch signal. On touch, use the right buttons. Zoom with two fingers.
- **Commands.** Pressing Tab or tapping the command button on a touch screen opens the menu. After lifting your hand, choose with arrow keys, WASD or the cells on screen. Close with Tab, Esc or by pressing outside the menu. Esc and the on-screen `멈춤` (Pause) button [pause the battle](../design/BATTLE-CANON.en.md#pause-and-volume). You may also input a direction twice while holding Tab. On touch, holding the command button, slide more than 48px in one direction, then pause briefly or change direction and slide again. One long slide chooses only the first direction. Presses within 0.35 seconds after pressing a cell changes the screen are not accepted. The first directions are destination (↑), driving (↓), view (←) and fire (→). In driving, choose automatic (↑), direct (↓) or city restore (→). City restore does the same as in the lab and restores buildings, bridges and street fixtures. Pressing Esc while the menu is closed opens the driving menu and pauses the battle until you choose or close. Direct driving saves the choice. [Command Menu Canonical Spec](../design/BATTLE-CANON.en.md#command-menu).
- **Armory.** Open it with the `무장고` (Armory) tab of the operation map or the `무장고` button of the pause screen. Drag to rotate the tank view, zoom with the wheel or two fingers, choose a slot, then `장착` (equip), `해제` (unequip) or `구매` (buy) a secondary weapon and choose that slot's engagement rule among ground, air and dual-purpose. Close with Esc or ×. The 6-barrel rocket fires up to 286m, the farthest among secondary weapons, and after firing six rounds fires six again 0.25 seconds later (2026-12-27 user instruction). Tomahawk, LOCAAS and HAROP cruise missiles climb and then strike from above (2026-12-24 user instruction). [Armory Canonical Spec](../design/BATTLE-CANON.en.md#armory) · [Screen](../../game-map/src/battle/armory.js) · [Weapon list](../../game-mode/src/weapons/catalog.js)
- **Armory saving.** Even when wreckage increases from kills or stronghold scans, only memory changes. A single `flush()` writes one record on the pause screen, opening and closing the armory, loop reset, `visibilitychange`·`pagehide`, and 25 seconds after a change. [Saving rules](../design/BATTLE-CANON.en.md#armory) · [State](../../game-map/src/battle/armory-state.js)
- **Key guide.** The lower left Tab guide disappears once you first choose a command, and the R guide once you first switch target to another enemy. The two records are saved separately in the browser. The remaining key guides stay visible even when the control display hides. The key guide is hidden on phones and touch-control screens.
- **Targets per turret.** Choosing per turret (↓) in fire opens rows for the main gun, missile pods and each slot with a secondary weapon. If the same secondary weapon is in two slots, there are two rows and they change separately. The list stays open after Tab or lifting your hand. Choose a row with ↑↓ (W·S) and change among dual-purpose, ground and air with ←→ (A·D). Pressing a row changes to the next value. Close with Tab, Esc or pressing outside the list. The tank continues fighting and driving while you operate the list.
- **Fire values.** All (↑), ground (→) and air (←) save the same value to every turret. In the per-turret list, dual-purpose is green, ground orange and air sky blue. The grenade launcher and flamethrower can also choose air targets within range. If the values of the main gun, missile pods and currently equipped secondary weapons are mixed, "per turret" is shown beside fire on the first command screen. The next battle reads each turret's value saved in the browser.
- **Done automatically.** Secondary weapon equipping and firing, main gun auto aim, enemy counterattack and waves, aiming by altitude, stabilizer and downtown buildings are on. During auto driving, the control display disappears after 3 seconds without input. The first touch of a hidden button brings the display back. The control disc responds immediately.
- **Lab.** Open and close with L in the cheat build. The developer panel and the F·T·V·E·J·C·B·K keys are used in the lab. To call a fighter jet directly with J, open the lab. Use the panel button to reset position. Secondary weapons moved in the lab are not saved, and closing the lab returns to the loadout saved in the armory.

Register commands with `command.add(direction, { label, value, choices })`. Directions are `up`, `right`, `down`, `left`. `value()` is the current value to show on screen. `choices` is `{ label, value, run }` per direction, shown in orange if `value` equals the current value. A choice with `list: true` opens a list instead of a direction command.

### ARGOS Records

[ARGOS Records Canonical Spec](../design/BATTLE-CANON.en.md#argos-records).

### Manual Tactical Strike

[Manual Tactical Strike Canonical Spec](../design/BATTLE-CANON.en.md#manual-tactical-strike).

### Escort Tanks

Movement and engagement, drop and sortie follow the [Escort Tanks Canonical Spec](../design/BATTLE-CANON.en.md#escort-tanks).

- **Drawing.** Tanks, containers and materials are all made on the loading screen. The four are drawn together by `game-map/src/battle/escort-draw.js`. The matrices of moving groups are written into one texture and read by the shader, so draws do not increase as the number of units grows. Track plates are drawn only for near units. Nothing is drawn before they are called or after all are gone.
- **How to call.** `field.escort.deploy(numbers)` starts the drop. Each time one comes out, `field.escort.onReady(number, position, direction)` is called. From then the battle side moves radar and recoil with `idle(tank, seconds)`. Turning `turretYaw`, `gunPitch`, `auxMgHead` and `slotMod` of `tanks[number]` draws them accordingly, and distance driven is passed to `roll(left, right)`. Setting `soot` to 1 burns it black.
- **Lab.** In the lab of `/game-mode`, rotate the four units and container to view them and replay the four-unit drop.

### Four Languages

[Four Languages Canonical Spec](../design/BATTLE-CANON.en.md#four-languages).

### ARGOS Lines

[ARGOS Lines Canonical Spec](../design/BATTLE-CANON.en.md#argos-lines).

### The Self-Fighting Tank

[The Self-Fighting Tank Canonical Spec](../design/BATTLE-CANON.en.md#the-self-fighting-tank).

### Destination and Waypoints

Pressing ARGOS deploy on the first screen or in Seoul exploration opens the operation map. Press a place or map point to change the start point, and choose one of three routes showing actual road distance or compose your own. If opened from exploration, the current position is chosen first. If 10 seconds pass without input, it departs from Euljiro 3-ga by the middle route. Input stops the countdown. Returning from another app counts 10 seconds anew. On the next deployment you can choose to continue or start over. Smartphones draw the same landscape screen rotated even when held upright. [Built courses and new places](../design/BATTLE-CANON.en.md#built-courses-and-new-places) from the production screen also appear on the same map.

While viewing the operation map, the map tiles of the chosen start point are prepared. Tank and enemy models and shaders are prepared in advance on the first screen. When departure is confirmed, the [opening](#opening) covers the screen, and when the opening ends, battle starts where the tank is waiting.

The desktop operation map uses most of the screen height, shows place names at 13px or more and the stop list at 14px or more.

If a route is chosen during battle, all its waypoints are passed from the beginning even if some places were already visited. Choosing auto driving again continues to the next stop being headed to. When driving directly, entering the waypoint radius scans right away. [On arriving at Sillim-dong or returning to Euljiro 3-ga](../design/BATTLE-CANON.en.md#destination-and-waypoints) you must stop. Even if you came by a route other than the guided one, stopping at a road end within the place radius or at the place center counts the stop time. Sillim-dong completes the scan after 6 seconds and Euljiro 3-ga after 4.5 seconds. The bottom line and both maps show the remaining route.

[Destination and Waypoints Canonical Spec](../design/BATTLE-CANON.en.md#destination-and-waypoints).

Entry, scan completion and exit of ARGOS places are passed with `id`, `tier`, `phase` of `lq:argos-place`. Entering the Han River main stream and Han River bridges sends `lq:argos-water`. Finding the route again sends the distance off the current route (meters) with `lq:argos-route`. When the Sillim-dong final record sends `lq:argos-reboot`, the number of completed laps is passed with `lq:argos-loop` and it departs for Euljiro 3-ga. When a route is applied, after road network calculation, `lq:argos-route-selected` sends once the stop name array `stops` and total distance `km`. The distance is written to one decimal place in km.

### Opening

[Opening Canonical Spec](../design/BATTLE-CANON.en.md#opening).

### River Crossing

[River Crossing Canonical Spec](../design/BATTLE-CANON.en.md#river-crossing).

### Targets and Gun Camera

The gun camera below the small map shows the aimed enemy. When all targets are lost, the window closes. [Targets and Gun Camera Canonical Spec](../design/BATTLE-CANON.en.md#targets-and-gun-camera).

### Enemy Markers

[Enemy Markers Canonical Spec](../design/BATTLE-CANON.en.md#enemy-markers).

### Seoul

[Seoul Battle Terrain Canonical Spec](../design/BATTLE-CANON.en.md#seoul-battle-terrain).

### Camera and Screen

A building hiding the space between the camera and the tank has its whole walls and roof dithered away over about 0.2 seconds, and once fully removed leaves not a single pixel. It is gradually restored when it leaves the line of sight. The camera distance is kept as is. Only buildings that cross places that can fade are drawn with the dithering shader. [Hidden surfaces are not painted](../design/RENDERING-STRATEGY-CANON.en.md#hidden-faces-are-not-colored)

[Camera and Screen Canonical Spec](../design/BATTLE-CANON.en.md#camera-and-screen).

### Measuring Flicker and Camera Distance

[Camera and resolution Canonical Spec](../design/BATTLE-CANON.en.md#camera-and-screen).

```sh
npm run -s build:map
npm run build:cheat
node game-map/tools/battle-flicker.mjs --out .local-data/battle-flicker/after --video
```

Chrome is opened with ANGLE Metal and muted. On the real map, with the same seed and speed 1x, it drives 60 seconds each on Sejong-daero, Gangnam-daero, Seongsu-dong, Jamsil and Gwangju. Specifying a pre-change build folder with `--root` runs the same test. `--places`, `--seconds` and `--seed` change places, time and seed.

Every time the scene is drawn, visibility and instance counts are recorded. Items that turn off or decrease and return to the previous value within 1 second are counted by name. The main picture of the canvas is shrunk to 128×72 and compared three frames at a time. If the mean brightness difference between the frames before and after is under 3, and the middle frame's mean color difference exceeds 6 on both sides and 2.5 times the before-after difference, it is counted as one frame popping. Three frames in which firing or collapse is recorded are excluded from this calculation. Segments where the distance from the camera to the focus point changed more than 5% per second while moving are also counted. The JSON keeps the number of frames drawn, 95th percentile frame interval, resolution scale and errors. `--video` saves the canvas of Sejong-daero and Gangnam-daero at up to 60 frames per second. `--timing` measures frames without reading pixels, scene visibility and the draw list. `--fresh` opens with the saved scale cleared for each place. For each frame of the main picture it records mesh items newly entering the draw list, the number of draw calls, the view angle and CPU time. `--ratio` fixes the pixel ratio to measure starting scale candidates. `--inspect` puts the three frames (before, middle, after) of a popping scene into one file and records whether there was an explosion in between. Navigation lights are excluded from the tally. Muzzle effects and the number of times different units used the same mesh are written separately. The rest is tallied by unit type or facility name and cause, and it checks whether visibility, shape or count of the main screen changed while drawing the gun camera.

### 60 Frames

[60 Frames Canonical Spec](../design/BATTLE-CANON.en.md#60-frames).

### Waves

[Waves Canonical Spec](../design/BATTLE-CANON.en.md#waves).

### Where It Meets the Map

The map build (`game-map/vite.config.js`) swaps only the two files `compat/three.js` and `scene.js` of this folder for those in `game-map/src/battle`. The other modules are the same code as the original screen. When `field.ready` of `src/field/hook.js` is true, the original modules ask the map for height, buildings and enemy paths.

The map screen, battle and draft are placed on one page, and battle preparation finishes during exploration. So the draft's buttons are looked up only inside the draft control panel (`ui/original-keys.js`). Rules in `style.css` that use only element names such as `button` or `body` apply only inside the draft page (`data-original` on `html`), battle (`data-battle` on `body`), the operation map and the armory. The exploration screen's font, button size and cursor do not change even after battle preparation finishes. [Test](../../game-map/src/shared-page.test.js)

| File (`game-map/src/battle/`) | Contents |
| --- | --- |
| `index.js` | Preparation and one step. Creates the buffers and shaders of units, debris and tiles on the loading screen |
| `hooks.js` | Where it meets the tiled map: tiles standing and closing, collapsed building numbers, lost cars, broken bridges. Car positions and places people should avoid are plugged in on deploy and removed on exit |
| `three.js` · `scene.js` | Materials that keep the original color values within the map's color management, battle camera and groups |
| `shadow.js` | Draws moving objects each frame over a copy of the map's sun shadow map |
| `merge.js` · `units.js` | Merging parts of tank and enemies, pooling enemies out |
| `batch.js` · `sprites.js` | Drawing debris, shells, casings, shock waves and smoke with instancing |
| `ground.js` | Height, water, line of sight, surrounding buildings |
| `ruins.js` | Order in which buildings are hit and collapse, buildings when tiles open and close, connecting restore to the names battle calls |
| `ruin-cut.js` · `ruin-parts.js` · `ruin-tiers.js` · `cut.js` | Gathering the parts of one building, cutting at floor heights, list of detached buildings |
| `clip.js` · `tier-planes.js` | Clipping triangles by planes, heights dividing floors. Used by both the screen and worker threads |
| `cut-ahead.js` · `cut-worker.js` · `cut-job.js` | [Cutting in advance in worker threads](../design/BATTLE-CANON.en.md#large-buildings-are-cut-in-advance) large dedicated models |
| `ruin-mounts.js` · `ruin-paint.js` | 64 sets borrowed by detached buildings, geometry and materials for destruction |
| `ruin-merged.js` · `ruin-landmarks.js` | Erasing and restoring a building's range in merged meshes, buildings with their own models |
| `ruin-queue.js` · `ruin-book.js` | Collapse order, records of collapsed buildings |
| `ruin-rubble.js` · `ruin-frame.js` | Debris and concrete skeleton where buildings collapsed |
| `building-record.js` | Building records and points on the building axis used by battle |
| `crumble.js` | Connecting ramming, collapse and grinding to the names battle calls |
| `crumble-push.js` · `hold.js` | Steps pushed by the tank and escort tanks, holding time |
| `crumble-fall.js` | Records while detached floors are crushed and settle |
| `fall-takes.js` | Precomputed floor postures |
| `crumble-grind.js` | Grinding remaining debris with the tracks |
| `crumble-dust.js` · `crumble-outline.js` | Dust, pieces and cracks when breaking, picking positions from outlines |
| `flames.js` | Muzzle and impact flames and dirt plumes |
| `flat-car.js` | Shape of a run-over car |
| `drivers.js` · `driver-*.js` · `driving.js` | State and movement of civilian vehicles, values and calculations |
| `torn.js` | Broken walls, rebar and partition walls where floors split |
| `dust.js` | Pictures, buffers and shaders of dust, small pieces and cracks |
| `models.js` | Where buildings with dedicated models are broken |
| `recoil.js` | Vibration of the three main guns |
| `decks.js` · `deck-spans.js` · `deck-picture.js` · `deck-fall.js` · `strips.js` · `strip-shape.js` | Dividing bridges and viaducts into spans, cutting and falling |
| `pier-stand.js` · `pier-ram.js` | Positions and collapse of bridge piers, pushing and going around |
| `start.js` · `han.js` | Seoul start position, Han River bridges |
| `streets.js` · `street-*.js` · `felled-trees.js` · `fallen-fixtures.js` · `crushed-cars.js` | Trees, streetlights, utility poles, traffic lights, signs, guardrails, cars, people |
| `contact-shades.js` | Contact shadows |
| `roads.js` · `roads-worker.js` | Connecting roadway paths, enemy appearance and movement |
| `road-trail.js` · `deck-line.js` | The path our tank has traveled and discarding ahead of breaks, the centerline of decks more than 60m without a roadway line |
| `../mapped/way-floors.js` | The floor a waypoint stands on (height of ground or deck), whether the floor continues between two points |
| `field.js` · `tally.js` | Connecting functions the original asks for, camera distance, totals and auto driving |

### How the Tank and Enemies Are Drawn

The original tank is 396 part meshes. Masses that move together (hull, turret, main gun, each barrel, each secondary weapon) are merged into one mesh, and the color, roughness, metal and emission values that differ per part are read from a table texture and drawn with one material. Wheels are turned in the vertex shader by the distance the track has rolled. On screen these masses and track plates are joined again and drawn [within 12 draw calls](../design/RENDERING-STRATEGY-CANON.en.md#how-the-player-tank-is-drawn). The tank's shape, normal, UV and material values are the same as the original. Enemies merge the unit types of the [unit automaton](#unit-automaton) the same way per category and share geometry.

### Destruction

[Destruction Canonical Spec](../design/BATTLE-CANON.en.md#destruction).

### Ramming and Collapse

[Ramming and Collapse Canonical Spec](../design/BATTLE-CANON.en.md#ramming-and-collapse).

### Muzzle and Impact Flames

[Rules for muzzle and impact](../design/BATTLE-CANON.en.md#battle-sound-effects-and-fire).

These were matched by looking at Wikimedia Commons photos. From [M1A1 firing](https://commons.wikimedia.org/wiki/File:M1-A1_Abrams_Fire.jpg) we took the flame that stretches and tears out for the length of the hull; from [CALFEX tank firing](https://commons.wikimedia.org/wiki/File:CbR_IV_CALFEX_150625-A-BS310-187.jpg), orange fragments turning straight into black smoke; from the [5-inch naval gun](https://commons.wikimedia.org/wiki/File:5-54-Mark-45-firing.jpg), the jet that shoots out ahead of the smoke; from [Wichita's broadside](https://commons.wikimedia.org/wiki/File:USS_Wichita_(CA-45)_firing_broadside_c1944.png), the continuous gun smoke; and from the [.50 machine gun](https://commons.wikimedia.org/wiki/File:US_Navy_070822-F-8678B-105_Builder_Constructionman_Apprentice_Jonathan_Dibiasi_lights_up_the_night_sky_with_the_M2_.50-caliber_machine_gun_while_Steelworker_Constructionman_Apprentice_Steven_A._Amador_provides_cover_with_his_M1.jpg), the long pointed muzzle flash.

### Civilian Vehicles

[Civilian Vehicles Canonical Spec](../design/BATTLE-CANON.en.md#civilian-vehicles).

### Values Chosen Because the Original Has None

[Values Chosen Because the Original Has None Canonical Spec](../design/BATTLE-CANON.en.md#values-chosen-because-the-original-has-none).

### Progress News

[Progress News Canonical Spec](../design/BATTLE-CANON.en.md#progress-news).

## Comparison with the Original

Adding `?debug` opens `window.__lq` (scene, camera, renderer). The original and the new version are captured at the same moment with the same random seed and virtual clock, and the pixel difference is measured.
