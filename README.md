# Roma · Urbs Aeterna

Rome wasn't built in a day. This site is a 3D model of the city as it stood around AD 320, under Constantine. You can orbit it, zoom in and explore: the seven hills, the Tiber, the Aurelian Walls, about 15,000 houses and apartment blocks, and the great monuments, from the Colosseum and the Forum to the Pantheon, the baths and the aqueducts.

```bash
pnpm install
pnpm dev      # http://localhost:3000
pnpm server   # the game server, for a life in the shared city (:3124)
```

The sky view and the walk need only the site. A life needs the game server too: it keeps the lives and the shared clock, and puts players in the same streets.

The city is lived in. About 25,000 people fill the streets, the Forum, the bath gardens and the consular roads, each on their own hours. Bread queues form at the dole steps at dawn, porters carry grain sacks at the Emporium quay, litters run in the morning, and carts only enter after the tenth hour, as the law required. On days of games the Circus Maximus fills with racegoers. Click anyone to meet them: name, trade, pay, origin and what they are doing at that hour. You can also follow them through the streets.

**The economy** panel runs a day-by-day model of the grain supply. Ships come from Africa and Egypt to Portus while the sea is open, barges take three days up the Tiber, and the grain fills the granaries and goes out as the free bread dole and to the markets. Market prices start from Diocletian's Edict (AD 301) and move with supply, alongside the Edict's wages and the Regionary Catalogues' counts of the city. The calendar is Roman (Kalends, Nones, Ides, festivals), starting on 21 April AD 320. Letting the day pass runs on through the night into the next day, and the crowds, barges and queues follow the economy.

**A visit begins on foot**, in Artifact, the city's museum, on the slope above the Colosseum. The front page stands over the hall itself: **Start walking** (or the first step) puts it away, **See it from above** rises to the view from the sky, and **Live in Rome** starts a life when the game server answers. In the hall, six exhibits (models of the Colosseum, the Forum, the Pantheon, the Circus Maximus, the Baths of Caracalla and the gladiator school on plinths) take you straight to their monument with **E**, and the portico opens onto the streets. A link to a monument or a view (`#landmark=…`, `#view=…`) opens in the sky instead.

The museum's walls carry advertising placements in three shapes: a 16:9 screen facing the door (12.8 × 7.2 m, for a 1920 × 1080 image), three 9:16 boards and five 1:1 ones. What hangs there is read at runtime from `public/ads/ads.json`, so it changes without a rebuild:

```json
{
  "contact": "mailto:ads@example.com",
  "slots": {
    "hall-screen": {
      "image": "/ads/hall-screen.jpg",
      "href": "https://example.com",
      "sponsor": "Example",
      "alt": "What the picture shows"
    }
  }
}
```

Slot ids: `hall-screen` (16:9); `west-1`, `west-3`, `east-2` (9:16); `west-2`, `east-1`, `east-3`, `door-west`, `door-east` (1:1). Images go in `public/ads/` (or anywhere serving them with CORS allowed). In front of a booked placement **E** opens its link in a new tab; an empty one shows its size and pixel dimensions, and **E** opens `contact`, if set, to book it.

Controls in the sky: drag to rotate, right-drag (or two fingers) to pan, scroll or pinch to zoom. Click a monument to fly to it and read its story, or press **Begin the tour** to visit all 19 in turn (← → to step, Esc to close). The slider at the bottom right sets the time of day, shown in Roman hours; ▶ lets the day pass from dawn to dusk, when lamps come on in the windows.

From the sky, **Walk the streets** comes back down where you left off (or into the museum), on foot, as a citizen in a tunic. W A S D or the arrow keys walk, Shift runs, Space jumps, dragging looks around and scrolling zooms. On a phone or tablet a pad at the bottom left walks (press an arrow or slide the thumb), **Run** switches running on and off, **Jump** jumps, dragging looks around and a pinch zooms; whatever **E** or **R** would do appears as a button to tap. Esc or **Back to the sky** rises up over the same spot. You bump into houses, walls, trees and monuments, climb steps and stairs, cross the bridges and wade only to the water's edge. Near you, the city's crowd becomes full figures: men in knee-length tunics, women in long ones, dressed in the colours of their trades, walking their rounds, standing about and talking.

