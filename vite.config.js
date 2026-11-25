/* global process */
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
// BASE_PUBLICO: subcarpeta de publicación. En GitHub Pages (proyecto) es "/token-games/".
// En local y en otros hosts queda en "/".
export default defineConfig({
  plugins: [react()],
  base: process.env.BASE_PUBLICO || '/',
})
