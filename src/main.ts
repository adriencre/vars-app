import './style.css'
import { route, latest, snap, along, ahead, turn, metres, liftLabel, COLORS, PISTES_CLOSE, type Net, type Prefs, type Seed, type Route, type Step } from './route.ts'
import { createMap, pisteData, liftData, fc, line, Marker, Bounds, HEX, HEADING } from './map.ts'
import * as F from './friends.ts'
import { load, setHours, CREST, type Status } from './status.ts'

type LL = [number, number]
type Facts = [string, string][] // valeur, légende
type Place = { name: string; sub: string; color: number; p: LL; to: Seed[]; ids: string[]; info: Facts; search: string }
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!
const esc = (s: unknown) => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const hm = (s: number) => `${Math.floor(s / 3600)} h ${String(Math.floor(s % 3600 / 60)).padStart(2, '0')}`
const mins = (s: number) => { const m = Math.max(1, Math.round(s / 60)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` }
const km = (m: number) => m < 950 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`
const now = () => { const d = new Date(); return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds() }
const facts = (f: Facts) => f.length ? `<div class="facts">${f.map(([v, l]) => `<div><b>${v}</b>${l}</div>`).join('')}</div>` : ''
const ico = (d: string) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`
const CHAIR = 'M3 7 21 2M12 5v9m-5-3v6h10v-6M7 17l-2 4', FORK = 'M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21V3c-2.500 1-4 4-4 7s1.500 4 4 4', HOUSE = 'M4 11.500 12 4.500l8 7V20H4z', CROSS = 'M6 6l12 12M18 6 6 18'
const dot = (c: number) => `<i class="dot" style="background:${HEX[c] ?? '#7d8a96'}"></i>`

if (import.meta.env.DEV && location.search === '?demo') await import('./demo.ts') // faux GPS, absent de la version publiée

// ---- réglages, gardés sur le téléphone
const today = new Date().toDateString()
const conf = Object.assign({ colors: [true, true, true, true], pace: 1, margin: 15, closed: [] as string[], opened: [] as string[], day: today, me: crypto.randomUUID() as string, name: '', group: '', hue: Math.floor(Math.random() * 360) }, JSON.parse(localStorage.getItem('fb') ?? '{}'))
if (conf.day !== today) { conf.closed = []; conf.opened = []; conf.day = today } // ce qui a été noté hier ne vaut plus aujourd'hui
const save = () => localStorage.setItem('fb', JSON.stringify(conf))
save()

const net: Net = await fetch('/data/ski.json').then(r => { if (!r.ok) throw new Error('Données de la carte introuvables'); return r.json() })
// Dernier relevé des stations, gardé pour le hors ligne. Au-delà d'un jour il ne dit plus rien d'utile.
let live: Status | null = JSON.parse(localStorage.getItem('fb-live') ?? 'null')
const fresh = () => live && Date.now() - live.t < 86400000 ? live : null
/** Fermé d'après les stations, sauf ce que le skieur a vu ouvert, plus ce qu'il a vu fermé. */
const closed = (): string[] => [...new Set([...(fresh()?.closed ?? []).filter(i => !conf.opened.includes(i)), ...conf.closed])]
if (fresh()) setHours(net, live!)
const map = createMap(net, closed())
if (import.meta.env.DEV) Object.assign(window, { map })
const loaded = new Promise<void>(r => map.once('load', () => r()))
const setData = (id: string, d: any) => loaded.then(() => (map.getSource(id) as any).setData(d))
// Chargé ici et pas par MapLibre : dans Safari, son worker ne passe pas par le service worker, donc rien hors ligne.
fetch('/data/base.json').then(r => r.json()).then(d => setData('base', d)).catch(e => console.error('Fond de carte', e))

// ---- lieux
const homeLift = net.lifts.find(l => l.name.startsWith('Sainte-Marie'))!
const HOME: Place = { name: 'Sainte-Marie', sub: 'Bas des pistes', color: -1, p: homeLift.geom[0], to: [{ n: homeLift.a, s: 0 }], ids: [], info: [], search: '' }
const places: Place[] = []
{
  const groups = new Map<string, typeof net.ways>()
  for (const w of net.ways) if (w.name && w.ok && w.color >= 0) { const k = w.name + w.color; groups.set(k, [...groups.get(k) ?? [], w]) }
  for (const g of groups.values()) {
    const top = g.reduce((a, b) => net.nodes[a.nodes[0]][2] > net.nodes[b.nodes[0]][2] ? a : b).nodes[0]
    const low = Math.min(...g.map(w => net.nodes[w.nodes.at(-1)!][2])), len = g.reduce((x, w) => x + w.len, 0)
    places.push({ name: g[0].name, sub: `Piste ${COLORS[g[0].color]}`, color: g[0].color, p: net.nodes[top].slice(0, 2) as LL, to: [{ n: top, s: 0 }], ids: g.map(w => 'w' + w.id), info: [[km(len), 'de long'], [`${Math.round(net.nodes[top][2] - low)} m`, 'de dénivelé'], [`${Math.round(net.nodes[top][2])} m`, 'au départ']], search: '' })
  }
  for (const l of net.lifts) places.push({ name: l.name, sub: liftLabel(l), color: -1, p: l.geom[0], to: [{ n: l.a, s: 0 }], ids: ['l' + l.id], get info(): Facts { return [[hm(l.close * 60), l.est ? 'fermeture estimée' : 'dernier départ'], [mins(l.secs), 'de montée'], [`${Math.round(net.nodes[l.b][2])} m`, 'en haut']] }, search: '' })
  for (const p of net.poi) if (['restaurant', 'cafe', 'bar'].includes(p.kind)) places.push({ name: p.name, sub: p.kind === 'restaurant' ? 'Restaurant' : p.kind === 'bar' ? 'Bar' : 'Café', color: -1, p: p.p, to: snap(net, p.p, 600), ids: [], info: [], search: '' })
  places.push(HOME)
  for (const p of places) p.search = fold(p.name + ' ' + p.sub)
}

// ---- position
type Fix = { p: LL; acc: number; t: number; ele: number | null }
let flat = false
let me: Fix | null = null, fixes: Fix[] = [], follow = false, watching = false
let heading: number | null = null // direction du GPS seul : iOS redemande l’accès à la boussole à chaque lancement
let dest: Place | null = null, plan: Route | null = null, nav = false, step = 0
const prefs = (): Prefs => ({ colors: conf.colors, pace: conf.pace, closed: closed() })

/** Sur une remontée : proche du câble et en progression régulière vers le haut. */
function onLift() {
  if (!me) return null
  const tol = Math.min(35, Math.max(15, me.acc * 1.5)), past = fixes.filter(f => me!.t - f.t < 60000 && metres(f.p, me!.p) > 40)
  for (const l of past.length ? net.lifts : []) {
    const b = along(me.p, l.geom)
    if (b.d < tol && past.some(f => { const a = along(f.p, l.geom); return a.d < tol && b.m - a.m > 40 })) return { l, left: l.secs * (1 - b.m / l.len) }
  }
  return null
}
function seeds(): Seed[] {
  if (!me) return []
  const l = onLift()
  return l ? [{ n: l.l.b, s: l.left }] : snap(net, me.p)
}
function whereAmI() {
  if (!me) return { text: '', color: -1, ele: null as number | null }
  const l = onLift()
  let best = { d: Infinity, w: null as null | (typeof net.ways)[0], n: 0 }
  for (const w of net.ways) { const a = along(me.p, w.nodes.map(n => net.nodes[n])); if (a.d < best.d) best = { d: a.d, w, n: w.nodes[a.i] } }
  const ele = best.d < 40 ? net.nodes[best.n][2] : me.ele
  if (l) return { text: l.l.name, color: -1, ele: me.ele ?? ele }
  if (best.w && best.d < Math.max(25, Math.min(me.acc, 50))) return { text: best.w.name || (best.w.color < 0 ? 'Liaison' : `Piste ${COLORS[best.w.color]}`), color: best.w.color, ele }
  return { text: best.d < 3000 ? `À ${km(best.d)} de la piste ${best.w?.name || 'la plus proche'}` : 'Hors du domaine', color: -1, ele }
}

let L: Float64Array | null = null
const limits = () => L ??= latest(net, prefs(), HOME.to)
const limitFrom = (s: Seed[]) => s.reduce((m, x) => Math.max(m, limits()[x.n] - x.s), -Infinity)
const el = Object.assign(document.createElement('div'), { className: 'me' })
el.innerHTML = '<b></b>'
const marker = new Marker({ element: el, rotationAlignment: 'map', pitchAlignment: 'map' })

function onFix(g: GeolocationPosition) {
  const c = g.coords, f: Fix = { p: [c.longitude, c.latitude], acc: c.accuracy, t: g.timestamp, ele: c.altitude }
  const first = !me
  me = f; fixes = [...fixes.filter(x => f.t - x.t < 90000), f]
  if (c.heading != null && !Number.isNaN(c.heading) && (c.speed ?? 0) > 1) heading = c.heading
  el.classList.toggle('still', heading == null)
  if (!nav) marker.setLngLat(f.p).setRotation(heading ?? 0)
  if (first) marker.addTo(map)
  const r = f.acc, ring = Array.from({ length: 33 }, (_, i) => [f.p[0] + Math.cos(i * Math.PI / 16) * r / 79260, f.p[1] + Math.sin(i * Math.PI / 16) * r / 110570])
  setData('acc', fc([{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } }]))
  if (follow && !nav) map.easeTo({ center: f.p, duration: 900, ...(first ? { zoom: 15.5 } : {}) })
  record(f)
  refresh()
  if (nav) navigate()
  else if (first && dest) go(dest)
}
function refresh() {
  if (me) {
    const w = whereAmI()
    $('#here').hidden = false
    $('#here').innerHTML = `${w.color >= 0 ? dot(w.color) : ''}<b>${esc(w.text)}</b><small>${[w.ele ? `${Math.round(w.ele)} m d’altitude` : '', me.acc > 25 ? `GPS à ${Math.round(me.acc)} m près` : ''].filter(Boolean).join(' · ')}</small>`
    if (F.ready && conf.group) F.share({ id: conf.me, name: conf.name || 'Skieur', hue: conf.hue, p: me.p, ele: w.ele && Math.round(w.ele), acc: Math.round(me.acc), t: Date.now(), where: w.text }, fixes.length > 1 && metres(fixes[0].p, me.p) > 30)
  }
  const s = seeds(), d = $('#deadline'), h = $('#home'), big = $('#limit')
  h.className = big.textContent = ''
  if (!me) d.textContent = watching ? 'Recherche de ta position…' : 'Active ta position'
  else if (!s.length) d.textContent = 'Tu es hors du domaine'
  else {
    const lim = limitFrom(s), left = lim - conf.margin * 60 - now()
    if (now() < 8 * 3600 || now() > PISTES_CLOSE) d.textContent = 'Fermé à cette heure'
    else if (lim < 0) { d.textContent = 'Aucun retour avec tes couleurs'; h.className = 'late' }
    else if (lim < now()) { d.textContent = 'Trop tard d’après les horaires'; h.className = 'late' }
    else if (left < 0) { d.textContent = 'Pars maintenant, limite'; big.textContent = hm(lim); h.className = 'late' }
    else { d.textContent = 'Pars avant'; big.textContent = hm(lim - conf.margin * 60); if (left < 1800) h.className = 'soon' }
  }
}
setInterval(refresh, 20000)

function locate() {
  if (nav) return recenter()
  follow = true
  if (me) map.easeTo({ center: me.p, zoom: Math.max(map.getZoom(), 15.5) })
  if (watching) return
  if (!navigator.geolocation) return sheet('<h2>Pas de GPS</h2><p>Ce navigateur ne donne pas la position.</p>')
  watching = true; refresh()
  navigator.geolocation.watchPosition(onFix, e => {
    if (e.code === 1) { watching = false; follow = false; refresh(); sheet('<h2>Position refusée</h2><p>Sur iPhone : Réglages, Confidentialité et sécurité, Service de localisation, Sites web Safari, puis « Lorsque l’app est active » avec la position exacte.</p>') }
    else if (!me) { $('#here').hidden = false; $('#here').innerHTML = '<b>Recherche du signal GPS…</b>' }
  }, { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 })
}

// ---- panneau du bas
const S = $('#sheet')
const calm = matchMedia('(prefers-reduced-motion: reduce)')
function sheet(html: string, big = false) {
  clearTimeout(leaving); S.style.transform = ''
  const was = S.hidden ? '' : S.querySelector('header')?.textContent, y = S.scrollTop
  S.innerHTML = `<header><button class="x" data-do="close" aria-label="Fermer">${ico(CROSS)}</button></header>${html}`
  const head = S.querySelector('header')!; head.prepend(S.querySelector(':scope > :is(h2, #q)')!)
  // même panneau redessiné (un réglage vient de changer) : on garde la place dans la liste
  S.className = big ? 'big' : ''; S.hidden = false; S.scrollTop = was === head.textContent ? y : 0; $('#home').hidden = true
}
// Le clavier de l'iPhone recouvre la page sans la réduire : on remonte le panneau d'autant.
const vv = window.visualViewport
const keyboard = () => {
  const k = Math.max(0, innerHeight - vv!.height)
  document.documentElement.style.setProperty('--kb', `${k > 80 && vv!.scale === 1 ? k : 0}px`)
  if (k > 80) scrollTo(0, 0) // Safari décale la page pour montrer le champ, déjà visible ici
}
vv?.addEventListener('resize', keyboard); vv?.addEventListener('scroll', keyboard)
let leaving: ReturnType<typeof setTimeout> | undefined
const slideOut = () => { S.style.transform = 'translateY(100%)'; clearTimeout(leaving); leaving = setTimeout(() => { S.style.transform = ''; if (nav) S.hidden = true; else close() }, calm.matches ? 0 : 180) }
{ // glisser vers le bas pour fermer
  let y0: number | null = null, dy = 0
  S.addEventListener('touchstart', e => { dy = 0; y0 = S.scrollTop <= 0 && !(e.target as HTMLElement).closest('input') ? e.touches[0].clientY : null }, { passive: true })
  S.addEventListener('touchmove', e => {
    if (y0 == null) return
    dy = e.touches[0].clientY - y0
    if (dy <= 0) { y0 = null; dy = 0; S.classList.remove('drag'); S.style.transform = ''; return }
    e.preventDefault(); S.classList.add('drag'); S.style.transform = `translateY(${dy}px)`
  }, { passive: false })
  for (const n of ['touchend', 'touchcancel']) S.addEventListener(n, () => { if (y0 == null) return; y0 = null; S.classList.remove('drag'); if (dy > 90) slideOut(); else S.style.transform = '' })
}
function close() { S.hidden = true; $('#home').hidden = false; dest = plan = null; endNav(); if (!rec?.on) { lock?.release().catch(() => {}); lock = null }; drawRoute() }
const act: Record<string, (v: string, e: HTMLElement) => void> = { close: slideOut }
S.addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-do]'); if (b) act[b.dataset.do!](b.dataset.v ?? '', b) })

function show(p: Place) {
  dest = p
  const off = p.ids.length > 0 && p.ids.every(i => closed().includes(i))
  sheet(`<h2>${p.color >= 0 ? dot(p.color) : ''}${esc(p.name)}</h2><p>${esc(p.sub)}</p>${facts(p.info)}
    <div class="row"><button class="go" data-do="go">Y aller</button>${p.ids.length ? `<button data-do="toggle">${off ? 'Marquer ouverte' : 'Marquer fermée'}</button>` : ''}</div>
    ${net.ways.some(w => w.est && p.ids.includes('w' + w.id)) ? '<p class="note">Tracé repéré sur photo aérienne, à confirmer sur place.</p>' : ''}
    ${p.ids.length ? `<p class="${off ? 'warn' : 'note'}">${official(p.ids)}</p><p class="note">Ce que tu marques toi-même passe avant, jusqu’à ce soir.</p>` : ''}`)
}
const taken = (t: number) => `${new Date(t).toDateString() === new Date().toDateString() ? '' : 'hier à '}${hm(new Date(t).getHours() * 3600 + new Date(t).getMinutes() * 60)}`
function official(ids: string[]) {
  const s = fresh()
  if (ids.every(i => conf.closed.includes(i))) return 'Fermée : c’est toi qui l’as marquée.'
  if (ids.every(i => conf.opened.includes(i))) return 'Ouverte : c’est toi qui l’as marquée.'
  if (!s) return 'Ouverture inconnue : pas de relevé des stations depuis 24 h.'
  if (ids.every(i => s.closed.includes(i))) return `Fermée d’après les stations${!s.link && ids.some(i => CREST.includes(i)) ? ', comme la liaison Vars-Risoul' : ''}, relevé de ${taken(s.t)}.`
  return ids.some(i => s.known.includes(i)) ? `Ouverte ou prévue ouverte d’après la station, relevé de ${taken(s.t)}.` : 'La station ne publie pas l’ouverture de celle-ci.'
}
act.locate = () => locate()
act.go = () => dest && go(dest)
act.toggle = () => {
  const p = dest!, off = p.ids.every(i => closed().includes(i)), rest = (a: string[]) => a.filter(i => !p.ids.includes(i))
  conf.closed = off ? rest(conf.closed) : [...rest(conf.closed), ...p.ids]
  conf.opened = off ? [...rest(conf.opened), ...p.ids] : rest(conf.opened)
  changed(); show(p)
}
function changed() { L = null; save(); setData('pistes', pisteData(net, closed())); setData('lifts', liftData(net, closed())); refresh() }

let asking = false
/** Redemande l'état aux stations s'il a plus de 10 min. Sans réseau, on garde le dernier relevé. */
async function update() {
  if (asking || !navigator.onLine || (live && Date.now() - live.t < 600000)) return
  asking = true
  const state = () => closed().sort().join() + net.lifts.map(l => [l.open, l.close, l.est]), before = state()
  try { live = await load(net); setHours(net, live); localStorage.setItem('fb-live', JSON.stringify(live)) } catch (e) { console.warn('Ouvertures', e); return } finally { asking = false }
  if (state() === before) return
  changed()
  if (nav && me && seeds().length) {
    const r = find(seeds(), dest!.to, now())
    if (r) { plan = r; step = 0; navigate() } else sheet('<h2>Une fermeture bloque ton trajet</h2><p class="warn">Les stations viennent de fermer une piste ou une remontée, et il n’y a pas d’autre chemin avec tes couleurs. Suis le balisage et demande aux pisteurs.</p>')
  } else if (!nav && plan && S.querySelector('.hero')) go(dest!)
}
addEventListener('online', update); setInterval(update, 60000)

function drawRoute() { setData('route', fc(plan ? plan.steps.filter(s => s.coords.length > 1).map(s => line(s.coords, { kind: s.kind })) : [])) }

/** Trajet dans les horaires connus, sinon sans en tenir compte : ses remontées sont alors marquées `shut`. */
const find = (s: Seed[], to: Seed[], t: number) => (t > 8.5 * 3600 && t < PISTES_CLOSE ? route(net, prefs(), s, to, t) : null) ?? route(net, { ...prefs(), anyHour: true }, s, to, t)
const origin = () => { const s = seeds(); return s.length ? { s, name: 'ta position' } : { s: HOME.to, name: 'Sainte-Marie' } }

function go(p: Place) {
  dest = p
  if (p === HOME && me && !seeds().length) return sheet('<h2>Tu es loin des pistes</h2><p>Le trajet de retour et l’heure limite s’affichent dès que tu es à moins de 1,5 km du domaine.</p>')
  const o = origin(), t = now()
  plan = find(o.s, p.to, t)
  drawRoute()
  if (!plan) return noRoute(p, o.s, t)
  const shut = plan.steps.filter(s => s.shut)
  const r = plan, back = limits()[r.endNode]
  const warn = p === HOME || shut.length ? '' : back < 0 ? 'Depuis l’arrivée, aucun retour à Sainte-Marie avec tes couleurs.' : r.end > back ? 'En y allant, tu ne pourras plus rentrer à Sainte-Marie à skis.' : ''
  const estim = r.steps.some(s => s.est)
  sheet(`<h2>${esc(p.name)}</h2><p>Depuis ${o.name}</p>
    <div class="hero"><strong>${mins(r.end - r.start)}</strong><span>arrivée <b>${hm(r.end)}</b></span></div>
    ${facts([[`${r.lifts}`, r.lifts > 1 ? 'remontées' : 'remontée'], [`${Math.round(r.drop)} m`, 'de descente'], [r.maxColor < 0 ? '–' : dot(r.maxColor) + COLORS[r.maxColor], 'au plus dur']])}
    ${shut.length ? `<p class="warn">Fermé à ton passage d’après l’horaire : ${shut.map(s => esc(s.name)).join(', ')}. Vérifie sur place avant de t’engager.</p>` : ''}
    ${warn ? `<p class="warn">${warn}</p>` : p === HOME || shut.length ? '' : `<p>Pour rentrer ensuite, repars avant <b>${hm(back - conf.margin * 60)}</b>.</p>`}
    <div class="row">${!me ? '<button class="go" data-do="locate">Activer ma position</button>' : `<button class="go" data-do="start" ${o.name === 'ta position' ? '' : 'disabled'}>${o.name === 'ta position' ? 'Démarrer' : 'Tu es trop loin des pistes'}</button>`}</div>
    ${stepsHtml(r, -1)}
    <p class="note">Temps estimés, sans la file d’attente.${estim ? ' Les horaires des remontées de Risoul marqués « estimé » sont à vérifier sur place.' : ''} Vérifie les ouvertures : <a href="https://www.vars.com/fr/a-faire-sur-place/infolive/bulletin-ouverture/" target="_blank" rel="noopener">Vars</a>, <a href="https://risoul.labellemontagne.com/fr/ouverture-des-pistes/" target="_blank" rel="noopener">Risoul</a>.</p>`)
  const b = new Bounds(); r.coords.forEach(c => b.extend(c))
  if (r.coords.length && !nav) { follow = false; map.fitBounds(b, { padding: { top: 140, bottom: innerHeight * .6, left: 40, right: 70 }, pitch: 50, bearing: map.getBearing(), maxZoom: 15.5 }) }
}
function noRoute(p: Place, s: Seed[], t: number) {
  // quelle couleur débloquerait le trajet ? on l'annonce, on ne l'active jamais seul
  const c = [...conf.colors]; let need: number[] = []
  for (let i = 0; i < 4; i++) if (!c[i]) { c[i] = true; need.push(i); if (route(net, { ...prefs(), colors: c, anyHour: true }, s, p.to, t)) break; if (i === 3) need = [] }
  if (need.length && !route(net, { ...prefs(), colors: c, anyHour: true }, s, p.to, t)) need = []
  sheet(`<h2>Pas de trajet vers ${esc(p.name)}</h2><p>${need.length ? `Avec tes couleurs, c’est impossible. Il faudrait aussi accepter : ${need.map(i => dot(i) + COLORS[i]).join(', ')}.` : 'Les pistes ou remontées nécessaires sont fermées. Si tu en vois une ouverte, touche-la sur la carte puis « Marquer ouverte ».'}</p>
    <div class="row"><button data-do="settings">Changer mes couleurs</button></div>
    <p class="note">Pour rentrer autrement : <a href="https://www.vars.com/fr/a-faire-sur-place/circuler-sur-place/navettes-gratuites-de-vars/" target="_blank" rel="noopener">navettes gratuites de Vars</a>.</p>`)
}
const stepsHtml = (r: Route, cur: number) => `<ol>${r.steps.map((s, i) => i < cur ? '' : `<li class="${s.kind}${i === cur ? ' cur' : ''}" style="--c:${s.kind === 'piste' ? HEX[s.color] ?? '#7d8a96' : 'var(--ink)'}"><div><b>${esc(s.name)}</b><small>${s.kind === 'lift' ? `${s.shut ? 'Fermée d’après l’horaire : ' : 'Avant '}${hm(s.close! * 60)}${s.est ? ' (estimé)' : ''}` : s.len ? `${km(s.len)}${s.kind === 'piste' && s.dz < -5 ? ` · ${Math.round(-s.dz)} m de descente` : ''}` : 'À pied ou en navette'}</small></div><span>${mins(s.secs)}</span></li>`).join('')}</ol>`

// ---- guidage : caméra derrière le skieur, carte dans le sens de la marche
let lock: WakeLockSentinel | null = null
const awake = () => navigator.wakeLock?.request('screen').then(l => { lock = l }).catch(() => {})
document.addEventListener('visibilitychange', () => { if (!document.hidden) { refresh(); update(); if (nav || rec?.on) awake() } })
let anim = 0, course = 0, zoomTo: number | null = null, holding = false
/** Le GPS donne un point par seconde : on glisse de l'un à l'autre, repère et caméra ensemble. */
function glide(to: LL, bearing: number) {
  cancelAnimationFrame(anim)
  const p0 = marker.getLngLat(), b0 = course, t0 = performance.now(), z0 = map.getZoom(), z1 = zoomTo, db = ((bearing - b0 + 540) % 360) - 180
  const tick = () => {
    const k = calm.matches ? 1 : Math.min(1, (performance.now() - t0) / 1000), at: LL = [p0.lng + (to[0] - p0.lng) * k, p0.lat + (to[1] - p0.lat) * k]
    course = (b0 + db * k + 360) % 360
    marker.setLngLat(at).setRotation(course)
    // pas de caméra pendant un geste : jumpTo l'interromprait
    if (follow && !holding) map.jumpTo({ center: at, bearing: course, pitch: flat ? 0 : 64, padding: { top: innerHeight * .38, bottom: 0, left: 0, right: 0 }, ...(z1 == null ? {} : { zoom: z0 + (z1 - z0) * k }) })
    if (k < 1) anim = requestAnimationFrame(tick); else if (follow && z1 === zoomTo) zoomTo = null
  }
  tick()
}
const canvas = map.getCanvasContainer()
canvas.addEventListener('pointerdown', () => { holding = true })
for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => { holding = false })
map.on('dragstart', () => { follow = false; $('#recenter').hidden = !nav })
function recenter() { follow = true; $('#recenter').hidden = true; zoomTo = 16.4; if (me) navigate() }
$('#recenter').onclick = recenter
function endNav() {
  if (!nav) return
  nav = false; cancelAnimationFrame(anim); zoomTo = null; document.body.classList.remove('nav')
  for (const i of ['#banner', '#navbar', '#recenter']) $(i).hidden = true
  if (me) marker.setLngLat(me.p).setRotation(heading ?? 0)
  map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 })
}
act.start = () => { nav = true; step = 0; course = map.getBearing(); document.body.classList.add('nav'); S.hidden = true; $('#home').hidden = true; awake(); recenter() }
act.steps = () => { if (plan) sheet(`<h2>Étapes</h2>${stepsHtml(plan, step)}`) }
act.stop = () => close()
$('#navbar').addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-do]'); if (b) act[b.dataset.do!]('', b) })

const arrow = (deg: number) => (deg = Math.abs(deg) < 25 ? 0 : deg, `<svg class="turn" viewBox="0 0 24 24" style="transform:rotate(${Math.round(deg)}deg)"><path d="M12 21V4M5 11l7-7 7 7"/></svg>`)
const chair = `<svg class="turn" viewBox="0 0 24 24"><path d="${CHAIR}"/></svg>`
const flag = '<svg class="turn" viewBox="0 0 24 24"><path d="M6 22V3h12l-3 4.500 3 4.500H6"/></svg>'
const chip = (s: Step) => s.kind === 'piste' ? `<span class="chip" style="background:${HEX[s.color]}">${esc(s.name)}</span>` : `<b>${esc(s.name)}</b>`
const said = (d: number) => Math.abs(d) < 25 ? 'Tout droit' : Math.abs(d) > 140 ? 'Demi-tour' : `${Math.abs(d) < 60 ? 'Légèrement à' : 'À'} ${d < 0 ? 'gauche' : 'droite'}`

function navigate() {
  if (!me || !dest || !plan) return
  if (metres(me.p, net.nodes[plan.endNode]) < 40 && step >= plan.steps.length - 2) { const n = dest.name; close(); return sheet(`<h2>Tu es arrivé</h2><p>${esc(n)}, à ${hm(now())}.</p><div class="row"><button class="go" data-do="close">Terminer</button></div>`) }
  const measure = () => plan!.steps.map(s => s.coords.length > 1 ? along(me!.p, s.coords) : { d: Infinity, m: 0, i: 0 })
  let d = measure()
  const tol = 50 + Math.min(me.acc, 50), before = step
  // on avance étape par étape : une piste croisée plus loin ne doit pas faire sauter le guidage
  while (step < plan.steps.length - 1 && d[step + 1].d < 20 && (d[step].d > 20 || d[step].m > plan.steps[step].len - 25)) step++
  if (d[step].d > tol) {
    const k = d.findIndex((x, i) => i > step && x.d < 25)
    if (k > 0) step = k
    else if (!(step === 0 && !plan.steps[0].coords.length && plan.steps[1] && d[1].d < 1500 && now() - plan.start < 60)) {
      const s = seeds(), r = find(s, dest.to, now())
      if (!r) { const p = dest; endNav(); return noRoute(p, s, now()) }
      plan = r; step = 0; d = measure()
    }
  }
  const s = plan.steps[step], next = plan.steps[step + 1], at = d[step], left = Math.max(0, s.len - at.m), up = onLift()
  const rest = plan.steps.slice(step + 1).reduce((x, q) => x + q.secs, 0) + (s.len ? s.secs * left / s.len : s.secs)
  const dist = plan.steps.slice(step + 1).reduce((x, q) => x + q.len, 0) + left
  const missed = plan.steps.slice(step).find(q => q.kind === 'lift' && !(q === s && up) && (q.shut || now() + (q === s ? 0 : q.at - s.at) > q.close! * 60))
  // « Liaison » ne dit rien à personne : on annonce la piste ou la remontée qu'elle rejoint
  const named = plan.steps.slice(step + 1).find(q => q.kind !== 'walk')
  const deg = next ? turn(s.coords, next.coords) : 0
  const [icon, big, small] =
    s.kind === 'lift' && !up ? [chair, 'Prends la remontée', chip(s)]
    : !s.coords.length ? [arrow(0), 'Rejoins le domaine', named ? chip(named) : '']
    : !named ? [flag, `Arrivée dans ${km(left)}`, `<b>${esc(dest.name)}</b>`]
    : s.kind === 'lift' ? [arrow(deg), `En haut : ${said(deg).toLowerCase()}`, chip(named)]
    : named.kind === 'lift' ? [chair, km(left + (next === named ? 0 : next!.len)), chip(named)]
    : [arrow(deg), `${km(left)} · ${said(deg).toLowerCase()}`, chip(named)]
  $('#banner').hidden = $('#navbar').hidden = false
  $('#banner').innerHTML = `${icon}<div><strong>${big}</strong>${small}</div>`
  // textes seulement : recréer les boutons à chaque point GPS ferait perdre l'appui en cours
  $('#missed').hidden = !missed; $('#missed').textContent = missed ? `${missed.name} : hors horaires connus` : ''
  $('#eta').innerHTML = `<strong>${mins(rest)}</strong><span>${km(dist)} · arrivée ${hm(now() + rest)}</span>`
  // seul le trajet restant est surligné
  setData('route', fc(plan.steps.slice(step).map((q, i) => ({ q, c: i || !q.coords.length || at.d > tol ? q.coords : [me!.p, ...q.coords.slice(at.i + 1)] })).filter(x => x.c.length > 1).map(x => line(x.c, { kind: x.q.kind }))))
  if (step !== before) zoomTo = s.kind === 'lift' ? 15.4 : 16.4
  const front = [...s.coords.slice(at.i + 1), ...(next?.coords ?? [])]
  glide(me.p, (at.d < tol ? ahead(me.p, front) : null) ?? heading ?? course)
}

// ---- recherche
/** Champ + liste. `extra` ajoute une ligne sous les résultats, selon le texte tapé. */
function finder(hint: string, list: Place[], what: string, extra = (_: string) => '') {
  sheet(`<input id="q" type="search" placeholder="${hint}" aria-label="${hint}" autocomplete="off" autocorrect="off" enterkeyhint="search"><div id="hits"></div>`, true)
  const q = $<HTMLInputElement>('#q')
  q.oninput = () => {
    const w = fold(q.value).split(/\s+/).filter(Boolean)
    const starts = (p: Place) => w.every(k => ` ${p.search}`.includes(` ${k}`)) // « 2 » : Mélézet 2 avant Mélézet 1 R12
    const hits = list.filter(p => w.every(k => p.search.includes(k))).sort((a, b) => +starts(b) - +starts(a) || a.name.localeCompare(b.name))
    $('#hits').innerHTML = hits.map(p => `<button data-do="${what}" data-v="${places.indexOf(p)}">${p.color >= 0 ? dot(p.color) : ico(p === HOME ? HOUSE : p.ids.length ? CHAIR : FORK)}<b>${esc(p.name)}</b><small>${esc(p.sub)}</small></button>`).join('') + extra(q.value.trim()) || '<p>Aucun résultat. Essaie un nom du plan des pistes.</p>'
    S.scrollTop = 0
  }
  q.onkeydown = e => { if (e.key === 'Enter') q.blur() } // « Rechercher » range le clavier pour voir la liste
  q.oninput(null as any); q.focus({ preventScroll: true })
}
$('#search').onclick = () => finder('Piste, remontée, restaurant', places, 'pick')
act.pick = v => { const p = places[+v]; follow = false; map.easeTo({ center: p.p, zoom: 14.6 }); show(p) }
// sans position, on l'active d'abord : onFix lance le trajet au premier point reçu
$('#home').onclick = () => { if (me) go(HOME); else { dest = HOME; locate() } }

// ---- réglages
const installed = matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone
function settings() {
  const seg = (what: string, items: [number, string][], cur: number) => `<div class="seg">${items.map(([v, t]) => `<button data-do="${what}" data-v="${v}" aria-pressed="${v === cur}">${t}</button>`).join('')}</div>`
  sheet(`<h2>Réglages</h2>
    <section class="card sos"><h3>Secours</h3><div class="row"><a class="btn" href="tel:+33492465814"><b>Vars</b>04 92 46 58 14</a><a class="btn" href="tel:+33492462957"><b>Risoul</b>04 92 46 29 57</a><a class="btn" href="tel:112"><b>Urgences</b>112</a></div></section>
    <section class="card"><h3>Pistes acceptées</h3><div class="picks">${COLORS.map((c, i) => `<button data-do="color" data-v="${i}" aria-pressed="${conf.colors[i]}" style="--c:${HEX[i]}">${dot(i)}${c[0].toUpperCase()}${c.slice(1)}s</button>`).join('')}</div>
    <h3>Allure</h3>${seg('pace', [[0, 'Tranquille'], [1, 'Normale'], [2, 'Rapide']], conf.pace)}
    <h3>Marge pour rentrer</h3>${seg('margin', [10, 15, 30, 45].map(m => [m, `${m} min`]), conf.margin)}
    ${conf.closed.length || conf.opened.length ? '<div class="row"><button data-do="reopen">Oublier ce que j’ai marqué</button></div>' : ''}</section>
    <section class="card"><h3>Ouvertures</h3><p>${fresh() ? `Relevé des stations de ${taken(live!.t)}. Liaison Vars-Risoul ${live!.link ? 'ouverte ou prévue' : 'fermée'}. Les pistes fermées sont en pointillés gris et évitées.` : 'Pas de relevé depuis 24 h : les fermetures sont inconnues.'} Mis à jour tout seul dès qu’il y a du réseau.</p></section>
    <section class="card"><h3>Carte hors connexion</h3><p id="off">À télécharger en Wi-Fi, environ 20 Mo.</p><div class="row"><button class="go" data-do="download">Télécharger la carte</button></div>
    ${installed ? '' : '<p class="note">D’abord, ajoute l’app : bouton Partager de Safari, puis « Sur l’écran d’accueil ». Ouvre-la depuis l’icône et télécharge la carte là.</p>'}</section>
    <section class="card"><h3>Piste manquante</h3><p>Descends-la avec l’app ouverte à l’écran : le tracé s’enregistre.</p><div class="row"><button data-do="rec">${rec ? 'Voir mon enregistrement' : 'Enregistrer une piste'}</button></div></section>
    <p class="note">Le balisage sur place a toujours raison. Carte du ${net.date.split('-').reverse().join('/')}. Pistes © OpenStreetMap, relief © Mapterhorn.</p>`, true)
  offline()
}
act.settings = settings; $('#settings').onclick = settings
act.color = v => { const c = [...conf.colors]; c[+v] = !c[+v]; if (c.some(Boolean)) conf.colors = c; changed(); settings() }
act.pace = v => { conf.pace = +v; changed(); settings() }
act.margin = v => { conf.margin = +v; changed(); settings() }
act.reopen = () => { conf.closed = []; conf.opened = []; changed(); settings() }
const demList = () => fetch('/data/dem.json').then(r => r.json() as Promise<string[]>)
async function offline() {
  if (!('caches' in window)) return
  const [list, c] = [await demList(), await caches.open('dem')]
  const n = (await c.keys()).length, p = document.querySelector('#off')
  if (p && n >= list.length && navigator.serviceWorker?.controller) { p.textContent = 'Carte téléchargée. Elle marche sans réseau.'; p.className = 'ok'; $('[data-do=download]').hidden = true }
}
act.download = async (_, b) => {
  const p = $('#off'); (b as HTMLButtonElement).disabled = true
  try {
    if (!('caches' in window) || !navigator.serviceWorker?.controller) throw new Error('Recharge la page puis réessaie : l’app finit de s’installer.')
    navigator.storage?.persist?.()
    const list = await demList(), c = await caches.open('dem'); let n = 0
    const todo = [...list]
    await Promise.all(Array.from({ length: 6 }, async () => {
      for (let f; f = todo.pop();) {
        if (!await c.match('/dem/' + f)) { const r = await fetch('/dem/' + f); if (!r.ok) throw new Error('Téléchargement interrompu. Réessaie, il reprendra où il en était.'); if (!await c.match('/dem/' + f)) await c.put('/dem/' + f, r) }
        p.textContent = `Téléchargement ${Math.round(++n / list.length * 100)} %`
      }
    }))
    await offline()
  } catch (e) { p.textContent = e instanceof TypeError ? 'Pas de réseau. Réessaie, le téléchargement reprendra où il en était.' : (e as Error).message }
  (b as HTMLButtonElement).disabled = false
}

// ---- enregistrement d'une piste absente de la carte, écrit au fur et à mesure sur le téléphone
type Rec = { name: string; on: boolean; pts: [number, number, number | null, number][] }
let rec: Rec | null = JSON.parse(localStorage.getItem('fb-rec') ?? 'null')
const recLen = () => rec!.pts.reduce((x, p, i, a) => i ? x + metres(a[i - 1], p) : 0, 0)
function saveRec() {
  if (rec) localStorage.setItem('fb-rec', JSON.stringify(rec)); else localStorage.removeItem('fb-rec')
  $('#rec').hidden = !rec?.on
  if (rec?.on) $('#rec').textContent = `Enregistre ${km(recLen())} · Arrêter`
}
function record(f: Fix) {
  if (!rec?.on || f.acc > 25) return // trop imprécis pour dessiner une piste
  const last = rec.pts.at(-1)
  if (last && metres(last, f.p) < 5) return
  rec.pts.push([f.p[0], f.p[1], f.ele, f.t]); saveRec()
}
const gpx = (r: Rec) => `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Foret Blanche" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>${esc(r.name)}</name><trkseg>\n${r.pts.map(p => `<trkpt lat="${p[1].toFixed(6)}" lon="${p[0].toFixed(6)}">${p[2] == null ? '' : `<ele>${p[2].toFixed(1)}</ele>`}<time>${new Date(p[3]).toISOString()}</time></trkpt>`).join('\n')}\n</trkseg></trk></gpx>`
act.rec = () => {
  if (!rec) return finder('Quelle piste enregistres-tu ?', places.filter(p => p.color >= 0), 'recname', t => t ? `<button data-do="recname" data-n="${esc(t)}"><i class="dot"></i><b>Autre piste : ${esc(t)}</b></button>` : '')
  if (rec.on) return sheet(`<h2>${esc(rec.name)}</h2><p>Enregistrement en cours, ${km(recLen())}.</p><div class="row"><button class="go" data-do="recstop">Arrêter</button></div>`)
  sheet(`<h2>${esc(rec.name)}</h2><p>${rec.pts.length < 2 ? 'Aucun tracé : le GPS n’a pas donné de position assez précise.' : `${km(recLen())} enregistrés, ${rec.pts.length} points.`}</p>
    <div class="row"><button class="go" data-do="recsend" ${rec.pts.length < 2 ? 'disabled' : ''}>Envoyer le fichier</button><button data-do="recdel">Effacer</button></div>
    <p class="note">Le tracé reste sur ce téléphone jusqu’à ce que tu l’effaces.</p>`)
}
act.recname = (v, e) => {
  const p = places[+v], name = (e.dataset.n ?? `${p.name} (${p.sub.toLowerCase()})`).slice(0, 60)
  sheet(`<h2>${esc(name)}</h2><p>Place-toi tout en haut, démarre, puis arrête en bas. Garde l’app ouverte : l’écran reste allumé.</p>
    <div class="row"><button class="go" data-do="recstart" data-v="${esc(name)}">Démarrer l’enregistrement</button></div>`)
}
act.recstart = name => { rec = { name, on: true, pts: [] }; saveRec(); close(); locate(); awake() }
act.recstop = () => { rec!.on = false; saveRec(); if (!nav) { lock?.release().catch(() => {}); lock = null }; act.rec('', S) }
act.recdel = (_, b) => { if (b.dataset.sure) { rec = null; saveRec(); close() } else { b.dataset.sure = '1'; b.textContent = 'Effacer pour de bon' } }
act.recsend = async () => {
  const file = new File([gpx(rec!)], `${fold(rec!.name).replace(/[^a-z0-9]+/g, '-')}.gpx`, { type: 'application/gpx+xml' })
  if (navigator.canShare?.({ files: [file] })) return void navigator.share({ files: [file] }).catch(() => {})
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name })
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}
$('#rec').onclick = () => act.recstop('', S)

