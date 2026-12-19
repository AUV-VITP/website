# Site data

The simulation page, the project blueprints and the article images come from the `isonavi` and `isonavi-rov` repos. These scripts turn its logs and CAD into the small files in `public/data`, `public/models`, `public/drawings` and `public/assets`. You only need them if the simulator, mission log or CAD changes.

```bash
export AUV_WORK=/some/scratch/dir AUV_SITE=$PWD
mkdir -p $AUV_WORK/org $AUV_WORK/out/web
git clone --depth 1 https://github.com/AUV-VITP/isonavi $AUV_WORK/org/isonavi
git clone --depth 1 https://github.com/AUV-VITP/isonavi-rov $AUV_WORK/org/isonavi-rov
pip install cadquery trimesh numpy scipy pillow contourpy

for w in 0 1 2 3; do python scripts/data/pings.py $w 4 & done; wait   # replay every logged ping
python scripts/data/pack.py    # soundings, riverbed, track, sonar frames
python scripts/data/chart.py   # nautical chart artwork
python scripts/data/art.py     # sonar stills
for v in side top front; do for k in auv rov; do python scripts/data/drawings.py $k $v & done; done; wait   # hidden-line views from the STEP files
python scripts/data/simplify.py auv-side auv-top auv-front rov-side rov-top rov-front
python scripts/data/glb.py     # CAD to GLB, then compress-glb.mjs
cp $AUV_WORK/out/web/* public/data/ && mv public/data/isonavi-1.glb public/models/
```

`compress-glb.mjs` reads `../out/vehicle_raw.glb` relative to where it runs and needs `@gltf-transform/core`, `/extensions`, `/functions` and `meshoptimizer`.

`scripts/export_glb.py` is the exporter for the previous site's 3D model. This site uses `scripts/data/glb.py`.

## The lab

Nothing here needs the project repos.

```bash
AUV_SITE=$PWD python scripts/data/surfaces.py   # sand, rock, grime, simulated caustics
AUV_SITE=$PWD python scripts/data/panels.py     # wall panels, deck plates, hull plating
sh scripts/data/bake.sh                         # light inside the lab
```

`door.ts` is the 3D model behind `public/assets/door-l.webp` and `door-r.webp`; how to render it is in the comment at the top.
