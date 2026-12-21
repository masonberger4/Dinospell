/// <reference types="vitest/config" />
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

/** A short content hash for every audio clip in public/<dir>, so a changed
 *  clip gets a new URL (…/a.mp3?v=<hash>) and phones never play an old copy. */
function audioVersions(dir: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const name of readdirSync(`public/${dir}`)) {
    if (!name.endsWith('.mp3')) continue
    out[name] = createHash('sha1').update(readFileSync(`public/${dir}/${name}`)).digest('hex').slice(0, 10)
  }
  return out
}

// Relative base so the build works on GitHub Pages under /Dinospell/.
export default defineConfig({
  base: './',
  plugins: [react()],
  // three.js (the 3D battle art) is one ~560 kB chunk, loaded after the first screen.
  build: { chunkSizeWarningLimit: 700 },
  define: {
    __AUDIO_VERSIONS__: JSON.stringify({ sounds: audioVersions('sounds'), voice: audioVersions('voice'), words: audioVersions('words') }),
  },
  // Vitest empties every stylesheet import. A test that reads the cascade imports index.css?raw;
  // the app's own plain import stays empty, so other tests still run with no styles.
  test: { css: { include: [/\.css\?raw$/] } },
})
