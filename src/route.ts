// Moteur d’itinéraire : graphe orienté pistes + remontées. Heures en secondes depuis minuit (horaires des remontées en minutes).
export type P = [number, number, number]
export type Way = { id: number; name: string; color: number; nodes: number[]; len: number; ok: boolean; est?: boolean }
export type Lift = { id: number; name: string; type: string; a: number; b: number; secs: number; len: number; open: number; close: number; est: boolean; geom: [number, number][] }
export type Net = { date: string; nodes: P[]; edges: [number, number, number, number, number][]; ways: Way[]; lifts: Lift[]; poi: { name: string; kind: string; place?: string; p: [number, number]; ele?: string }[] }
export type Prefs = { colors: boolean[]; pace: number; closed: string[]; anyHour?: boolean } // anyHour : ignorer les horaires, qui peuvent être faux
export type Step = { kind: 'piste' | 'lift' | 'walk'; name: string; color: number; len: number; dz: number; secs: number; at: number; close?: number; est?: boolean; shut?: boolean; coords: [number, number][] }
export type Seed = { n: number; s: number }
type Arc = { from: number; to: number; secs: number; len: number; dz: number; way: number; lift?: Lift; wait: number }

export const PISTES_CLOSE = 17 * 3600 // après la dernière remontée, passage des pisteurs puis dameuses
const SKI = [[2.2, 2.6, 2.4, 2], [3.5, 4.5, 4.5, 3.5], [5, 7, 7.5, 6]] // m/s par allure puis couleur, arrêts compris
export const COLORS = ['verte', 'bleue', 'rouge', 'noire']

type XY = { readonly 0: number; readonly 1: number }
export const metres = (a: XY, b: XY) => Math.hypot((a[0] - b[0]) * 79260, (a[1] - b[1]) * 110570)
export const liftLabel = (l: Lift) => ({ chair_lift: 'Télésiège', mixed_lift: 'Télémix', gondola: 'Télécabine', magic_carpet: 'Tapis' } as Record<string, string>)[l.type] ?? 'Téléski'

function arcs(net: Net, p: Prefs): Arc[] {
  const out: Arc[] = [], closed = new Set(p.closed)
  for (const [from, to, len, dz, way] of net.edges) {
    const w = way < 0 ? null : net.ways[way]
    if (w && ((w.color >= 0 && !p.colors[w.color]) || closed.has('w' + w.id))) continue
    const g = dz / len, foot = g > .01 ? .6 : 1.3
    out.push({ from, to, len, dz, way, wait: 0, secs: len / (w && g < -.04 ? SKI[p.pace][Math.max(w.color, 0)] : foot) })
    // une portion presque plate se remonte en poussant sur les bâtons
    if (w && Math.abs(g) < .05) out.push({ from: to, to: from, len, dz: -dz, way, wait: 0, secs: len / .6 })
  }
  for (const l of net.lifts) if (!closed.has('l' + l.id))
    out.push({ from: l.a, to: l.b, len: l.len, dz: net.nodes[l.b][2] - net.nodes[l.a][2], way: -1, lift: l, secs: l.secs, wait: l.type === 'magic_carpet' ? 30 : 150 })
  return out
}

/** Tas binaire minimal [clé, noeud]. */
class Heap {
  h: [number, number][] = []
  push(k: number, n: number) {
    const h = this.h; let i = h.push([k, n]) - 1
    while (i && h[(i - 1) >> 1][0] > h[i][0]) { const p = (i - 1) >> 1;[h[i], h[p]] = [h[p], h[i]]; i = p }
  }
  pop() {
    const h = this.h, top = h[0], last = h.pop()!
    if (h.length) {
      h[0] = last
      for (let i = 0; ;) {
        let c = 2 * i + 1; if (c >= h.length) break
        if (c + 1 < h.length && h[c + 1][0] < h[c][0]) c++
        if (h[i][0] <= h[c][0]) break
        [h[i], h[c]] = [h[c], h[i]]; i = c
      }
    }
    return top
  }
}

export type Route = { steps: Step[]; start: number; end: number; len: number; drop: number; lifts: number; maxColor: number; coords: [number, number][]; endNode: number }

