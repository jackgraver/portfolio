#!/usr/bin/env bash
# Rebuilds src/assets/fonts from the full fonts. Needs fonttools and brotli (pip install fonttools
# brotli) and the fontsource packages (npm i --no-save @fontsource-variable/jetbrains-mono
# @fontsource/instrument-serif). The ranges must match src/styles/fonts.css.
set -euo pipefail
cd "$(dirname "$0")/.."
out=src/assets/fonts
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

mono=node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2
serif=node_modules/@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff2
core="U+0020-007E,U+00AF-00B0,U+00B7,U+2013-2014,U+2018-201D,U+2022,U+2026,U+203A,U+2191,U+2193"
latin1="U+00A0-00AE,U+00B1-00B6,U+00B8-00FF" # ¯ and ° are in core: the seascape draws them
# No layout features: hinting and kerning are moot in a monospace, and the code ligatures would
# merge runs like "--" and "::" in the ASCII art.
sub() { pyftsubset "$1" --output-file="$out/$2.woff2" --flavor=woff2 --unicodes="$3" --layout-features="${4:-}" --no-hinting --desubroutinize; }

for w in 400 700; do
  fonttools varLib.instancer "$mono" wght=$w -q -o "$tmp/mono-$w.ttf"
  sub "$tmp/mono-$w.ttf" "mono-$w" "$core"
done
sub "$tmp/mono-400.ttf" mono-400-latin1 "$latin1"

sub "$serif" serif "U+0020-007E,U+2013-2014,U+2018-201D,U+2026" kern
