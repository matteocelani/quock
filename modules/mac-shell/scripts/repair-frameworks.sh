#!/bin/bash
# React Native 0.83 ships its prebuilt Mac frameworks with their symlinks flattened into copies, and macOS refuses to
# sign them. This puts the links back before they are embedded. Gone with React Native 0.89.1.
set -euo pipefail
find "$1" -type d \( -name React.framework -o -name ReactNativeDependencies.framework \) | while read -r framework; do
  versions="$framework/Versions"
  if [ ! -d "$versions/A" ] || [ -L "$versions/Current" ]; then continue; fi
  rm -rf "$versions/Current"
  ln -s A "$versions/Current"
  for entry in "$framework"/*; do
    name=$(basename "$entry")
    if [ "$name" = Versions ] || [ -L "$entry" ]; then continue; fi
    case "$name" in
      *.bundle) home="$versions/A/Resources/$name" ;;
      *) home="$versions/A/$name" ;;
    esac
    if [ -e "$home" ]; then rm -rf "$entry"; else mv "$entry" "$home"; fi
    case "$name" in *.bundle) ;; *) ln -s "Versions/Current/$name" "$entry" ;; esac
  done
  for bundle in "$versions"/A/*.bundle; do
    [ -e "$bundle" ] || continue
    home="$versions/A/Resources/$(basename "$bundle")"
    if [ -e "$home" ]; then rm -rf "$bundle"; else mv "$bundle" "$home"; fi
  done
done
