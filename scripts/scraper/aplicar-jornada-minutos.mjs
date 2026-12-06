// Suma los minutos de la jornada N (env JORNADA, FFCV) y de la jornada
// actual de DH7 a los que ya hubiera en minutosJugados.js, tal y como
// indica el propio comentario del fichero: las jornadas se acumulan, no se
// sustituyen. DH7 lleva su propio número de jornada porque puede ir
// desincronizada de las categorías FFCV (ver scrape-jornada-dh7.mjs).
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { MINUTOS_JUGADOS } from '../../src/data/minutosJugados.js'
import { jornadasDeGrupo } from '../../src/utils/fixtures.js'
import { equiposPorGrupo } from '../../src/data/equipos.js'

const JORNADA = parseInt(process.env.JORNADA, 10)
if (!JORNADA) throw new Error('Falta la env var JORNADA (número de jornada)')

const hoy = new Date().toISOString().slice(0, 10)
const jornadaDh7 = jornadasDeGrupo('dh-g7')
  .filter((j) => j.fecha <= hoy)
  .at(-1)?.numero

const ficheroDh7 = jornadaDh7 ? `scripts/scraper/salida-minutos-dh7-j${jornadaDh7}.json` : null

const nuevosFfcv = JSON.parse(readFileSync(`scripts/scraper/salida-minutos-ffcv-j${JORNADA}.json`, 'utf8'))
const nuevosDh7 = ficheroDh7 && existsSync(ficheroDh7) ? JSON.parse(readFileSync(ficheroDh7, 'utf8')) : {}
const nuevos = { ...nuevosFfcv, ...nuevosDh7 }

// aplicar-jornada-resultados.mjs ya ha descartado los grupos cuya jornada
// estaba repetida (bye/descanso esta semana) para evitar duplicar claves en
// resultados.js; hay que excluir esos mismos equipos aquí o se doblarían
// sus minutos (ya pasó una vez con DH7 antes de existir este fichero).
const ficheroSaltados = 'scripts/scraper/grupos-ya-mergeados.json'
const gruposSaltados = existsSync(ficheroSaltados) ? JSON.parse(readFileSync(ficheroSaltados, 'utf8')) : []
const equiposSaltados = new Set(gruposSaltados.flatMap((g) => equiposPorGrupo(g).map((e) => e.id)))
for (const equipoId of Object.keys(nuevos)) {
  if (equiposSaltados.has(equipoId)) delete nuevos[equipoId]
}
if (gruposSaltados.length > 0) console.log('Grupos ya mergeados, minutos no sumados:', gruposSaltados.join(', '))

const total = structuredClone(MINUTOS_JUGADOS)
for (const [equipoId, jugadores] of Object.entries(nuevos)) {
  if (!total[equipoId]) total[equipoId] = {}
  for (const [nombre, minutos] of Object.entries(jugadores)) {
    total[equipoId][nombre] = (total[equipoId][nombre] || 0) + minutos
  }
}

function jsBloque(jugadores) {
  const items = Object.entries(jugadores)
    .sort((a, b) => b[1] - a[1])
    .map(([nombre, minutos]) => `${JSON.stringify(nombre)}: ${minutos}`)
  const lineas = []
  for (let i = 0; i < items.length; i += 3) {
    lineas.push('    ' + items.slice(i, i + 3).join(', ') + ',')
  }
  return lineas.join('\n')
}

const cuerpo = Object.entries(total)
  .map(([equipoId, jugadores]) => `  ${JSON.stringify(equipoId)}: {\n${jsBloque(jugadores)}\n  },`)
  .join('\n')

const contenido = `// Minutos jugados por cada convocado, calculados a partir de las
// alineaciones (titulares/suplentes con dorsal) y las sustituciones
// (entra/sale con dorsal y minuto) de las actas oficiales de cada partido.
//
// Jornadas acumuladas hasta ahora: 1 a ${JORNADA}. Cuando se añadan más hay que
// sumar los minutos nuevos a los que ya hubiera aquí, no sustituirlos.
//
// @type {Record<string, Record<string, number>>} equipoId -> nombreJugador -> minutos
export const MINUTOS_JUGADOS = {
${cuerpo}
}

export function minutosJugadosEquipo(equipoId) {
  return MINUTOS_JUGADOS[equipoId] || null
}
`

writeFileSync('src/data/minutosJugados.js', contenido)
console.log('minutosJugados.js actualizado con', Object.keys(total).length, 'equipos (jornadas 1 a', JORNADA, 'acumuladas)')
