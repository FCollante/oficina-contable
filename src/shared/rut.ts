/** Deja solo dígitos y K mayúscula: " 7.654.321-k " → "7654321K". */
export function limpiarRut(rut: string): string {
  return rut.replace(/[^0-9kK]/g, '').toUpperCase()
}

function digitoVerificador(cuerpo: string): string {
  let suma = 0
  let multiplicador = 2
  for (let i = cuerpo.length - 1; i >= 0; i--) {
    suma += Number(cuerpo[i]) * multiplicador
    multiplicador = multiplicador === 7 ? 2 : multiplicador + 1
  }
  const resto = 11 - (suma % 11)
  if (resto === 11) return '0'
  if (resto === 10) return 'K'
  return String(resto)
}

export function validarRut(rut: string): boolean {
  const limpio = limpiarRut(rut)
  if (!/^\d{1,9}[0-9K]$/.test(limpio) || limpio.length < 2) return false
  const cuerpo = limpio.slice(0, -1)
  if (Number(cuerpo) === 0) return false
  return digitoVerificador(cuerpo) === limpio.slice(-1)
}

/** "76086428-5" → "76.086.428-5". */
export function formatearRut(rut: string): string {
  const limpio = limpiarRut(rut)
  if (limpio.length < 2) return limpio
  const cuerpo = limpio.slice(0, -1).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${cuerpo}-${limpio.slice(-1)}`
}
