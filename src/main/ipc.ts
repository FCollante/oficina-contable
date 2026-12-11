import { ipcMain } from 'electron'
import type { Repositorio } from './db/repositorio'
import { METODOS_API, type Api, type Respuesta } from '../shared/api'
import { armarPanel, periodoAnualVigente } from '../shared/panel'
import { MESES, periodoAnterior } from '../shared/fechas'
import { validarRut } from '../shared/rut'
import { cifrar, descifrar } from './claves'
import { registrar } from './log'
import { ErrorUsuaria } from './errores'
import { CLAVES_OFICINA, guardarGuardada, leerGuardada } from './envios/claves-oficina'

export { ErrorUsuaria }

export function hoyLocal(): string {
  const d = new Date()
  const p = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

async function noDisponible(): Promise<never> {
  throw new ErrorUsuaria('Esta opción no está disponible.')
}

export function crearApi(
  repo: Repositorio,
  extra: Partial<Api> = {},
  hoyDe: () => string = hoyLocal
): Api {
  const quien = (): string => repo.ajuste('nombreUsuaria') || 'Oficina'
  const periodos = (): { hoy: string; periodo: string; periodoAnual: string | null } => {
    const hoy = hoyDe()
    const anio = Number(hoy.slice(0, 4))
    repo.asegurarFeriados(anio)
    repo.asegurarFeriados(anio + 1)
    return { hoy, periodo: periodoAnterior(hoy), periodoAnual: periodoAnualVigente(hoy) }
  }

  const api: Api = {
    listarClientes: async (incluirArchivados) => repo.listarClientes(incluirArchivados),
    obtenerCliente: async (id) => repo.obtenerCliente(id),
    guardarCliente: async (c) => {
      if (!c.nombre.trim()) throw new ErrorUsuaria('Falta el nombre del cliente.')
      if (c.rut.trim() && !validarRut(c.rut))
        throw new ErrorUsuaria('El RUT no es válido. Revisa los números y el dígito verificador.')
      const otro = c.rut.trim() ? repo.buscarPorRut(c.rut) : null
      if (otro && otro.id !== c.id)
        throw new ErrorUsuaria(`Ya existe un cliente con ese RUT: ${otro.nombre}.`)
      return repo.guardarCliente(c)
    },
    archivarCliente: async (id, archivado) => repo.archivarCliente(id, archivado),

    listarClaves: async (clienteId) => repo.listarClaves(clienteId),
    guardarClave: async (clienteId, nombre, usuario, valor, id) => {
      if (!nombre.trim()) throw new ErrorUsuaria('Ponle un nombre a la clave (por ejemplo: SII).')
      repo.guardarClave(clienteId, nombre.trim(), usuario.trim(), cifrar(valor), id)
    },
    verClave: async (id) => {
      const valor = repo.valorCifrado(id)
      if (valor === null) throw new ErrorUsuaria('Esa clave ya no existe.')
      try {
        return descifrar(valor)
      } catch {
        throw new ErrorUsuaria(
          'Esta clave se guardó en otro computador o con otro usuario de Windows y aquí no se puede abrir. Vuelve a escribirla con el botón Cambiar.'
        )
      }
    },
    borrarClave: async (id) => repo.borrarClave(id),

    clavesOficina: async () =>
      CLAVES_OFICINA.map((nombre) => {
        const guardada = leerGuardada(repo, nombre)
        return { nombre, usuario: guardada?.usuario ?? '', puesta: guardada !== null }
      }),
    guardarClaveOficina: async (nombre, usuario, valor) => {
      if (!CLAVES_OFICINA.includes(nombre)) throw new ErrorUsuaria('Esa clave no existe.')
      if (!valor) return guardarGuardada(repo, nombre, null)
      const u = usuario.trim()
      if (nombre === 'KAME' && !u) throw new ErrorUsuaria('Escribe el usuario de KAME.')
      if (nombre === 'CLAVE_UNICA' && !validarRut(u))
        throw new ErrorUsuaria('El RUN no es válido. Revisa los números y el dígito verificador.')
      guardarGuardada(repo, nombre, { usuario: u, valorCifrado: cifrar(valor) })
    },

    reglas: async () => repo.reglas(),
    guardarRegla: async (r) => {
      if (!Number.isInteger(r.dia) || r.dia < 1 || r.dia > 31)
        throw new ErrorUsuaria('El día tiene que estar entre 1 y 31.')
      if (r.mes !== null) {
        if (!Number.isInteger(r.mes) || r.mes < 1 || r.mes > 12)
          throw new ErrorUsuaria('El mes tiene que estar entre 1 y 12.')
        const diasDelMes = new Date(Date.UTC(2024, r.mes, 0)).getUTCDate()
        if (r.dia > diasDelMes)
          throw new ErrorUsuaria(
            `El ${r.dia} de ${MESES[r.mes - 1]} no existe: ${MESES[r.mes - 1]} tiene ${diasDelMes} días.`
          )
      }
      repo.guardarRegla(r)
    },
    feriados: async () => repo.feriados(),
    guardarFeriado: async (f) => repo.guardarFeriado(f),
    borrarFeriado: async (fecha) => repo.borrarFeriado(fecha),
    plantillas: async () => repo.plantillas(),
    guardarPlantilla: async (p) => {
      if (!p.nombre.trim()) throw new ErrorUsuaria('El paso necesita un nombre.')
      repo.guardarPlantilla({ ...p, nombre: p.nombre.trim() })
    },
    borrarPlantilla: async (id) => repo.borrarPlantilla(id),

    panelHoy: async () => {
      const { hoy, periodo, periodoAnual } = periodos()
      repo.asegurarTareas(periodo)
      if (periodoAnual) repo.asegurarTareas(periodoAnual)
      const actuales = periodoAnual ? [periodo, periodoAnual] : [periodo]
      // Lo que quedó sin hacer de meses anteriores sigue apareciendo (hasta un año atrás).
      const [a, m] = periodo.split('-').map(Number)
      const haceUnAnio = `${a - 1}-${String(m).padStart(2, '0')}`
      const anteriores = repo
        .tareasPendientesAnteriores(actuales)
        .filter((t) =>
          t.periodo.length === 4 ? Number(t.periodo) >= a - 1 : t.periodo >= haceUnAnio
        )
      const tareas = [...actuales.flatMap((p) => repo.tareasDe(p)), ...anteriores]
      return armarPanel({
        clientes: repo.listarClientes(),
        tareas,
        reglas: repo.reglas(),
        feriados: repo.feriados(),
        hoy,
        periodo,
        periodoAnual
      })
    },
    tareasCliente: async (clienteId) => {
      const { periodo, periodoAnual } = periodos()
      repo.asegurarTareas(periodo)
      if (periodoAnual) repo.asegurarTareas(periodoAnual)
      const tareas = [
        ...repo.tareasDe(periodo, clienteId),
        ...(periodoAnual ? repo.tareasDe(periodoAnual, clienteId) : [])
      ]
      return { periodo, periodoAnual, tareas }
    },
    marcarTarea: async (id, hecho) => repo.marcarTarea(id, hecho, quien()),

    ajustes: async () => ({
      nombreUsuaria: repo.ajuste('nombreUsuaria') ?? '',
      carpetaRespaldo: repo.ajuste('carpetaRespaldo') ?? ''
    }),
    guardarNombreUsuaria: async (nombre) => repo.guardarAjuste('nombreUsuaria', nombre.trim()),
    elegirExcel: noDisponible,
    importarClientes: noDisponible,
    guardarPlantillaExcel: noDisponible,
    exportarCartera: noDisponible,
    importarCartera: noDisponible,
    listarRespaldos: noDisponible,
    respaldarAhora: noDisponible,
    restaurarRespaldo: noDisponible,
    elegirCarpetaRespaldo: noDisponible,
    abrirCarpetaRespaldos: noDisponible,
    exportarEstadoMes: noDisponible,
    exportarCobranza: noDisponible,
    abrirCarpetaCliente: noDisponible,
    enviosDisponibles: async () => false,
    candidatosEnvio: noDisponible,
    iniciarEnvios: noDisponible,
    avanceEnvios: async () => ({
      corriendo: false,
      tipo: null,
      periodo: null,
      soloProbar: false,
      envios: []
    }),
    cancelarEnvios: async () => undefined,
    abrirComprobante: noDisponible,
    estadoBloqueo: async () => ({ activo: false, bloqueado: false }),
    desbloquear: async () => ({ ok: true, conCodigo: false, codigoNuevo: null }),
    definirBloqueo: noDisponible,
    bloquearAhora: async () => undefined,
    historialCliente: async (clienteId) => repo.historialCliente(clienteId),
    reajustarHonorarios: async (porcentaje) => {
      if (!Number.isFinite(porcentaje) || porcentaje === 0 || porcentaje < -50 || porcentaje > 100)
        throw new ErrorUsuaria('Escribe un porcentaje entre -50 y 100, distinto de cero.')
      return repo.reajustarHonorarios(1 + porcentaje / 100)
    },
    indicadores: async () => null,
    ventanaMinimizar: async () => undefined,
    ventanaAgrandar: async () => false,
    ventanaCerrar: async () => undefined,
    cobranza: async (periodo) => {
      if (!/^\d{4}-\d{2}$/.test(periodo)) throw new ErrorUsuaria('Ese mes no es válido.')
      // Solo se crean los cobros del mes en curso: no se inventan meses futuros ni antiguos.
      if (periodo === hoyDe().slice(0, 7)) repo.asegurarCobros(periodo)
      const filas = repo.cobrosDe(periodo)
      const suma = (lista: number[]): number => lista.reduce((a, b) => a + b, 0)
      return {
        periodo,
        filas,
        cobrado: suma(filas.filter((f) => f.pagadoEn).map((f) => f.monto)),
        pendiente: suma(filas.filter((f) => !f.pagadoEn).map((f) => f.monto)),
        deudaAnterior: suma(filas.map((f) => f.deudaAnterior))
      }
    },
    marcarCobro: async (clienteId, periodo, pagado) =>
      repo.marcarCobro(clienteId, periodo, pagado ? hoyDe() : null),
    saldarDeuda: async (clienteId, periodo) => repo.saldarDeuda(clienteId, periodo, hoyDe()),
    recordatorios: async () => repo.recordatorios(),
    guardarRecordatorio: async (r) => {
      const texto = r.texto.trim()
      if (!texto) throw new ErrorUsuaria('Escribe qué quieres recordar.')
      repo.guardarRecordatorio({ texto, fecha: r.fecha || null })
    },
    marcarRecordatorio: async (id, hecho) => repo.marcarRecordatorio(id, hecho),
    borrarRecordatorio: async (id) => repo.borrarRecordatorio(id),
    ...extra
  }
  return api
}

/**
 * `api` puede ser una función: así los datos se conectan recién cuando se abre con la clave.
 * Lo que la función no entregue se responde como bloqueado.
 */
export function registrarIpc(
  api: Api | (() => Partial<Api>),
  alCambiar: () => void,
  permite: (metodo: keyof Api) => boolean = () => true
): void {
  const actual = typeof api === 'function' ? api : () => api
  for (const metodo of METODOS_API) {
    ipcMain.handle(metodo, async (_evento, ...args: unknown[]): Promise<Respuesta<unknown>> => {
      try {
        if (!permite(metodo)) return { ok: false, error: 'El programa está bloqueado.' }
        const fn = actual()[metodo] as ((...a: unknown[]) => Promise<unknown>) | undefined
        if (!fn) return { ok: false, error: 'El programa está bloqueado.' }
        const valor = await fn(...args)
        alCambiar()
        return { ok: true, valor }
      } catch (e) {
        if (e instanceof ErrorUsuaria) return { ok: false, error: e.message }
        registrar('error', `Falló ${metodo}`, e)
        const mensaje = e instanceof Error ? e.message : String(e)
        return {
          ok: false,
          error: `Algo salió mal (${mensaje}). Quedó anotado en el registro para revisarlo.`
        }
      }
    })
  }
}
