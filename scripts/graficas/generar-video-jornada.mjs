// Junta en UN SOLO vídeo carrusel el resultado y la clasificación de cada
// liga, intercalados por categoría (resultado de tercera-vi, clasificación
// de tercera-vi, resultado de liga-nacional, clasificación de liga-nacional,
// ...), en vez de los dos vídeos independientes que generaban
// generar-video-resultados.mjs y generar-video-clasificacion.mjs. Mantiene
// la misma duración por slide que esos dos (~45s para 8 slides) escalando
// la duración total según el número de slides de esta semana.
import { existsSync, readFileSync } from 'node:fs'
import { generarVideoCarrusel } from './video-carrusel.mjs'

const DIR_SALIDA = 'scripts/graficas/salida'
const DURACION_POR_SLIDE = 45 / 8

// Mismo orden que generar-datos.mjs; se salta cualquier liga sin imagen esa
// jornada (sin partidos jugados todavía, o la categoría no existe esa semana).
const ORDEN = [
  'tercera-vi',
  'liga-nacional',
  'cadete-autonomico',
  'cadete-pref-g3',
  'llc-nord',
  'llc-sud',
  'llc-juv-nord',
  'llc-juv-sud',
  'dh-g7',
]

// Cada liga lleva su propio número de jornada (DH7 puede ir desincronizada
// de las categorías FFCV), así que se lee de datos-resultados.json /
// datos-clasificacion.json en vez de asumir un único JORNADA para todas.
const datosResultados = JSON.parse(readFileSync('scripts/graficas/datos-resultados.json', 'utf8'))
const datosClasificacion = JSON.parse(readFileSync('scripts/graficas/datos-clasificacion.json', 'utf8'))

const archivos = ORDEN.flatMap((g) => {
  const pareja = []
  if (datosResultados.grupos[g]) {
    const f = `${DIR_SALIDA}/resultados-${g}-jornada${datosResultados.grupos[g].jornada}.png`
    if (existsSync(f)) pareja.push(f)
  }
  if (datosClasificacion[g]) {
    const f = `${DIR_SALIDA}/clasificacion-${g}-jornada${datosClasificacion[g].jornada}.png`
    if (existsSync(f)) pareja.push(f)
  }
  return pareja
})

generarVideoCarrusel(archivos, `${DIR_SALIDA}/jornada.mp4`, archivos.length * DURACION_POR_SLIDE)
