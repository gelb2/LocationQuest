import { execFileSync } from 'node:child_process';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import sharp from 'sharp';

function runs(values) {
  return values.filter((v, i) => v && !values[i - 1]).length;
}

// Probe the same structural feature on the actual assembled mesh, in facade coordinates.
export function facade(plan, spec, parts) {
  const id = plan.shells[0].sourceId.split('/')[1];
  if (!['11140000010260', '11140000156470', '11140000070710', '11140000212740', '11170000089890'].includes(id)) return null;
  const {point: [cx, cz], baseY} = plan.shells[0], [u,v] = spec.axis;
  const mesh = new Mesh(parts.build(), new MeshBasicMaterial({ side: DoubleSide }));
  function depth(x, y, z, a, b) {
    const eye = new Vector3(cx + v*x + u*z, baseY + y, cz - u*x + v*z);
    const ray = new Raycaster(eye, new Vector3(-v*a-u*b, 0, u*a-v*b));
    const hit = ray.intersectObject(mesh)[0];
    if (!hit) throw Error(id + ' 정면 표본 누락');
    return 24 - hit.distance;
  }
  try {
    if (id === '11140000010260') {
      const openings = Array.from({length: 400}, (_,i) => {
        const d = depth(10.62, 2+i*.02, 24, 0, 1);
        return d > 19.05;  // Include the projecting sill and transom.
      });
      return {feature:'차고 위 사각창', count:runs(openings)};
    }
    if (id === '11170000089890') {
      const ribs = Array.from({length: 280}, (_, i) => depth(.8, 2.25+i*.005, 24, 0, 1) > 1.28);
      return {feature:'전시실 격자 가로대', count:runs(ribs)};
    }
    if (id === '11140000212740') {
      const bars = Array.from({length: 1000}, (_, i) => depth(-12.9 + i*.01, 7.08, 24, 0, 1) > 12.73);
      return {feature:'상부 띠창 내부 구분대', count:runs(bars)};
    }
    if (id === '11140000156470') {
      // A glass panel is recessed behind each concrete fin on the circular lobby.
      const fins = Array.from({length: 720}, (_, i) => {
        const t = -.735 + i * .002, a = Math.sin(t), b = Math.cos(t);
        return depth(24*a, 9.5, 24*b-3.9, a, b) > 16;
      });
      return {feature:'곡면 세로 살', count:runs(fins)};
    }
    const openings = Array.from({length: 460}, (_, i) => depth(-3.3+i*.02,18.6,24,0,1) < 7);
    return {feature:'승강층 개구부', count:runs(openings)};
  } finally {
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
}

export async function photoFeature(id, file, film) {
  if (id === '11140000010260') {
    // Visit Seoul 3588-4. Sample the blue glass against the pink stone above the garage.
    const pixels = await sharp(file).resize(675).removeAlpha().raw().toBuffer();
    const openings = Array.from({length:194}, (_,i) => {
      let sum = 0;
      for (let x=357; x<369; x++) {
        const j = ((78+i)*675+x)*3;
        sum += pixels[j+2]-pixels[j];
      }
      return sum / 12 > 20;
    });
    return {feature:'차고 위 사각창', count:runs(openings)};
  }
  if (id === '11170000089890') {
    // Official gallery location film, 13 s. The left half excludes the flower stems.
    const pixels = execFileSync('ffmpeg', ['-loglevel','error','-ss','13','-i',film,
      '-frames:v','1','-pix_fmt','gray','-f','rawvideo','-']);
    if (pixels.length !== 1024*576) throw Error('갤러리 영상 해상도 변경');
    const profile = Array.from({length:278}, (_,i) => {
      let sum=0;
      for (let x=364;x<501;x++) sum += pixels[(i+31)*1024+x];
      return sum/137;
    });
    const peaks = profile.filter((v,i) => i >= 10 && i+10 < profile.length && v > profile[i-1] &&
      v - Math.max(Math.min(...profile.slice(i-10,i)), Math.min(...profile.slice(i+1,i+11))) > 20 &&
      v === Math.max(...profile.slice(Math.max(0,i-10),i+11)));
    return {feature:'전시실 격자 가로대', count:peaks.length};
  }
  if (id === '11140000212740') {
    // Seoul Sports FID00000786. Trace the sloping slit, omitting its two outer jambs.
    const pixels = await sharp(file).resize(820).greyscale().raw().toBuffer();
    const bars = Array.from({length:192}, (_,i) => {
      const y = Math.round(47-i*.08);
      let sum = 0;
      for (let j=0;j<6;j++) sum += pixels[(y+j)*820+397+i];
      return sum / 6 > 75;
    });
    return {feature:'상부 띠창 내부 구분대', count:runs(bars)};
  }
  const theatre = id === '11140000156470';
  if (!theatre && id !== '11140000070710') throw Error(id + ' 사진 구조 검사 없음');
  const width = theatre ? 660 : 495;
  const pixels = await sharp(file).resize(width).greyscale().raw().toBuffer();
  if (theatre) {
    // d6, between the two end walls. Follow the perspective slope along each fin.
    const profile = Array.from({length:276}, (_, i) => {
      const x = 134+i;
      let sum = 0;
      for (let y=206; y<261; y++)
        sum += pixels[y*width + x + Math.round((y-231)*(x-340)/1800)];
      return sum / 55;
    });
    const peaks = profile.filter((v,i) => v > 155 && v === Math.max(...profile.slice(Math.max(0,i-5),i+6)) &&
      v > profile[i-1] && v - Math.min(...profile.slice(Math.max(0,i-5),i)) > 35);
    return {feature:'곡면 세로 살', count:peaks.length};
  }
  // c04, the two dark openings below the eaves, above the cable mechanisms.
  const openings = Array.from({length:144}, (_,i) => {
    let sum = 0;
    for (let y=136; y<156; y++) sum += pixels[y*width + 230+i];
    return sum / 20 < 75;
  });
  return {feature:'승강층 개구부', count:runs(openings)};
}
