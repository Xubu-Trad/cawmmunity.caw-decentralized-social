#!/usr/bin/env bash
# Test patterns only. Generate disposable clips on demand without a network.
set -euo pipefail
f="$1"
mkdir -p "$f"
base=(-n -nostdin -loglevel error -threads 1 -filter_threads 1 -filter_complex_threads 1)
pattern=(-f lavfi -i 'testsrc2=duration=1.6:size=160x100:rate=8')
sound=(-f lavfi -i 'sine=frequency=220:duration=1.6')
ffmpeg "${base[@]}" "${pattern[@]}" -frames:v 1 -update 1 "$f/tower.jpg"
ffmpeg "${base[@]}" "${pattern[@]}" -loop 0 "$f/mist.gif"
ffmpeg "${base[@]}" "${pattern[@]}" "${sound[@]}" -threads 1 -c:v libx264 -preset ultrafast -pix_fmt yuv420p -c:a aac -movflags +faststart -metadata comment='unpublished note' "$f/sea.mp4"
ffmpeg "${base[@]}" "${pattern[@]}" -threads 1 -c:v libx264 -pix_fmt yuv420p "$f/cloud.mp4"
ffmpeg "${base[@]}" "${sound[@]}" -ac 1 -ar 22050 -c:a pcm_s16le "$f/bells.wav"
ffmpeg "${base[@]}" "${sound[@]}" -c:a libmp3lame -metadata title='unpublished note' "$f/music.mp3"
