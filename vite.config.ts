import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // Served from https://99yasopp.github.io/wrld-map/
  base: '/wrld-map/',
  plugins: [react()],
})
