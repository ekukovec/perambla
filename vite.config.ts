import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** Writes dist/sw.js with the list of every built file, and a version that changes when any of them does. */
const offline = (): Plugin => ({
  name: 'offline',
  apply: 'build',
  closeBundle() {
    const files = readdirSync('dist', { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name !== 'sw.js')
      .map((entry) => `${entry.parentPath}/${entry.name}`)
      .sort()
    const hash = createHash('sha256')
    for (const file of files) hash.update(file).update(readFileSync(file))
    // Hosts often redirect /index.html to /, and a saved redirect can't be used to open a page
    const urls = files.map((file) => file.replace(/^dist/, '').replace(/^\/index\.html$/, '/'))
    const constants = `const VERSION = '${hash.digest('hex').slice(0, 12)}'\nconst FILES = ${JSON.stringify(urls)}\n`
    writeFileSync('dist/sw.js', constants + readFileSync('src/sw.js', 'utf8'))
  },
})

export default defineConfig({
  plugins: [react(), offline()],
})