export function route(net: Net, p: Prefs, from: Seed[], to: Seed[], t0: number): Route | null {
  const by: Arc[][] = net.nodes.map(() => [])
  for (const a of arcs(net, p)) by[a.from].push(a)
  const best = new Float64Array(net.nodes.length).fill(Infinity), prev: (Arc | undefined)[] = [], h = new Heap()
  for (const s of from) if (t0 + s.s < best[s.n]) { best[s.n] = t0 + s.s; h.push(best[s.n], s.n) }
  const goal = new Map(to.map(s => [s.n, s.s]))
  let end = -1, endT = Infinity
  while (h.h.length) {
    const [t, n] = h.pop()
    if (t > best[n]) continue
    if (t >= endT) break
    const g = goal.get(n)
    if (g !== undefined && t + g < endT) { endT = t + g; end = n }
    for (const a of by[n]) {
      let board = t + a.wait
      if (a.lift && !p.anyHour) { board = Math.max(board, a.lift.open * 60); if (board > a.lift.close * 60) continue }
      const u = board + a.secs
      if (u < best[a.to]) { best[a.to] = u; prev[a.to] = a; h.push(u, a.to) }
    }
  }
  if (end < 0) return null
  const path: Arc[] = []
  let first = end
  while (prev[first]) { path.unshift(prev[first]!); first = prev[first]!.from }
  const xy = (n: number) => net.nodes[n].slice(0, 2) as [number, number]
  const steps: Step[] = []
  const lead = best[first] - t0
  if (lead > 60) steps.push({ kind: 'walk', name: 'Rejoindre le domaine', color: -1, len: 0, dz: 0, secs: lead, at: t0, coords: [] })
  for (const a of path) {
    const w = a.way < 0 ? null : net.ways[a.way], at = best[a.from], secs = best[a.to] - at
    const kind = a.lift ? 'lift' : w && w.color >= 0 ? 'piste' : 'walk'
    const name = a.lift ? a.lift.name : kind === 'piste' ? w!.name || `Piste ${COLORS[w!.color]}` : 'Liaison'
    const color = kind === 'piste' ? w!.color : -1
    const last = steps.at(-1)
    const pts = a.lift ? a.lift.geom : [xy(a.from), xy(a.to)]
    if (last && last.kind === kind && !a.lift && last.name === name && last.color === color) {
      last.len += a.len; last.dz += a.dz; last.secs += secs; last.coords.push(...pts)
    } else steps.push({ kind, name, color, len: a.len, dz: a.dz, secs, at, coords: [...pts], close: a.lift?.close, est: a.lift?.est, shut: !!p.anyHour && !!a.lift && (at + a.wait > a.lift.close * 60 || at + a.wait < a.lift.open * 60) })
  }
  const coords = steps.flatMap(s => s.coords) // avant la fusion, qui rallonge les étapes sur place
  const real = steps.filter(s => s.kind !== 'walk' || s.len > 60 || !s.len)
  // une jonction de quelques mètres ne mérite pas une étape ; deux bouts de la même piste se recollent
  const merged: Step[] = []
  for (const s of real) {
    const l = merged.at(-1)
    if (l && s.kind === 'piste' && l.kind === 'piste' && l.name === s.name && l.color === s.color) { l.len += s.len; l.dz += s.dz; l.secs += s.secs; l.coords.push(...s.coords) }
    else merged.push(s)
  }
  return {
    steps: merged, start: t0, end: endT, endNode: end, coords,
    len: path.reduce((x, a) => x + a.len, 0), drop: -path.reduce((x, a) => x + (a.lift ? 0 : Math.min(a.dz, 0)), 0),
    lifts: path.filter(a => a.lift).length, maxColor: Math.max(-1, ...steps.map(s => s.color)),
  }
}

/** Pour chaque noeud, l'heure limite de départ pour encore atteindre `home` (-Infinity si impossible). */
export function latest(net: Net, p: Prefs, home: Seed[]): Float64Array {
  const by: Arc[][] = net.nodes.map(() => [])
  for (const a of arcs(net, p)) by[a.to].push(a)
  const L = new Float64Array(net.nodes.length).fill(-Infinity), h = new Heap()
  for (const s of home) { L[s.n] = Math.max(L[s.n], PISTES_CLOSE - s.s); h.push(-L[s.n], s.n) }
  while (h.h.length) {
    const [k, n] = h.pop()
    if (-k < L[n]) continue
    for (const a of by[n]) {
      const v = (a.lift ? Math.min(L[n] - a.secs, a.lift.close * 60) : L[n] - a.secs) - a.wait
      if (v > L[a.from]) { L[a.from] = v; h.push(-v, a.from) }
    }
  }
  return L
}

/** Noeuds d'où entrer dans le réseau depuis un point, avec le temps à pied. */
export function snap(net: Net, p: XY, max = 1500): Seed[] {
  const d: [number, number][] = []
  const use = new Set<number>()
  for (const e of net.edges) { use.add(e[0]); use.add(e[1]) }
  let min = Infinity
  for (const n of use) { const m = metres(net.nodes[n], p); if (m < max) { d.push([m, n]); min = Math.min(min, m) } }
  return d.filter(x => x[0] <= min + 25).map(([m, n]) => ({ n, s: m }))
}

/** Distance d'un point à une ligne, et avancement en mètres le long de celle-ci. */
export function along(p: XY, line: XY[]) {
  let best = { d: Infinity, m: 0, i: 0 }, m = 0
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1], L = metres(a, b)
    const vx = (b[0] - a[0]) * 79260, vy = (b[1] - a[1]) * 110570
    const t = L ? Math.min(1, Math.max(0, ((p[0] - a[0]) * 79260 * vx + (p[1] - a[1]) * 110570 * vy) / (L * L))) : 0
    const d = metres(p, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
    if (d < best.d) best = { d, m: m + t * L, i }
    m += L
  }
  return best
}

/** Cap en degrés (0 = nord) de a vers b. */
export const cap = (a: XY, b: XY) => (Math.atan2((b[0] - a[0]) * 79260, (b[1] - a[1]) * 110570) * 180 / Math.PI + 360) % 360
/** Premier point à au moins `m` mètres de p, sinon le dernier. */
const far = <T extends XY>(p: XY, line: T[], m: number) => line.find(q => metres(p, q) >= m) ?? line.at(-1)
/** Cap de la ligne devant p. */
export function ahead(p: XY, line: XY[], m = 35) { const q = far(p, line, m); return q && metres(p, q) > 3 ? cap(p, q) : null }
/** Angle à prendre en passant d'un tronçon au suivant : négatif = gauche, positif = droite. */
export function turn(from: XY[], to: XY[], m = 40) {
  if (from.length < 2 || to.length < 2) return 0
  const end = from.at(-1)!, a = far(end, [...from].reverse(), m)!, b = far(to[0], to, m)!
  return ((cap(to[0], b) - cap(a, end) + 540) % 360) - 180
}