The Colosseum can be entered. Four gates on the axes lead through the ring corridors under the seats to the arena. Stairs in the corridors climb to the vomitoria, the passages that open onto the seats. Twelve of them serve the lowest two ranks. The seats are stepped rows you can climb, and on any row **E** takes a seat facing the arena.

East of it on the Via Labicana stands the Ludus Magnus, the great gladiator school. It has gates from the street and from the Colosseum's side, and a courtyard with a fountain in each corner, ringed by porticoes and the gladiators' cells. In its small arena, gladiators drill at wooden posts and spar in pairs with wooden swords while their trainers walk among them. Stairs at either side climb to the seats, where **E** sits you down to watch.

**Live in Rome** (under Walk the streets) starts a life of your own. You choose a name, a man or a woman, skin, hair and where you come from, and arrive at the Emporium quay at dawn with 30 denarii. The porters' guild hires at the measurers' table: **E** lifts a sack of wheat from the barges, and handing it over at the table pays 2 denarii. Hunger and tiredness rise as the hours pass (carrying tires you faster); a loaf from a bakery costs what the grain economy says that morning, and **F** eats it. Rent a room in an insula near the quay for 21 denarii a week, and in the evening **E** at its door ends the day: a summary of what you carried, earned and spent, then the next morning in your room. Without a room you sleep rough and wake tired. An arrow in the card points to the next thing to do.

The city is shared. Every life lives by one clock, a game hour a real minute from dawn to dusk (12.6 minutes a day), and the night falls for everyone at once: whoever has gone up to bed in their room wakes rested, the rest have slept rough. Players are spread across instances of the city of up to 100 each (Roma, Roma II, …); in yours you see the others walking, carrying, sitting in the Colosseum, with their names over their heads, and **Enter** talks to them all, the line also showing over the speaker's head. The server keeps the life (**Continue as …** on any visit from the same browser); the browser only asks, and the server's rules decide from where it saw you last.

