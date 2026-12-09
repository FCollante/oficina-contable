import { nombrePeriodo } from '../../../shared/fechas'
import { NOMBRE_SERVICIO, type Servicio, type Tarea } from '../../../shared/tipos'

export function ListaTareas({
  tareas,
  onMarcar
}: {
  tareas: Tarea[]
  onMarcar: (t: Tarea, hecho: boolean) => void
}): React.JSX.Element {
  if (tareas.length === 0)
    return (
      <p className="ayuda">
        Este cliente no tiene tareas este mes. Revisa los servicios marcados en su ficha.
      </p>
    )

  const grupos = new Map<string, Tarea[]>()
  for (const t of tareas) {
    const clave = `${t.servicio}|${t.periodo}`
    grupos.set(clave, [...(grupos.get(clave) ?? []), t])
  }

  return (
    <div>
      {[...grupos.entries()].map(([clave, lista]) => {
        const [servicio, periodo] = clave.split('|')
        return (
          <div key={clave} style={{ marginBottom: 14 }}>
            <div style={{ fontWeight: 700, color: 'var(--azul)', marginBottom: 4 }}>
              {NOMBRE_SERVICIO[servicio as Servicio]} — {nombrePeriodo(periodo)}
            </div>
            {lista.map((t) => (
              <label key={t.id} className={`casilla ${t.hechoEn ? 'hecha' : ''}`}>
                <input
                  type="checkbox"
                  checked={!!t.hechoEn}
                  onChange={(e) => onMarcar(t, e.target.checked)}
                />
                <span>{t.nombre}</span>
                {t.hechoEn && (
                  <small className="ayuda" style={{ textDecoration: 'none' }}>
                    ({t.hechoPor}, {t.hechoEn})
                  </small>
                )}
              </label>
            ))}
          </div>
        )
      })}
    </div>
  )
}