// ---- amis
const pins = new Map<string, InstanceType<typeof Marker>>()
let online = false
const ago = (t: number) => { const s = (Date.now() - t) / 1000; return s < 60 ? 'à l’instant' : `il y a ${mins(s)}` }
function drawFriends() {
  for (const [id, m] of pins) if (!F.friends.has(id)) { m.remove(); pins.delete(id) }
  for (const f of F.friends.values()) {
    let m = pins.get(f.id)
    if (!m) {
      const e = document.createElement('button'); e.className = 'pal'; e.onclick = ev => { ev.stopPropagation(); if (!nav) showFriend(f.id) }
      m = new Marker({ element: e, anchor: 'bottom' }).setLngLat(f.p).addTo(map); pins.set(f.id, m)
    }
    m.setLngLat(f.p)
    const e = m.getElement(), old = Date.now() - f.t > 120000
    e.textContent = f.name + (old ? ` · ${mins((Date.now() - f.t) / 1000)}` : ''); e.style.background = old ? '#7d8a96' : `hsl(${f.hue} 65% 38%)`
  }
}
setInterval(drawFriends, 30000)
function showFriend(id: string) {
  const f = F.friends.get(id); if (!f) return
  show({ name: f.name, sub: `${f.where}${f.ele ? ` · ${f.ele} m` : ''} · ${ago(f.t)}`, color: -1, p: f.p, to: snap(net, f.p, 600), ids: [], info: me ? [[km(metres(me.p, f.p)), 'à vol d’oiseau']] : [], search: '' })
}
act.pal = showFriend
function join() { if (F.ready && conf.group) F.join(conf.group, conf.me, o => { online = o; drawFriends(); if (document.querySelector('#pals')) group() }) }
function group() {
  if (!F.ready) return sheet('<h2>Amis en direct</h2><p>Pas encore disponible.</p>')
  if (!conf.group) return sheet(`<h2>Amis en direct</h2><p>Les membres du groupe voient ta position tant que l’app est ouverte à l’écran.</p>
    <input id="nm" maxlength="20" placeholder="Ton prénom" aria-label="Ton prénom" value="${esc(conf.name)}"><input id="code" placeholder="Code ou lien reçu (vide pour créer un groupe)" aria-label="Code du groupe" autocapitalize="none" autocomplete="off" value="${esc(F.cleanCode(location.hash))}">
    <p class="warn" id="err" hidden></p><div class="row"><button class="go" data-do="join">Partager ma position</button></div>`)
  sheet(`<h2>Mon groupe</h2><p>${online ? 'En direct' : 'Hors ligne, dernières positions connues'}</p>
    <div id="pals" class="list">${[...F.friends.values()].map(f => `<button data-do="pal" data-v="${esc(f.id)}"><i class="dot" style="background:hsl(${f.hue} 65% 38%)"></i><b>${esc(f.name)}</b><small>${esc(f.where)} · ${ago(f.t)}</small></button>`).join('') || '<p>Personne pour l’instant. Envoie l’invitation.</p>'}</div>
    <p>Code : <b class="code">${esc(conf.group)}</b></p><div class="row"><button class="go" data-do="invite">Inviter</button><button data-do="leave">Quitter et ne plus partager</button></div>`)
}
$('#friends').onclick = group; $('#friends').hidden = !F.ready
act.join = () => {
  const name = $<HTMLInputElement>('#nm').value.trim(), raw = $<HTMLInputElement>('#code').value.trim(), code = raw ? F.cleanCode(raw) : F.newCode()
  const err = !name ? 'Écris ton prénom pour que les autres te reconnaissent.' : !code ? 'Ce code n’est pas valide. Il fait 16 caractères.' : ''
  if (err) { $('#err').hidden = false; $('#err').textContent = err; return }
  conf.name = name; conf.group = code; save(); history.replaceState(null, '', '/'); locate(); join(); group()
}
act.invite = () => {
  const text = `Rejoins mon groupe Forêt Blanche. Code : ${conf.group}`, url = `${location.origin}/#g=${conf.group}`
  navigator.share ? navigator.share({ text, url }).catch(() => {}) : navigator.clipboard.writeText(`${text}\n${url}`)
}
act.leave = async () => { conf.group = ''; save(); await F.leave(true, conf.me); drawFriends(); group() }

