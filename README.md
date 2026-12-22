# Roma · Urbs Aeterna

Rome wasn't built in a day. This site is a 3D model of the city as it stood around AD 320, under Constantine. You can orbit it, zoom in and explore: the seven hills, the Tiber, the Aurelian Walls, about 15,000 houses and apartment blocks, and the great monuments, from the Colosseum and the Forum to the Pantheon, the baths and the aqueducts.

```bash
pnpm install
pnpm dev      # http://localhost:3000
```

The city is lived in. About 25,000 people fill the streets, the Forum, the bath gardens and the consular roads, each on their own hours. Bread queues form at the dole steps at dawn, porters carry grain sacks at the Emporium quay, litters run in the morning, and carts only enter after the tenth hour, as the law required. On days of games the Circus Maximus fills with racegoers. Click anyone to meet them: name, trade, pay, origin and what they are doing at that hour. You can also follow them through the streets.

**The economy** panel runs a day-by-day model of the grain supply. Ships come from Africa and Egypt to Portus while the sea is open, barges take three days up the Tiber, and the grain fills the granaries and goes out as the free bread dole and to the markets. Market prices start from Diocletian's Edict (AD 301) and move with supply, alongside the Edict's wages and the Regionary Catalogues' counts of the city. The calendar is Roman (Kalends, Nones, Ides, festivals), starting on 21 April AD 320. Letting the day pass runs on through the night into the next day, and the crowds, barges and queues follow the economy.

Controls: drag to rotate, right-drag (or two fingers) to pan, scroll or pinch to zoom. Click a monument to fly to it and read its story, or press **Begin the tour** to visit all 18 in turn (← → to step, Esc to close). The slider at the bottom right sets the time of day, shown in Roman hours; ▶ lets the day pass from dawn to dusk, when lamps come on in the windows.

Links combine keys in the hash, for example `#landmark=colosseum&hour=18.7`:

- `landmark=pantheon` opens a monument (the address bar follows the selection).
- `hour=8.5` sets the time of day (clock hours, 6.4 to 19).
- `day=40` sets the date, as days after 21 April AD 320 (the address bar follows the economy).
- `view=x,y,z,targetX,targetY,targetZ` sets an exact camera (metres from the Forum).
- `quality=high`, `low` or `off` pins the rendering quality, which otherwise adapts to the device's frame rate. `debug` logs draw calls and triangles per frame to the console.

## How it is built

Next.js (App Router) with React Three Fiber and drei. All 3D code lives in `src/city/` and loads in the browser only, in its own chunk (`CityLoader.tsx`). Every shape is made in code: there are no model or texture files.

- `data/`: the city plan, in metres from the Forum (+x east, +z south). Hills and the Tiber (`layout.ts`), roads, walls and gardens (`city.ts`), ground kept clear for the monuments (`footprints.ts`), label names (`places.ts`), and each monument's history and best viewpoint, in tour order (`landmarks.ts`).
- `world/`: the land and the city's frame. `heightfield.ts` computes the terrain once into a grid that everything else samples, so buildings sit exactly on the visible ground. Also the Tiber, roads and bridges, the wall circuit (`wallPath.ts`, `Walls.tsx`), the place labels' projection (which hides labels that would collide), and the light: `sun.ts` gives the sun's path and colour for any hour, `Atmosphere.tsx` moves the sky, haze and shadow map with it (the shadow map follows the camera and tightens as it closes in), and `Effects.tsx` is the post-processing.
- `districts/`: `generateDistricts.ts` is a pure, seeded function that lays out blocks, lots and buildings (insulae, atrium houses, warehouses, villas) and garden trees. `Districts.tsx` draws them as instanced meshes in 2 km tiles (so tiles off screen are skipped), with windows, and their lamps at dusk, drawn in the shader.
- `kit/`: the builder that merges a monument's parts into one mesh per material, and the architectural vocabulary: columns, temples, porticoes, arcades swept along curves, vaults, domes, triumphal arches.
- `landmarks/`: one build function per monument, in its footprint's frame (`arenas.ts`, `heart.ts`, `monuments.ts`), plus the aqueducts. The ground under each footprint is levelled into a terrace. Each monument is picked through one invisible box rather than its triangles, and `Highlight.tsx` outlines the hovered and selected ones on the ground.
- `economy/`: the Roman calendar and sailing season (`calendar.ts`), the period's figures with sources (`data.ts`), and `simulate.ts`, a pure, seeded day-by-day model of grain, oil, wine and prices.
- `people/`: `generatePeople.ts` places every agent on a straight walk (along the lanes between district blocks, the roads, the Forum, baths, Circus and quay), with the hours they are out and the group whose numbers the economy sets. `People.tsx` draws them as instanced figures, carts and litters, moved entirely in the vertex shader. It samples the terrain grid as a texture, so CPU-side copies of the same sums (`motion.ts`) are only needed to pick or follow one person. `identity.ts` gives each person a name, trade and story; `Boats.tsx` puts the barges on the river and the quay at the Emporium.
- `state/`: a tiny external store shared by the canvas and the page: what is hovered and selected, the tour, the economy, the person picked.
- `camera/`: orbit controls that keep the camera and its focus point above the ground, and fly to the selected monument. A lens shift keeps the monument clear of the info panel.
- `ui/`: the title, compass, place labels, monument list, info panel, tour controls, hover tooltip and time of day, as ordinary DOM on top of the canvas.

## Roadmap

1. ~~Ground: hills, Tiber, sky, camera~~
2. ~~Fabric: walls, roads, generated districts~~
3. ~~Landmarks: Colosseum, Circus Maximus, Forum, Capitoline temple, Pantheon, palaces, baths, aqueducts~~
4. ~~Interaction: select a landmark, fly to it, read its history, guided tour~~
5. ~~Polish: post-processing, time of day, label decluttering, performance pass~~
6. ~~Life: people, carts, barges, and the grain economy~~
