import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { classesApi } from './server/classes-api.ts'
import { coursesApi } from './server/courses-api.ts'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), coursesApi(), classesApi()],
  // Mesma porta no desenvolvimento e no modo servidor: os logins da Microsoft e do Google
  // só aceitam os endereços cadastrados (http://localhost:5173).
  // allowedHosts: aceita o endereço HTTPS do Tailscale (tailscale serve → https://<pc>.<tailnet>.ts.net).
  server: { port: 5173, strictPort: true, allowedHosts: ['.ts.net'] },
  preview: { port: 5173, strictPort: true, allowedHosts: ['.ts.net'] },
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        redirect: resolve(import.meta.dirname, 'redirect.html'),
      },
    },
  },
})
