import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    allowedHosts: ['musicfox.live', 'www.musicfox.live', 'localhost'],
  },
  preview: {
    allowedHosts: ['musicfox.live', 'www.musicfox.live', 'localhost'],
  },
})