// ---- carte
map.on('click', e => {
  if (nav) return
  const f = map.queryRenderedFeatures(e.point, { layers: ['lift-name', 'piste-name', 'poi', 'piste-hit', 'lift-hit'] })[0]
  if (!f) return
  const i = f.properties.i, id = f.source === 'pistes' ? 'w' + net.ways[i].id : f.source === 'lifts' ? 'l' + net.lifts[i].id : ''
  const w = f.source === 'pistes' ? net.ways[i] : null
  const p = id ? places.find(p => p.ids.includes(id) && (!w || p.color === w.color)) : places.find(p => p.name === net.poi[i].name)
  if (p) show(p)
  else if (w) show({ name: w.name || (w.color < 0 ? 'Liaison' : `Piste ${COLORS[w.color]}`), sub: w.color < 0 ? 'Couleur inconnue, jamais proposée en trajet' : 'Sans nom sur la carte', color: w.color, p: net.nodes[w.nodes[0]].slice(0, 2) as LL, to: [{ n: w.nodes[0], s: 0 }], ids: ['w' + w.id], info: [[km(w.len), 'de long']], search: '' })
})
$('#locate').onclick = locate
$('#dim').onclick = () => { flat = !flat; $('#dim').textContent = flat ? '3D' : '2D'; $('#dim').ariaLabel = flat ? 'Passer en relief' : 'Passer en vue à plat'; if (nav) recenter(); else map.easeTo({ pitch: flat ? 0 : 62, bearing: flat ? 0 : HEADING }) }

saveRec(); refresh(); update(); drawFriends(); join()
if (F.cleanCode(location.hash) && !conf.group) group()
// déjà autorisé : on démarre le GPS sans redemander
navigator.permissions?.query({ name: 'geolocation' }).then(p => { if (p.state === 'granted') locate() }).catch(() => {})
if (rec?.on) { locate(); awake() } // l'app a été fermée pendant un enregistrement : on reprend
if (import.meta.env.PROD) navigator.serviceWorker?.register('/sw.js')
