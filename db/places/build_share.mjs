// Link preview and home screen icons. Run from the repository root: node db/places/build_share.mjs
import sharp from 'sharp';

const mark = (x, y, size) => `<path d="M${x} ${y - size}l${size * 0.9} ${size}-${size * 0.9} ${size}-${size * 0.9}-${size}z" fill="#fac84d"/>`;
const svg = (width, height, body) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${body}</svg>`);
const band = svg(1200, 630, `<rect y="440" width="1200" height="190" fill="#172c31"/>${mark(86, 535, 41)}
<text x="146" y="530" font-family="Apple SD Gothic Neo" font-weight="800" font-size="60" fill="#f6f9f6">LocationQuest</text>
<text x="146" y="588" font-family="Apple SD Gothic Neo" font-weight="600" font-size="36" fill="#fac84d">실제 장소를 찾아가 표지판을 찍으세요</text>`);
await sharp('public/places/way-1422442486.webp').resize(1200, 630, { fit: 'cover' }).composite([{ input: band }]).jpeg({ quality: 78, mozjpeg: true }).toFile('public/share.jpg');
for (const size of [192, 512]) {
  const icon = svg(size, size, `<rect width="${size}" height="${size}" fill="#172c31"/>${mark(size / 2, size / 2, size * 0.31)}`);
  await sharp(icon).png({ palette: true }).toFile(`public/icon-${size}.png`);
}
