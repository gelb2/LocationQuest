import { build } from 'vite';
import config from './game-map/vite.config.js';
await build({
  ...config, configFile: false, root: 'game-map', base: '/game-map/',
  plugins: config.plugins.filter(plugin => plugin.name !== 'packed-layers'),
  build: { ...config.build, outDir: '../public/game-map', emptyOutDir: false },
});
