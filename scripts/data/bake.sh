#!/bin/sh
# Re-light the inside of the lab. Run this from the repo after changing src/scripts/lab/interior.ts.
#   sh scripts/data/bake.sh [samples]     16 is a quick draft, 64 or more for the real thing (a few minutes)
# Needs a C++ compiler, and Python with numpy, scipy and pillow.
set -e
T=$(mktemp -d); export AUV_SITE=$PWD
npx esbuild scripts/data/bake-export.ts --bundle --platform=node --format=esm --outfile="$T/export.mjs" --log-level=error
node "$T/export.mjs" "$T/scene.bin"
${CXX:-c++} -O3 -ffast-math -std=c++17 -pthread scripts/data/bake.cpp -o "$T/bake"
"$T/bake" "$T/scene.bin" "$T/out.bin" "${1:-64}" 6
python3 scripts/data/bake-finish.py "$T/scene.bin" "$T/out.bin"
rm -r "$T"
