import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

/** Where the site lives. Link previews (og:image, og:url, twitter:image) need absolute URLs; a custom domain later is
 * this one line (or VITE_SITE_ORIGIN). */
const SITE_ORIGIN = 'https://amfamfamf.github.io'

// GitHub Pages serves the site from /<repo>/. Set VITE_BASE=/microbeta-web/ in CI.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const base = env.VITE_BASE || '/'
  const siteUrl = (env.VITE_SITE_ORIGIN || SITE_ORIGIN).replace(/\/$/, '') + base
  return {
    base,
    plugins: [
      react(),
      // index.html: %SITE_URL% = the site's absolute URL with a trailing slash (https://…/microbeta-web/).
      { name: 'site-url', transformIndexHtml: (html) => html.replaceAll('%SITE_URL%', siteUrl) },
    ],
  }
})
