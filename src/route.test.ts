import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { route, latest, snap, turn, metres, type Net, type Prefs } from './route.ts'

const net: Net = JSON.parse(readFileSync(new URL('../public/data/ski.json', import.meta.url), 'utf8'))
const all: Prefs = { colors: [true, true, true, true], pace: 1, closed: [] }
const lift = (n: string) => net.lifts.find(l => l.name.startsWith(n))!
const at = (n: number) => [{ n, s: 0 }]
const home = at(lift('Sainte-Marie').a), H = 3600

test('chaque remontée est atteignable depuis Sainte-Marie, et on peut en revenir', () => {
  const L = latest(net, all, home)
  const ko = net.lifts.filter(l => !route(net, all, home, at(l.a), 9 * H) || L[l.b] < 0).map(l => l.name)
  assert.deepEqual(ko, [])
})
test('une couleur refusée n’est jamais empruntée', () => {
  for (const colors of [[true, true, false, false], [true, false, false, false], [true, false, true, false]])
    for (const l of net.lifts) {
      const r = route(net, { ...all, colors }, home, at(l.a), 10 * H)
      if (r) for (const s of r.steps) assert.ok(s.color < 0 || colors[s.color], `${l.name} via ${s.name}`)
    }
})
test('l’heure limite est exacte : juste avant on rentre, juste après non', () => {
  const from = at(lift('Homme de Pierre').a), L = latest(net, all, home)[from[0].n]
  assert.ok(L > 12 * H && L < 16.5 * H, String(L / H))
  assert.ok(route(net, all, from, home, L - 5))
  const late = route(net, all, from, home, L + 60)
  assert.ok(!late || late.end > 17 * H)
})
test('une remontée fermée n’est jamais prise', () => {
  const ids = (...n: string[]) => n.map(x => 'l' + lift(x).id), from = at(lift('Mélézet R4').a)
  const r = route(net, { ...all, closed: ids('Razis', 'Plate') }, from, home, 10 * H)!
  assert.ok(!r.steps.some(s => /Razis|Plate de la Nonne R5/.test(s.name)))
  assert.equal(route(net, { ...all, closed: ids('Razis', 'Plate', 'Bergerie') }, from, home, 10 * H), null)
})
test('plan officiel : on rentre à Sainte-Marie en vertes et bleues depuis les liaisons', () => {
  const L = latest(net, { ...all, colors: [true, true, false, false] }, home)
  for (const n of ['Mayt', 'Peyrol', 'Razis', 'Plate', 'Bergerie']) assert.ok(L[lift(n).b] > 0, n)
  assert.ok(L[lift('Homme de Pierre').a] > 0)
})
test('plan officiel : la descente du Bois Noir vers Sainte-Marie est rouge, pas bleue', () => {
  const base = lift('Bois Noir')
  assert.equal(route(net, { ...all, colors: [true, true, false, false] }, at(base.b), at(base.a), 10 * H), null)
  assert.ok(route(net, all, at(base.b), at(base.a), 10 * H))
})
test('hors horaires : refusé par défaut, possible et signalé si on les ignore', () => {
  const from = at(lift('Homme de Pierre').a), t = 21 * H, c = lift('Plate')
  assert.equal(route(net, all, from, home, t), null)
  const r = route(net, { ...all, anyHour: true }, from, home, t)!
  assert.ok(r.steps.filter(s => s.kind === 'lift').every(s => s.shut))
  assert.ok(!route(net, { ...all, anyHour: true }, from, home, 11 * H)!.steps.some(s => s.shut))
  const avoid = route(net, { ...all, anyHour: true, closed: ['l' + c.id] }, from, home, t)
  assert.ok(!avoid?.steps.some(s => s.name === c.name)) // une fermeture notée à la main reste respectée
})
test('le tracé d’un trajet est continu, sans morceau en double', () => {
  const r = route(net, { ...all, colors: [true, true, false, false] }, at(lift('Homme de Pierre').a), home, 13 * H)!
  const drawn = r.coords.reduce((x, c, i, a) => i ? x + metres(a[i - 1], c) : 0, 0)
  assert.ok(Math.abs(drawn - r.len) < r.len * .01, `${drawn} / ${r.len}`)
})
test('le sens du virage : gauche négatif, droite positif', () => {
  const o: [number, number] = [6.66, 44.59], n: [number, number] = [6.66, 44.591], e: [number, number] = [6.662, 44.591], w: [number, number] = [6.658, 44.591]
  assert.equal(Math.round(turn([o, n], [n, e])), 90)
  assert.equal(Math.round(turn([o, n], [n, w])), -90)
  assert.equal(Math.round(turn([o, n], [n, [6.66, 44.592]])), 0)
})
test('hors du domaine, aucun point d’accroche', () => assert.equal(snap(net, [2.35, 48.85]).length, 0))
test('exemples lisibles', () => {
  for (const [a, b, c] of [['Homme de Pierre', 'Sainte-Marie', [true, true, false, false]], ['Sainte-Marie', 'Homme de Pierre', [true, true, true, true]]] as const) {
    const r = route(net, { ...all, colors: [...c] }, at(lift(a).a), at(lift(b).a), 13 * H)
    console.log(a, '→', b, r && Math.round((r.end - r.start) / 60) + ' min', r?.steps.map(s => `${s.kind[0]}:${s.name}[${s.color}] ${Math.round(s.len)}m ${Math.round(s.dz)} ${Math.round(s.secs)}s`))
  }
})
test('Sagnettes et Route à Carlos : on y va et on en repart', () => {
  for (const name of ['Sagnettes', 'Route à Carlos']) {
    const w = net.ways.find(w => w.name === name)!
    assert.ok(route(net, all, home, at(w.nodes[0]), 11 * H), `aller ${name}`)
    const back = route(net, all, at(w.nodes[Math.floor(w.nodes.length / 2)]), home, 11 * H)
    assert.equal(back?.steps[0].name, name)
  }
})
