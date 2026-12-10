import { useState } from 'react'
import { nombrePeriodo, periodoAnterior } from '../../../shared/fechas'
import type { ClienteNuevo } from '../../../shared/tipos'
import { pesos, useMensaje } from './comunes'

/** Mensajes listos para mandarle al cliente por WhatsApp o correo. El programa no envía nada solo. */
export function EscribirCliente({ cliente }: { cliente: ClienteNuevo }): React.JSX.Element {
  const [elegido, setElegido] = useState(0)
  const [, mostrar, Mensaje] = useMensaje()

  const d = new Date()
  const hoy = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const mes = nombrePeriodo(periodoAnterior(hoy))
  const saludo = `Hola${cliente.contactoNombre ? ` ${cliente.contactoNombre.split(' ')[0]}` : ''}`

  const mensajes: { titulo: string; texto: string }[] = [
    {
      titulo: 'Pedir documentos',
      texto: `${saludo}, ¿cómo está? Para preparar la contabilidad de ${mes} necesito que me envíe las facturas, boletas y cartolas del mes. ¡Muchas gracias!`
    },
    {
      titulo: 'F29 listo para pagar',
      texto: `${saludo}, le cuento que el F29 de ${mes} ya está declarado. Le envío el monto y el cupón para que lo pague antes del vencimiento. Cualquier duda me avisa.`
    },
    {
      titulo: 'Cobrar honorario',
      texto: `${saludo}, le recuerdo el honorario de ${mes}${cliente.honorario ? ` por ${pesos(cliente.honorario)}` : ''}. Apenas lo transfiera me avisa, por favor. ¡Gracias!`
    },
    {
      titulo: 'Novedades de sueldos',
      texto: `${saludo}, para las remuneraciones de este mes necesito las novedades: licencias, horas extra, bonos, ingresos o salidas de personal. ¡Gracias!`
    }
  ]
  const texto = mensajes[elegido].texto
  const telefono = cliente.whatsapp.replace(/\D/g, '')

  const copiar = async (): Promise<void> => {
    await navigator.clipboard.writeText(texto)
    mostrar({ tipo: 'exito', texto: 'Mensaje copiado. Pégalo donde quieras con Ctrl+V.' })
  }

  return (
    <div className="tarjeta">
      <h2>Escribirle al cliente</h2>
      <p className="ayuda">
        Elige un mensaje. Se abre WhatsApp o tu correo con el texto listo; tú decides si lo envías.
      </p>
      <div className="filtros">
        {mensajes.map((m, i) => (
          <button
            key={m.titulo}
            className={i === elegido ? 'activo' : ''}
            onClick={() => setElegido(i)}
          >
            {m.titulo}
          </button>
        ))}
      </div>
      <div className="mensaje-listo">{texto}</div>
      <Mensaje />
      <div className="fila-botones" style={{ marginBottom: 0 }}>
        <button
          className="btn"
          disabled={telefono.length < 8}
          title={telefono.length < 8 ? 'Anota el WhatsApp del cliente en sus datos' : ''}
          onClick={() => window.open(`https://wa.me/${telefono}?text=${encodeURIComponent(texto)}`)}
        >
          Abrir WhatsApp
        </button>
        <button
          className="btn secundario"
          disabled={!cliente.correo.includes('@')}
          title={!cliente.correo.includes('@') ? 'Anota el correo del cliente en sus datos' : ''}
          onClick={() =>
            window.open(
              `mailto:${cliente.correo}?subject=${encodeURIComponent(mensajes[elegido].titulo)}&body=${encodeURIComponent(texto)}`
            )
          }
        >
          Abrir correo
        </button>
        <button className="btn secundario" onClick={copiar}>
          Copiar mensaje
        </button>
      </div>
    </div>
  )
}
