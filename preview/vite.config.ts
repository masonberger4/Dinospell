import { defineConfig } from 'vite'

// Builds the attack preview page (preview/index.html) on its own, for the
// choices page the owner uses to watch and pick Bip's attacks. Not part of the game.
export default defineConfig({
  root: 'preview',
  base: './',
  build: { outDir: '../dist-preview', emptyOutDir: true, chunkSizeWarningLimit: 900 },
  define: { __AUDIO_VERSIONS__: JSON.stringify({ sounds: {}, voice: {} }) },
})
