import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// Files the app doesn't need offline: the marketing page at /, its pictures, the legal pages, the list of all towns,
// and the film's music, which loads on its own page
const SITE_ONLY = /^\/(index\.html|404\.html|privacy\.html|terms\.html|site\/.*|towns\/.*|music\/.*)$/

/**
 * Writes dist/sw.js with the list of files the app needs, and a version that changes when any of them does.
 * ponytail: this saves every city, about 3 MB each. Save only the cities of someone's trips once there are more than five.
 */
const offline = (): Plugin => ({
  name: 'offline',
  apply: 'build',
  closeBundle() {
    const files = readdirSync('dist', { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name !== 'sw.js')
      .map((entry) => `${entry.parentPath}/${entry.name}`.replace(/^dist/, ''))
      .filter((file) => !SITE_ONLY.test(file))
      .sort()
    const hash = createHash('sha256')
    for (const file of files) hash.update(file).update(readFileSync(`dist${file}`))
    // Cloudflare redirects /app.html to /app, and a saved redirect can't be used to open a page
    const urls = files.map((file) => file.replace(/\.html$/, ''))
    const constants = `const VERSION = '${hash.digest('hex').slice(0, 12)}'\nconst FILES = ${JSON.stringify(urls)}\n`
    writeFileSync('dist/sw.js', constants + readFileSync('src/sw.js', 'utf8'))
  },
})

export default defineConfig({
  plugins: [react(), offline()],
  appType: 'mpa',
  build: { rolldownOptions: { input: ['index.html', 'app.html', 'privacy.html', 'terms.html'] } },
  // `npm run api` answers these while developing
  server: { proxy: { '/api': { target: 'http://localhost:8787', headers: { origin: 'http://localhost:8787' } } } },
})
