// Añade las entradas RESULTADOS de la jornada N (env JORNADA, FFCV) y de la
// jornada actual de DH7 a resultados.js, sin tocar las jornadas anteriores
// que ya hubiera. DH7 lleva su propio número de jornada porque puede ir
// desincronizada de las categorías FFCV (ver scrape-jornada-dh7.mjs).
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { jornadasDeGrupo } from '../../src/utils/fixtures.js'

const JORNADA = parseInt(process.env.JORNADA, 10)
if (!JORNADA) throw new Error('Falta la env var JORNADA (número de jornada)')

const hoy = new Date().toISOString().slice(0, 10)
const jornadaDh7 = jornadasDeGrupo('dh-g7')
  .filter((j) => j.fecha <= hoy)
  .at(-1)?.numero

const ficheroDh7 = jornadaDh7 ? `scripts/scraper/salida-dh7-eventos-j${jornadaDh7}.json` : null

const eventosFfcv = JSON.parse(readFileSync(`scripts/scraper/salida-eventos-j${JORNADA}.json`, 'utf8'))
const eventosDh7 = ficheroDh7 && existsSync(ficheroDh7) ? JSON.parse(readFileSync(ficheroDh7, 'utf8')) : {}

function jsString(texto) {
  return JSON.stringify(texto)
}

function jsEventoFfcv(e) {
  const minutoBruto = parseInt(String(e.minuto).replace("'", ''), 10)
  const minuto = minutoBruto > 120 ? 90 : minutoBruto
  return `{ tipo: ${jsString(e.tipo)}, minuto: ${minuto}, jugador: ${jsString(e.jugador)}, equipoId: ${jsString(e.equipoId)} }`
}

function jsEventoDh7(e) {
  return `{ tipo: ${jsString(e.tipo)}, minuto: ${e.minuto}, jugador: ${jsString(e.jugador)}, equipoId: ${jsString(e.equipoId)} }`
}

const resultadosJs = readFileSync('src/data/resultados.js', 'utf8')

// Un grupo puede no haber avanzado de jornada esta semana (descanso/bye) y
// aun así venir incluido en salida-eventos-jN.json (que agrupa TODO lo que
// el scraper tocó esta ejecución, no solo lo nuevo). Si una entrada ya
// existe en resultados.js, es una re-scrapeada de un partido ya fusionado:
// fusionarla otra vez duplicaría su clave. Por eso se comprueba CADA id
// exacto, no solo el prefijo "grupo__jN__" — un reintento parcial con
// SOLO_PARTIDOS puede tocar la misma jornada que ya tiene algunos partidos
// fusionados de un intento anterior, y esos partidos nuevos sí hay que
// añadirlos aunque el grupo+jornada ya tuviera entradas.
function grupoDe(id) {
  const m = id.match(/^(.+)__j\d+__/)
  return m ? m[1] : null
}
function yaExiste(id) {
  return resultadosJs.includes(`"${id}":`)
}

const nuevasLineas = []
// Un grupo solo se excluye de la suma de minutos si TODO lo que esta
// ejecución tocó para él ya eran duplicados (el caso de descanso/bye): si
// se añadió aunque sea una entrada nueva, sus minutos son legítimos y no
// hay que tocarlos (ver aplicar-jornada-minutos.mjs).
const nuevosPorGrupo = new Map()
const saltadosPorGrupo = new Map()
function registrar(id, fueNuevo) {
  const g = grupoDe(id)
  if (!g) return
  const mapa = fueNuevo ? nuevosPorGrupo : saltadosPorGrupo
  mapa.set(g, (mapa.get(g) || 0) + 1)
}

for (const [id, datos] of Object.entries(eventosFfcv)) {
  if (yaExiste(id)) {
    registrar(id, false)
    continue
  }
  registrar(id, true)
  const { golesLocal, golesVisitante } = datos.resultado
  const eventos = datos.eventos.map(jsEventoFfcv).join(', ')
  const local = datos.porteros?.local ? jsString(datos.porteros.local) : 'null'
  const visitante = datos.porteros?.visitante ? jsString(datos.porteros.visitante) : 'null'
  nuevasLineas.push(
    `  ${jsString(id)}: { resultado: { golesLocal: ${golesLocal}, golesVisitante: ${golesVisitante} }, eventos: [${eventos}], porteros: { local: ${local}, visitante: ${visitante} } },`
  )
}

for (const [id, datos] of Object.entries(eventosDh7)) {
  if (yaExiste(id)) {
    registrar(id, false)
    continue
  }
  registrar(id, true)
  const { golesLocal, golesVisitante } = datos.resultado
  const eventos = datos.eventos.map(jsEventoDh7).join(', ')
  const local = datos.porteroLocal ? jsString(datos.porteroLocal) : 'null'
  const visitante = datos.porteroVisitante ? jsString(datos.porteroVisitante) : 'null'
  nuevasLineas.push(
    `  ${jsString(id)}: { resultado: { golesLocal: ${golesLocal}, golesVisitante: ${golesVisitante} }, eventos: [${eventos}], porteros: { local: ${local}, visitante: ${visitante} } },`
  )
}

// Grupo "saltado" de verdad (para minutos) = no se le añadió ninguna
// entrada nueva esta ejecución, pero sí se descartó alguna por duplicada.
const gruposSaltados = new Set(
  [...saltadosPorGrupo.keys()].filter((g) => !nuevosPorGrupo.has(g))
)

if (nuevasLineas.length > 0) {
  const idxCierre = resultadosJs.lastIndexOf('\n}')
  if (idxCierre === -1) throw new Error('No se encontró el cierre del objeto RESULTADOS')
  const nuevoContenido = resultadosJs.slice(0, idxCierre) + '\n' + nuevasLineas.join('\n') + resultadosJs.slice(idxCierre)
  writeFileSync('src/data/resultados.js', nuevoContenido)
}

// Los grupos saltados aquí no deben sumar minutos tampoco: el siguiente paso
// del pipeline (aplicar-jornada-minutos.mjs) lee este fichero para excluirlos.
writeFileSync('scripts/scraper/grupos-ya-mergeados.json', JSON.stringify([...gruposSaltados]))

console.log('Añadidas', nuevasLineas.length, 'entradas a resultados.js')
console.log('  FFCV jornada', JORNADA, ':', Object.keys(eventosFfcv).length, '- DH7 jornada', jornadaDh7, ':', Object.keys(eventosDh7).length)
if (gruposSaltados.size > 0) console.log('  Grupos ya mergeados esta jornada, saltados:', [...gruposSaltados].join(', '))
