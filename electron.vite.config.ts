import { resolve } from 'path'
import { readFileSync } from 'fs'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

const version = JSON.parse(readFileSync('package.json', 'utf-8')).version

export default defineConfig({
  main: {},
  preload: {},
  renderer: {
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer/src')
      }
    },
    define: {
      __VERSION__: JSON.stringify(version)
    },
    plugins: [react()]
  }
})
