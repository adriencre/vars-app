// Ouvertures publiées par les deux stations : l'API que lit la page « ouverture des pistes » de Risoul. Non documentée, elle peut changer.
import type { Net } from './route.ts'

export const API = 'https://lbm-lumiplan-api.vercel.app/pois?resort='
export const RESORTS = [765, 750] // Risoul, Vars
const LINKS = [6360, 9145]
// Tronçons à fermer pour séparer Vars et Risoul sans couper de trajet interne à une station (vérifié par le test).
export const CREST = ['w6628640700', 'w6628640740', 'w6061468110', 'w301364660', 'w13109913410', 'w300998750', 'l30099872']
// Identifiant de la station -> « nom|couleur » d'une piste ou nom d'une remontée de la carte. Par identifiant car Edelweiss, Lièvre ou Marmottes existent des deux côtés.
export const MATCH: Record<number, string | string[]> = {
  // Risoul, remontées
  6344: 'Télé Pulsé R1', 6345: 'Clos du Vallon R2', 6346: 'Homme de Pierre R3', 6347: 'Peyrefolle R6', 6348: 'Pré du Bois R8', 6351: 'Pelinche', 6352: 'Combals R15', 11542: 'Exercice',
  6380: 'Mélézet R4', 6381: 'Plate de la Nonne R5', 6382: 'Razis R7', 6383: 'Clos Chardon R9', 6384: ['Mélézet 1 R12', 'Mélézet 2 R12'], 6385: 'Orée du Bois', 6386: 'Bergerie R16',
  // Risoul, pistes
  6320: 'Chardons|0', 6322: 'Hysope|0', 6323: 'Lapins|0', 6324: 'Pélinche|0', 6326: 'Vallon Vert|0', 6361: 'Édelweiss|0',
  6328: 'Clos des Alpes|1', 6329: 'Combe de la Mayt|1', 6330: 'Côte Belle|1', 6331: 'Côte Berge|1', 6332: 'Florins Supérieurs|1', 6333: 'Marmottes|1', 6334: 'Plane|1', 6336: 'Pré du Bois|1',
  6362: 'Écureuil|1', 6363: 'Faucons|1', 6364: 'Florins|1', 6365: 'Goupil|1', 6366: 'La Grande Bleue|1', 6367: 'Lièvre|1', 6368: 'Pra Rond|1', 6369: 'Route Florins|1', 6370: 'Route à Carlos|1', 6371: 'Saluces|1', 6372: 'Serpent|1',
  6337: 'Aigles|2', 6338: 'Choucas|2', 6339: 'Coqs|2', 6340: 'Lac|2', 6341: 'Perdrix|2', 6373: 'Bergerie|2', 6374: 'Cimbros|2', 6375: ['Clos Chardon|2', 'Clos Chardon|1'], 72560: 'Col Sans Nom|2', 6376: 'Pinatiaux|2', 6377: 'Plate de la Nonne|2', 6378: 'Sources|2',
  6342: 'Épervier|3', 6343: 'Gentiane|3', 6379: 'Vautours|3',
  // Vars, remontées
  6295: 'Chabrières V4', 6315: 'Bois Noir V12', 6297: 'Escondus V15', 6299: 'Mayt V5', 6302: 'Peyrol V16', 6303: 'Sainte-Marie V18', 6304: 'Sibières V14', 6306: 'Vars Speed Master', 6298: 'Fontbonne V11', 6300: 'Peynier V9', 6301: 'Plans V10',
  6307: 'Crévoux 1 V19', 6308: 'Crévoux 2 V20', 6309: 'Écrins V6', 6310: 'Eyssina V18', 6311: 'Baby G2 V7', 6305: 'Claux V1', 6314: 'Écrins V3',
  // Vars, pistes
  6211: 'Adroit|0', 6213: 'Écureuils|0', 6214: 'Italiens|0', 6217: 'Écrins|0', 11099: 'Gentianes|0', 6241: 'Serre Banet|0', 6221: 'Chemin des Cassettes|0',
  6219: 'Bouisset|1', 6220: 'Cabris|1', 8986: 'Caribou|1', 6222: 'Cembros|1', 6223: 'Clapier|1', 6224: 'Combe|1', 6252: 'Corniche Supérieure|1', 6226: 'Crévoux|1', 11098: 'Edelweiss|1', 6227: 'Escondus|1', 6232: 'Grand Vallon|1', 6254: 'Hermines|1', 6233: 'Heureux|1', 6234: 'Jas du Bœuf|1',
  6228: 'Éterlou|1', 6230: 'Faisandière|1', 6235: 'Marmotte|1', 6237: 'Mourrée|1', 6238: 'Petit Ubac|1', 6239: 'Plans|1', 6240: 'Sagnes|1', 6242: 'Serre Meyrand|1', 6243: 'Vallon|1',
  6236: 'Mélèzes|2', 6244: 'Alpet|2', 6246: 'Barres|2', 11097: 'Bérardie|2', 6247: 'Blanchons|2', 6248: 'Cabrettes|2', 6249: 'Chastardon|2', 6250: 'Col Sans Nom|2', 6251: 'Corniche Inférieure|2', 6253: 'Crêtes|2', 6256: 'Lièvre|2', 6258: 'Olympique Inférieure|2', 6259: 'Olympique Supérieure|2', 6261: 'Résinière|2', 6262: 'Sibières|2', 6268: 'Tétras|2', 6269: 'Zakopane|2',
  6270: 'Casse|3', 6271: 'Coni|3', 6273: 'Évasion|3', 6274: 'Grand Ubac|3', 6272: 'Écureuils|3', 6275: 'Mur|3', 11679: 'KL|3',
}
export const idsOf = (net: Net, m: string | string[]) => [m].flat().flatMap(k => [
  ...net.ways.filter(w => `${w.name}|${w.color}` === k).map(w => 'w' + w.id), ...net.lifts.filter(l => l.name === k).map(l => 'l' + l.id)])

