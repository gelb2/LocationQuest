#!/bin/bash
# 정본: [음악 플레이어](../../design/BATTLE-CANON.md#음악-플레이어)
# 끝과 처음이 이어지는 곡(48kHz WAV)을 같은 길이의 조각으로 나눠 Ogg Opus와 AAC로 만든다.
# 조각마다 앞뒤 0.1초를 더 담는다(src/ui/song-file.js 의 EDGE). 첫 조각의 앞은 곡의 끝, 마지막 조각의 뒤는 곡의 처음이다.
# 쓰는 법: game-mode/tools/cut-music.sh 원본.wav ReturnVector 28
set -euo pipefail
wav=$1 name=$2 parts=$3 edge=4800
out="$(cd "$(dirname "$0")/.." && pwd)/public/audio/music/$name" work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$out"
frames=$(ffprobe -v error -show_entries stream=duration_ts -of csv=p=0 "$wav")
(( frames % parts == 0 )) || { echo "$frames 표본을 $parts 조각으로 똑같이 나눌 수 없습니다" >&2; exit 1; }
length=$(( frames / parts ))
# 끝 0.1초 + 곡 + 처음 0.1초
ffmpeg -v error -i "$wav" -filter_complex "[0:a]asplit=3[a][b][c];[a]atrim=start_sample=$(( frames - edge )),asetpts=PTS-STARTPTS[tail];[c]atrim=end_sample=$edge[head];[tail][b][head]concat=n=3:v=0:a=1" -c:a pcm_f32le "$work/ring.wav"
for (( i = 0; i < parts; i++ )); do
  cut="atrim=start_sample=$(( i * length )):end_sample=$(( (i + 1) * length + 2 * edge )),asetpts=PTS-STARTPTS"
  ffmpeg -v error -y -i "$work/ring.wav" -map_metadata -1 -af "$cut" -c:a libopus -b:a 160k "$out/$(printf %02d $i).ogg" \
    -map_metadata -1 -af "$cut" -c:a aac_at -b:a 160k "$out/$(printf %02d $i).m4a"
done
du -ch "$out"/*.ogg | tail -1
du -ch "$out"/*.m4a | tail -1
