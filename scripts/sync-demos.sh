#!/usr/bin/env bash
# Copy each project's built static demo into demos/<name>/.
# Build the demos in their own repos first; this script only copies.
# Override the projects folder with PROJECTS_DIR=/path/to/projects.
set -euo pipefail
IFS=$'\n\t'

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
projects_dir="${PROJECTS_DIR:-$HOME/Projects}"
demos_dir="$repo_root/demos"

# name|candidate source dirs (first existing one wins), space-separated
sources=(
  "market-pulse|market-pulse/dist/static-demo"
  "paved-road-ai|paved-road-ai/agent/dist/static-demo paved-road-ai/dist/static-demo"
  "secure-landing-zone|secure-landing-zone/console/dist"
)

missing=0
declare -a plan=()
for entry in "${sources[@]}"; do
  name="${entry%%|*}"
  found=""
  IFS=' ' read -r -a candidates <<< "${entry#*|}"
  for rel in "${candidates[@]}"; do
    if [[ -f "$projects_dir/$rel/index.html" ]]; then
      found="$projects_dir/$rel"
      break
    fi
  done
  if [[ -z "$found" ]]; then
    echo "error: no built demo for $name. Looked for index.html in:" >&2
    for rel in "${candidates[@]}"; do echo "  $projects_dir/$rel/" >&2; done
    missing=1
  else
    plan+=("$name|$found")
  fi
done

if (( missing )); then
  echo "error: build the missing demo(s) first; nothing was copied." >&2
  exit 1
fi

for entry in "${plan[@]}"; do
  name="${entry%%|*}"
  src="${entry#*|}"
  dest="$demos_dir/$name"
  rm -rf -- "$dest"
  mkdir -p -- "$dest"
  cp -R -- "$src/." "$dest/"
  echo "synced $name <- $src"
done

echo "done. Review with: git status demos/"
