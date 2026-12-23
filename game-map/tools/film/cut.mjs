// 장면을 이어 붙이고 글과 소리를 얹어 영상을 만든다. node game-map/tools/film/cut.mjs <촬영 폴더> <글 폴더> <소리.wav> <출력.mp4>
import { spawnSync } from 'node:child_process';
import { cuts, fps, length } from './edit.js';

const [shots, titles, sound, out] = process.argv.slice(2), list = cuts(), last = list.at(-1)[2], n = list.length, total = Math.round(length * fps);
const args = ['-v', 'error', '-y'];
for (const [id] of list) args.push('-i', `${shots}/${id}.mkv`);
args.push('-framerate', String(fps), '-i', `${titles}/%04d.png`, '-i', sound);
const graph = [...list.map(([, first, end], i) => `[${i}:v]trim=end_frame=${end - first},setpts=PTS-STARTPTS,fps=${fps},format=yuv444p,setsar=1[v${i}]`),
  `color=black:s=1920x1080:r=${fps},trim=end_frame=${total - last},format=yuv444p,setsar=1[black]`,
  `${list.map((_, i) => `[v${i}]`).join('')}[black]concat=n=${n + 1}:v=1:a=0[film]`, `[${n}:v]scale=out_color_matrix=bt709:out_range=tv,format=yuva444p[words]`, '[film][words]overlay=format=yuv444,format=yuv420p,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709[v]'].join(';');
args.push('-filter_complex', graph, '-map', '[v]', '-map', `${n + 1}:a`, '-frames:v', String(total), '-t', String(length), '-r', String(fps),
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-maxrate', '30M', '-bufsize', '60M', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-level:v', '4.1', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
  '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', out);
const { status, stderr } = spawnSync('nice', ['ffmpeg', ...args]);
if (status) { console.error(String(stderr)); process.exit(1); }
console.log(out);
