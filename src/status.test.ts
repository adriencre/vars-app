import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { route, type Net } from './route.ts'
import { MATCH, idsOf, parse, setHours } from './status.ts'

const net: Net = JSON.parse(readFileSync(new URL('../public/data/ski.json', import.meta.url), 'utf8'))
const feed = (not: Record<number, string> = {}) => [{ trails: [...Object.keys(MATCH), 6360, 9145].map(id => ({ id: String(id), operating: true, openingStatus: not[+id] ?? 'FORECAST' })) }]
const id = (n: string) => idsOf(net, n)

test('chaque nom de la table existe sur la carte', () => {
  for (const m of Object.values(MATCH)) for (const k of [m].flat()) assert.ok(id(k).length, k)
})
test('fermée d’un côté, l’homonyme de l’autre station reste ouvert', () => {
  const s = parse(net, feed({ 11098: 'CLOSED', 6256: 'OUT_OF_PERIOD', 6386: 'STOPPED' }), 0)
  assert.deepEqual(s.closed.sort(), [...id('Edelweiss|1'), ...id('Lièvre|2'), ...id('Bergerie R16')].sort())
  assert.deepEqual(parse(net, feed(), 0).closed, [])
})
test('un format inattendu est refusé, plutôt que de tout croire ouvert', () => {
  assert.throws(() => parse(net, [], 0)); assert.throws(() => parse(net, [{ pistes: [] }], 0))
})
test('liaison fermée : aucun passage entre stations, rien de coupé dans chacune', () => {
  const { closed, link } = parse(net, feed({ 9145: 'CLOSED' }), 0)
  assert.equal(link, false)
  for (const i of closed) assert.ok(net.ways.some(w => 'w' + w.id === i) || net.lifts.some(l => 'l' + l.id === i), i)
  const lifts = net.lifts.filter(l => !closed.includes('l' + l.id)), risoul = (n: string) => /R\d+$|Orée|Pelinche|Exercice|ESF/.test(n)
  for (const a of lifts) for (const b of lifts) if (a !== b)
    assert.equal(!!route(net, { colors: [true, true, true, true], pace: 1, closed, anyHour: true }, [{ n: a.a, s: 0 }], [{ n: b.a, s: 0 }], 36000), risoul(a.name) === risoul(b.name), `${a.name} → ${b.name}`)
})
test('horaires du jour : le plus prudent du prévu et du réel, illisible ignoré, Peyrol plafonné à 16 h 20', () => {
  const n: Net = structuredClone(net), h = (a: string, b: string) => [{ beginTime: a, endTime: b }], l = (x: string) => n.lifts.find(l => l.name === x)!
  setHours(n, parse(n, [...feed(), { lifts: [{ id: '6380', openingStatus: 'OPEN', openingTimesTh: h('09:00', '17:00'), openingTimesReal: h('09:00', '16:45') }, { id: '6351', openingStatus: 'OPEN', openingTimesTh: h('08:45', '15:00') }, { id: '6352', openingStatus: 'OPEN', openingTimesTh: h('', '?') }] },
    { lifts: [{ id: '6299', openingStatus: 'OPEN', openingTimesTh: h('09:00', '16:30'), openingTimesReal: h('09:00', '15:00') }, { id: '6302', openingStatus: 'OPEN', openingTimesTh: h('09:10', '16:30') }] }], 0))
  assert.deepEqual([l('Mélézet R4').close, l('Mélézet R4').est, l('Pelinche').open, l('Pelinche').close], [1005, false, 525, 900])
  assert.equal(l('Combals R15').est, true); assert.deepEqual([l('Mayt V5').close, l('Peyrol V16').close], [900, 980])
})
