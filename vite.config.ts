import { defineConfig } from 'vite'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

// Écrit dans sw.js la liste des fichiers de l'app et une version qui change à chaque build.
export default defineConfig({
  build: { target: 'safari17', chunkSizeWarningLimit: 2500 },
  plugins: [{
    name: 'sw', apply: 'build', closeBundle() {
      const files = (readdirSync('dist', { recursive: true, withFileTypes: true }))
        .filter(f => f.isFile() && !f.parentPath.endsWith('/dem') && f.name !== 'sw.js' && !f.name.startsWith('.'))
        .map(f => (f.parentPath + '/' + f.name).replace(/^.*?dist\//, '/')).sort()
      const hash = createHash('sha1'); for (const f of files) hash.update(f).update(readFileSync('dist' + f))
      writeFileSync('dist/sw.js', readFileSync('public/sw.js', 'utf8')
        .replace("'__FILES__'", JSON.stringify(files.map(f => f === '/index.html' ? '/' : f))).replace('__VERSION__', hash.digest('hex').slice(0, 10)))
    },
  }],
})
