import * as THREE from 'three';

export function environmentLight(profile) {
  const width = 256, height = 128;
  const texture = new THREE.DataTexture(new Uint8Array(width * height * 4), width, height);
  const sun = new THREE.Vector3(...profile.sun.position).normalize();
  const [zenith, horizon, low, ground] = profile.sky.gradient.map(value => new THREE.Color(value));
  const glow = new THREE.Color(profile.sun.color).multiplyScalar(.71);
  const color = new THREE.Color(), reflection = new THREE.Color();
  const pixels = texture.image.data;
  for (let row = 0; row < height; row++) {
    const latitude = ((row + .5) / height - .5) * Math.PI;
    const up = Math.sin(latitude), radial = Math.cos(latitude);
    for (let column = 0; column < width; column++) {
      const longitude = ((column + .5) / width - .5) * 2 * Math.PI;
      const sunDot = radial * (Math.cos(longitude) * sun.x + Math.sin(longitude) * sun.z) + up * sun.y;
      if (up >= 0) color.copy(horizon).lerp(zenith, Math.pow(up, .70));
      else color.copy(low).lerp(ground, Math.min(1, -up * 3));
      const amount = Math.pow(Math.max(0, sunDot), 19) * Math.max(0, Math.min(1, up * 8));
      color.add(reflection.copy(glow).multiplyScalar(amount));
      const offset = (row * width + column) * 4;
      pixels[offset] = Math.round(Math.min(1, color.r) * 255);
      pixels[offset + 1] = Math.round(Math.min(1, color.g) * 255);
      pixels[offset + 2] = Math.round(Math.min(1, color.b) * 255);
      pixels[offset + 3] = 255;
    }
  }
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
