import { defineConfig } from 'vite'

// The test page for Bip's Lava river moves (src/three/riverBip.ts), on a plain stand-in
// river. Not part of the game.
//   look at it:  npx vite -c preview/river-bip/vite.config.ts
//   build it:    npx vite build -c preview/river-bip/vite.config.ts
export default defineConfig({
  root: 'preview/river-bip',
  base: './',
  build: { outDir: '../../dist-preview/river-bip', emptyOutDir: true, chunkSizeWarningLimit: 900 },
  define: { __AUDIO_VERSIONS__: JSON.stringify({ sounds: {}, voice: {}, words: {} }) },
})
