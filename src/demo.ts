// Démo (npm run dev, puis /?demo) : il est 13 h, on part de Risoul et on suit un trajet jusqu'à Sainte-Marie.
import { route, metres, type Net } from './route.ts'
const Real = Date, noon = new Real(); noon.setHours(13, 0, 0, 0)
const shift = noon.getTime() - Real.now()
globalThis.Date = class extends Real {
  constructor(...a: []) { if (a.length) super(...a); else super(Real.now() + shift) }
  static now() { return Real.now() + shift }
} as DateConstructor
const net: Net = await fetch('/data/ski.json').then(r => r.json())
const lift = (n: string) => net.lifts.find(l => l.name.startsWith(n))!
const r = route(net, { colors: [true, true, false, false], pace: 1, closed: [] }, [{ n: lift('Homme de Pierre').a, s: 0 }], [{ n: lift('Sainte-Marie').a, s: 0 }], 13 * 3600)!
let seg = 0, off = 0
navigator.geolocation.watchPosition = ok => {
  const send = () => {
    const a = r.coords[seg], b = r.coords[Math.min(seg + 1, r.coords.length - 1)], k = Math.min(1, off / (metres(a, b) || 1))
    ok({ timestamp: Date.now(), coords: { longitude: a[0] + (b[0] - a[0]) * k, latitude: a[1] + (b[1] - a[1]) * k, accuracy: 6, altitude: null, heading: null, speed: null } } as GeolocationPosition)
    // on n'avance qu'une fois le guidage lancé, à 25 m par seconde
    if (document.body.classList.contains('nav')) for (off += 25; seg < r.coords.length - 1 && off >= metres(r.coords[seg], r.coords[seg + 1]);) off -= metres(r.coords[seg], r.coords[++seg])
  }
  setTimeout(send, 100)
  return setInterval(send, 1000) as unknown as number
}
