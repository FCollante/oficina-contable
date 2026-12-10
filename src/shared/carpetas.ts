const RESERVADOS = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i

/** Nombre de carpeta válido en Windows para guardar los documentos de un cliente. */
export function nombreCarpetaCliente(nombre: string, rut: string): string {
  const limpio = nombre
    // eslint-disable-next-line no-control-regex -- los caracteres de control no sirven en nombres de carpeta
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[. ]+$/, '')
    .trim()
    .slice(0, 80)
  const base = limpio || 'Cliente'
  if (rut.trim()) return `${base} (${rut.trim()})`
  return RESERVADOS.test(base) ? `${base} (cliente)` : base
}
