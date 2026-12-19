# AUV VIT Pune website

Built with [Astro](https://astro.build) and three.js. Needs Node 22.12 or newer.

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # static site in dist/
npm run preview  # serve the build
```

## Editing

| To change | Edit |
| --- | --- |
| Team members and photos | `src/data/team.ts`, photos in `public/team/` |
| Articles | add an `.mdx` file to `src/content/deep-dive/` (copy one that's there). `draft: true` keeps it out of the build |
| Homepage text | `src/components/Journey.astro`. Each panel says when it appears, in screens of scrolling |
| Quick tour | the text is in `src/pages/tour.astro`, the seabed in `src/scripts/lab/tour.ts` |
| Projects and roadmap | `src/components/Projects.astro`, `Road.astro` |
| Colours and type | the top of `src/styles/global.css` |

## How it's put together

The homepage is one walk through an underwater lab, drawn on a single canvas. `src/scripts/lab/journey.ts` turns the scroll position into a place on the walk.

| Part | Code in `src/scripts/lab/` |
| --- | --- |
| Open water, sand, caustics | `water.ts`, `world.ts`, `station.ts` |
| Passage and rooms | `interior.ts` (geometry), `inside.ts` (materials, glass, reflections, displays) |
| Workshop build | `rig.ts`, `auv.ts` |
| Fly a mission | `mission-room.ts`, `sites.ts` |
| Writing in the sand | `writing.ts` |
| Light shafts, bloom, blueprint view | `compositor.ts`, `kit.ts` |

- Clicking a door on the homepage walks the camera into that room (`ROOMS` in `journey.ts`). Every other page change uses the pair of doors in `src/layouts/Base.astro`, driven by `src/scripts/site.ts`. A new page needs a name in `src/data/rooms.ts`.
- The sea and the lab share one set of coordinates. The sea is drawn first and the lab over it, so the windows show the real scene outside.
- Light inside the lab is traced ahead of time. After changing `interior.ts`, run `sh scripts/data/bake.sh` or the lighting won't match.
- The white AUV and the lab are illustrations made for this site. isonavi-1 and isonavi-rov appear on the Projects and Simulation pages, using the real CAD and mission log.
- Without WebGL the homepage falls back to plain text sections.

## Deploy

Cloudflare Workers static assets, serving `dist/`. `wrangler.jsonc` sets `build.command` to `npm run build`, so `npx wrangler deploy` builds the site before uploading it. The Cloudflare build command can stay empty.

## Where to change things

- **Build log, build plan and competition dates:** `src/data/log.ts`. Newest log entry first. Set `status` on a competition once the team has decided to enter.
- **Sponsors and costs:** `src/data/sponsors.ts`. Logos go in `public/sponsors/`; the "Supported by" section appears once the list has an entry.
- **Rooms, doors and the order of the "next room" links:** `src/data/rooms.ts`. The door pictures are in `public/rooms/`.
- **Hands-on figures in articles:** `src/components/hands/`, used inside the `.mdx` files.
- **Sound:** `src/scripts/sound.ts`. It is made in the browser, off by default, and remembers the visitor's choice.
- **Lighter 3D for phones and slower computers:** `lite` in `src/scripts/three-kit.ts`. Add `?lite=1` or `?lite=0` to an address to force it. The smaller textures are in `public/textures/s/`.
- **First picture on the homepage:** `public/rooms/open.webp` and `openm.webp` (phones). Retake them if the outside of the lab changes.
