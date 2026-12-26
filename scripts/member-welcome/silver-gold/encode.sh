#!/bin/bash
# bash encode.sh silver|gold FRAMES_DIR : the site's film files from final.py's frames (24 fps; the last frame, the hero, is held a second).
set -e; k=$1; d=$2; o="$(dirname "$0")/../../../video/member-welcome-$k"; ext=$(ls "$d" | head -1 | sed 's/.*\.//')
in=(-y -v error -framerate 24 -pattern_type glob -i "$d/*.$ext" -vf "scale=720:1280:flags=lanczos,tpad=stop_mode=clone:stop_duration=1,format=yuv420p" -an)
ffmpeg "${in[@]}" -c:v libx264 -preset slow -crf 23 -movflags +faststart "$o.mp4"
ffmpeg "${in[@]}" -c:v libvpx-vp9 -crf 38 -b:v 0 -row-mt 1 -cpu-used 2 "$o.webm"
ffmpeg -y -v error -i "$d/$(ls "$d" | head -1)" -vf scale=720:1280 -q:v 3 "$o-start.jpg"
ls -la "$o".* "$o"-start.jpg