export type Status = { t: number; known: string[]; closed: string[]; link: boolean; hours: Record<string, [number, number]> } // link : liaison Vars-Risoul ouverte ; hours : remontées, en minutes

/** Horaire le plus prudent entre le prévu et le réel (publié quand il diffère), null si absent ou illisible. */
function span(x: any): [number, number] | null {
  const all = [x.openingTimesTh, x.openingTimesReal].filter(a => a?.length).map(a => [a[0].beginTime, a.at(-1).endTime].map(s => { const m = /^(\d\d):(\d\d)/.exec(s); return m ? +m[1] * 60 + +m[2] : NaN }))
  const a = Math.max(...all.map(h => h[0])), b = Math.min(...all.map(h => h[1]))
  return Number.isFinite(a) && Number.isFinite(b) && a < b ? [a, b] : null
}
/** Remplace les horaires de la carte par ceux de la station. */
export function setHours(net: Net, s: Status) {
  for (const l of net.lifts) { const h = s.hours?.['l' + l.id]; if (h) { [l.open, l.close] = h; l.est = false } }
}

/** Réponses des deux stations -> ce qui est fermé sur la carte. Lève une erreur si le format n'est plus celui attendu. */
export function parse(net: Net, zones: any[], t: number): Status {
  const known = new Set<string>(), closed = new Set<string>(), hours: Status['hours'] = {}
  let link = true, seen = 0
  for (const x of zones.flatMap(z => [...z.lifts ?? [], ...z.trails ?? [], ...z.interconnections ?? []])) {
    // FORECAST : ouverture prévue ; c'est aussi l'état affiché le soir pour le lendemain
    const open = x.operating !== false && ['OPEN', 'FORECAST'].includes(x.openingStatus)
    if (LINKS.includes(+x.id)) { link &&= open; continue }
    const m = MATCH[+x.id]; if (!m) continue
    seen++
    const h = span(x)
    if (h && +x.id === 6302) h[1] = Math.min(h[1], 980) // Peyrol : 16 h 20 sur le plan de Risoul, même choix prudent que data/build.py
    for (const i of idsOf(net, m)) { known.add(i); if (!open) closed.add(i); if (h && i[0] === 'l') hours[i] = h }
  }
  if (seen < Object.keys(MATCH).length / 2) throw new Error('Relevé des stations illisible')
  if (!link) for (const i of CREST) closed.add(i)
  return { t, known: [...known], closed: [...closed], link, hours }
}
export async function load(net: Net): Promise<Status> {
  const all = await Promise.all(RESORTS.map(async r => {
    const a = await fetch(API + r, { signal: AbortSignal.timeout(15000) })
    if (!a.ok) throw new Error(`Relevé des stations : ${a.status}`)
    return a.json()
  }))
  return parse(net, all.flat(), Date.now())
}
