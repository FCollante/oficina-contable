import { defineConfig } from 'vitest/config'

// Prueba de punta a punta de los envíos: abre Edge de verdad contra el sitio de práctica.
// Va aparte de `npm test` porque necesita Edge y tarda. Se corre con `npm run prueba:envios`.
export default defineConfig({
  test: {
    include: ['src/main/envios/practica.e2e.ts'],
    environment: 'node',
    // Muestra el resumen "OK 4/4" con el resultado de cada empresa.
    reporters: ['verbose'],
    testTimeout: 180_000,
    hookTimeout: 60_000
  }
})