There is a second trade, mornings only: the baker by the Emporium (**R** at his counter) hires hands to carry baskets of bread to his customers round about, paying more for the longer rounds, and sells to them at half price. **T** (or **Travel**) opens a list of your own places (your room, the quay, the baker's, the customer waiting for bread) and the city's monuments: walking there costs the hunger and tiredness the way would, or bearers carry you in a hired litter for a few denarii and you arrive rested. Nobody gets there after dark, and a sack of the guild's stays on the quay.

Links combine keys in the hash, for example `#landmark=colosseum&hour=18.7`:

- `landmark=pantheon` opens a monument (the address bar follows the selection).
- `hour=8.5` sets the time of day (clock hours, 6.4 to 19).
- `day=40` sets the date, as days after 21 April AD 320 (the address bar follows the economy).
- `view=x,y,z,targetX,targetY,targetZ` sets an exact camera (metres from the Forum).
- `walk` opens the page in the streets.
- `quality=high`, `low` or `off` pins the rendering quality, which otherwise adapts to the device's frame rate. `debug` logs draw calls and triangles per frame to the console.

## How it is built

Next.js (App Router) with React Three Fiber and drei. All 3D code lives in `src/city/` and loads in the browser only, in its own chunk (`CityLoader.tsx`). Every shape is made in code, with no model or texture files, except the bodies of the walker and the townspeople near him (see `walk/`).

- `data/`: the city plan, in metres from the Forum (+x east, +z south). Hills and the Tiber (`layout.ts`), roads, walls and gardens (`city.ts`), ground kept clear for the monuments (`footprints.ts`), label names (`places.ts`), and each monument's history and best viewpoint, in tour order (`landmarks.ts`).
- `world/`: the land and the city's frame. `heightfield.ts` computes the terrain once into a grid that everything else samples, so buildings sit exactly on the visible ground. Also the Tiber, roads and bridges, the wall circuit (`wallPath.ts`, `Walls.tsx`), the place labels' projection (which hides labels that would collide), and the light: `sun.ts` gives the sun's path and colour for any hour, `Atmosphere.tsx` moves the sky, haze and shadow map with it (the shadow map follows the camera and tightens as it closes in), and `Effects.tsx` is the post-processing.
- `districts/`: `generateDistricts.ts` is a pure, seeded function that lays out blocks, lots and buildings (insulae, atrium houses, warehouses, villas) and garden trees. `Districts.tsx` draws them as instanced meshes in 2 km tiles (so tiles off screen are skipped), with windows, and their lamps at dusk, drawn in the shader.
- `kit/`: the builder that merges a monument's parts into one mesh per material, and the architectural vocabulary: columns, temples, porticoes, arcades swept along curves, vaults, domes, triumphal arches.
- `landmarks/`: one build function per monument, in its footprint's frame (`arenas.ts`, `heart.ts`, `monuments.ts`), plus the aqueducts. The Colosseum's plan is its own module (`colosseumPlan.ts`). It holds the stepped seating, the ring walls, gates and vomitoria as positions measured out from the arena ellipse, and the builder and the walker both read it. The Ludus Magnus works the same way (`ludusPlan.ts`, `ludus.ts`), and its plan also places the gladiators, and so does the museum (`artifact.ts`, from `artifact/plan.ts`). The ground under each footprint is levelled into a terrace. Each monument is picked through one invisible box rather than its triangles, and `Highlight.tsx` outlines the hovered and selected ones on the ground.
- `economy/`: the Roman calendar and sailing season (`calendar.ts`), the period's figures with sources (`data.ts`), and `simulate.ts`, a pure, seeded day-by-day model of grain, oil, wine and prices.
- `people/`: `generatePeople.ts` places every agent on a straight walk (along the lanes between district blocks, the roads, the Forum, baths, Circus and quay), with the hours they are out and the group whose numbers the economy sets. `People.tsx` draws them as instanced figures, carts and litters, moved entirely in the vertex shader. It samples the terrain grid as a texture, so CPU-side copies of the same sums (`motion.ts`) are only needed to pick or follow one person. `identity.ts` gives each person a name, trade and story; `Boats.tsx` puts the barges on the river and the quay at the Emporium.
- `state/`: a tiny external store shared by the canvas and the page: what is hovered and selected, the tour, the economy, the person picked.
- `camera/`: orbit controls that keep the camera and its focus point above the ground, and fly to the selected monument. A lens shift keeps the monument clear of the info panel.
- `walk/`: walking the streets. The bodies are CC0 characters and an animation library by [Quaternius](https://quaternius.com), built into `public/models/citizen.glb` (a man, with the clips) and `citizen-female.glb` (a woman, who plays his clips) by `scripts/build-citizen.mjs` (see the script for the packs to download). `body.ts` dresses them: tunics made in code to fit each body, taking their bone weights from the body beneath, and a skin tone, hairstyle and cloth colour. `Citizen.tsx` is the walker; `Townspeople.tsx` draws the agents near the walker as full figures, from a fixed set of bodies re-dressed as people come and go, at the same places as the instanced crowd, which leaves them out (a radius uniform in `People.tsx`). `seats.ts` finds a seat on the Colosseum's rows. Collision with Rapier (`physics.ts`): no hand-made collision model, but the triangles of every mesh flagged solid (`solid.ts`), cut into 128 m cells and built only around the player, with Rapier's kinematic character controller sliding the player's capsule along walls and up steps. Plain TypeScript, so a game server can run the same movement. `Walker.tsx` reads the keys and the pointer, moves the stand-in figure and keeps the camera behind it, out of walls; `player.ts` shares where the player is with the light and the sky camera.
- `life/`: a life in the city. `model.ts` is the rules as plain TypeScript (the character, purse and ledger, hunger and rest, actions such as lifting a sack or renting a room, the passing hours and the night), so a game server can later run the same rules and own the purse. `places.ts` finds where things happen: the barges and measurers on the quay, an insula door, the baker's and his customers' doors, and the bakeries at the head of each bread queue. `travel.ts` lists where you can go in one move, with a spot on open ground by each monument. `interact.ts` says what **E** (and **R**) does where you stand, `objective.ts` what to do next, `context.ts` works out what the rules need about where you stand, `clock.ts` is the shared world's time, `store.ts` mirrors the life the server holds and sends what the player asks, and `LifeProps.tsx` draws the sack piles, the measurers' table, the bakery counters and the marker.
- `artifact/`: the museum where visits begin. `plan.ts` places its hall, the ad slots and the exhibits; `Museum.tsx` hangs the placements (booked creatives from `ads.json` through `ads.ts`, placeholders otherwise), the exhibits' placards and the name over the door; `interact.ts` says what **E** does in front of each.
- `net/`: talking to the game server. `protocol.ts` is every message, both ways (shared with the server); `socket.ts` the connection and the guest account's token; `presence.ts` the other players, drawn a little in the past and blended between snapshots by `walk/Others.tsx`.
- `ui/`: the front page (`Landing.tsx`: over the museum on arrival, the menu in the sky, with the monument list), compass, place labels, info panel, tour controls, hover tooltip and time of day, as ordinary DOM on top of the canvas.

## The game server

`server/` is a Node process beside the site (which stays a static page), run with `pnpm server` (`server:watch` to restart on changes). It loads the same city code as the browser (the generated people, the places, the grain economy) and holds every life, applying the rules of `life/model.ts` itself: the browser sends where its player is ten times a second and what it wants to do, and the server works out the context (the place underfoot, the time, the price of bread) from where it last saw the player, refusing moves faster than anyone can run. Ten times a second it sends each player the others within 300 m. `game.ts` is the players, instances and clock; `db.ts` the storage: PostgreSQL, through `pg` with `DATABASE_URL` set, otherwise an embedded Postgres (PGlite) in `server/.data/` so development needs no database server. A life is stored whole, and every coin in or out is also written once to an append-only ledger.

Settings: `PORT` (3124), `CLIENT_ORIGINS` (the sites allowed to connect), `DATABASE_URL`, `WORLD_EPOCH` (when day 0 began), `INSTANCE_CAPACITY` (100); and for the site, `NEXT_PUBLIC_GAME_SERVER`, the game server's public address, read when the site is built (use `https://` for a site on https). Unset, the site looks for it on port 3124 of the machine serving the page in development, and a deployed site runs without one: the walk works, lives are not offered. A deployed site never tries `localhost`, which would be the visitor's own device and makes browsers ask permission to reach "other apps and services".

## Roadmap

1. ~~Ground: hills, Tiber, sky, camera~~
2. ~~Fabric: walls, roads, generated districts~~
3. ~~Landmarks: Colosseum, Circus Maximus, Forum, Capitoline temple, Pantheon, palaces, baths, aqueducts~~
4. ~~Interaction: select a landmark, fly to it, read its history, guided tour~~
5. ~~Polish: post-processing, time of day, label decluttering, performance pass~~
6. ~~Life: people, carts, barges, and the grain economy~~
7. The game, a life in Rome shared with other players:
   1. ~~Walking the city: on foot, the Colosseum and the Ludus Magnus inside, the crowd as full figures, touch controls~~
   2. A life: a character of your own, a trade to work at, denarii earned and spent on bread and a room, saved between visits (begun: porter and baker's hand at the Emporium, travel across the city; more trades to come)
   3. Other players: a Socket.IO server with the city split into instances, presence and chat, accounts and saves in PostgreSQL with Redis; hosted on AWS behind Cloudflare; quick on phones (begun: the server, instances, the shared clock, presence, chat, guest accounts in PostgreSQL)
   4. The games: shows in the Colosseum and training at the Ludus, on the city's calendar, watched together
   5. Horses, and racing in the Circus Maximus
   6. Fighting in the arena, kept non-graphic
