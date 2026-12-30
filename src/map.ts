import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import type { Net } from './route.ts'
maplibregl.setWorkerUrl(workerUrl)

export const HEX = ['#12924a', '#1769d2', '#d92b34', '#16202a']
const color = ['match', ['get', 'c'], 0, HEX[0], 1, HEX[1], 2, HEX[2], 3, HEX[3], '#7d8a96'] as any
const FONT = ['system-ui', 'sans-serif']
const z = (...s: number[]) => ['interpolate', ['linear'], ['zoom'], ...s] as any
export const fc = (features: any[]) => ({ type: 'FeatureCollection', features }) as any
export const line = (coordinates: any, properties = {}) => ({ type: 'Feature', properties, geometry: { type: 'LineString', coordinates } })

export function pisteData(net: Net, closed: string[]) {
  const no = new Set(closed)
  return fc(net.ways.map((w, i) => line(w.nodes.map(n => net.nodes[n].slice(0, 2)), { i, c: w.color, name: w.name, x: no.has('w' + w.id) })))
}
export function liftData(net: Net, closed: string[]) {
  const no = new Set(closed)
  return fc(net.lifts.map((l, i) => line(l.geom, { i, name: l.name, x: no.has('l' + l.id) })))
}

export const HEADING = 270 // Risoul en haut, Vars en bas : le domaine, tout en longueur, remplit un écran de téléphone
const DOMAIN = (net: Net) => net.lifts.flatMap(l => l.geom).reduce((b, p) => b.extend([p[0], p[1]]), new maplibregl.LngLatBounds())
export function createMap(net: Net, closed: string[]) {
  const map = new maplibregl.Map({
    container: 'map', bounds: DOMAIN(net), fitBoundsOptions: { padding: { top: 90, bottom: 110, left: 16, right: 16 }, pitch: 50, bearing: HEADING }, maxPitch: 78, minZoom: 11, maxZoom: 18,
    maxBounds: [[6.50, 44.48], [6.81, 44.71]], attributionControl: false,
    style: {
      version: 8,
      sources: {
        dem: { type: 'raster-dem', tiles: [location.origin + '/dem/{z}-{x}-{y}.webp'], encoding: 'terrarium', tileSize: 512, minzoom: 9, maxzoom: 14, attribution: '© Mapterhorn' },
        shade: { type: 'raster-dem', tiles: [location.origin + '/dem/{z}-{x}-{y}.webp'], encoding: 'terrarium', tileSize: 512, minzoom: 9, maxzoom: 14 },
        base: { type: 'geojson', data: fc([]), attribution: '© OpenStreetMap' },
        pistes: { type: 'geojson', data: pisteData(net, closed) },
        lifts: { type: 'geojson', data: liftData(net, closed) },
        route: { type: 'geojson', data: fc([]) }, acc: { type: 'geojson', data: fc([]) },
        poi: { type: 'geojson', data: fc(net.poi.map((p, i) => ({ type: 'Feature', properties: { i, kind: p.kind, place: p.place ?? '', name: p.kind === 'peak' ? `▲ ${p.name}${p.ele ? `\n${Math.round(+p.ele)} m` : ''}` : p.name }, geometry: { type: 'Point', coordinates: p.p } }))) },
      },
      terrain: { source: 'dem', exaggeration: 1.15 },
      sky: { 'sky-color': '#8fbfe0', 'horizon-color': '#eaf2f8', 'fog-color': '#eaf2f8', 'sky-horizon-blend': .6, 'horizon-fog-blend': .6, 'fog-ground-blend': .75 },
      layers: [
        { id: 'snow', type: 'background', paint: { 'background-color': '#f4f8fb' } },
        { id: 'wood', type: 'fill', source: 'base', filter: ['==', ['get', 'k'], 'wood'], paint: { 'fill-color': '#5f8a7b', 'fill-opacity': .5 } },
        { id: 'shade', type: 'hillshade', source: 'shade', paint: { 'hillshade-exaggeration': .55, 'hillshade-shadow-color': '#3d6485', 'hillshade-highlight-color': '#ffffff', 'hillshade-accent-color': '#8fb0c8', 'hillshade-illumination-direction': 315 } },
        { id: 'road', type: 'line', source: 'base', filter: ['==', ['get', 'k'], 'road'], paint: { 'line-color': '#b8a98d', 'line-width': z(12, .8, 16, 5) } },
        { id: 'acc', type: 'fill', source: 'acc', paint: { 'fill-color': '#1769d2', 'fill-opacity': .14 } },
        { id: 'route-glow', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffb300', 'line-width': z(11, 9, 15, 18, 18, 30) } },
        { id: 'piste-case', type: 'line', source: 'pistes', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': z(11, 2.5, 15, 8, 18, 18), 'line-opacity': .85 } },
        { id: 'piste', type: 'line', source: 'pistes', filter: ['!', ['get', 'x']], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': z(11, 1.4, 15, 5, 18, 12) } },
        { id: 'piste-x', type: 'line', source: 'pistes', filter: ['get', 'x'], paint: { 'line-color': '#7d8a96', 'line-width': z(11, 1.4, 15, 4), 'line-dasharray': [1, 2] } },
        { id: 'lift', type: 'line', source: 'lifts', paint: { 'line-color': ['case', ['get', 'x'], '#a9b4bd', '#2b3a47'], 'line-width': z(11, 1, 15, 2.5, 18, 5) } },
        { id: 'building', type: 'fill-extrusion', source: 'base', minzoom: 13, filter: ['==', ['get', 'k'], 'building'], paint: { 'fill-extrusion-color': '#e3d8c8', 'fill-extrusion-height': 9, 'fill-extrusion-opacity': .95 } },
        { id: 'route-walk', type: 'line', source: 'route', filter: ['==', ['get', 'kind'], 'walk'], paint: { 'line-color': '#16202a', 'line-width': 3, 'line-dasharray': [1, 1.5] } },
        { id: 'piste-hit', type: 'line', source: 'pistes', paint: { 'line-color': '#000', 'line-opacity': 0, 'line-width': 26 } },
        { id: 'lift-hit', type: 'line', source: 'lifts', paint: { 'line-color': '#000', 'line-opacity': 0, 'line-width': 22 } },
        { id: 'piste-name', type: 'symbol', source: 'pistes', minzoom: 13, filter: ['!=', ['get', 'name'], ''], layout: { 'symbol-placement': 'line', 'symbol-spacing': 320, 'text-field': ['get', 'name'], 'text-font': FONT, 'text-size': z(13, 11, 17, 16), 'text-max-angle': 38, 'text-pitch-alignment': 'viewport' }, paint: { 'text-color': color, 'text-halo-color': '#fff', 'text-halo-width': 2 } },
        { id: 'lift-name', type: 'symbol', source: 'lifts', minzoom: 12.5, layout: { 'symbol-placement': 'line-center', 'text-field': ['get', 'name'], 'text-font': FONT, 'text-size': z(12, 10, 17, 14), 'text-max-angle': 60, 'text-pitch-alignment': 'viewport' }, paint: { 'text-color': '#fff', 'text-halo-color': '#2b3a47', 'text-halo-width': 2.2 } },
        { id: 'poi', type: 'symbol', source: 'poi', minzoom: 14, filter: ['in', ['get', 'kind'], ['literal', ['restaurant', 'cafe', 'bar', 'toilets']]], layout: { 'text-field': ['get', 'name'], 'text-font': FONT, 'text-size': 12, 'text-max-width': 8 }, paint: { 'text-color': '#8a4a12', 'text-halo-color': '#fff', 'text-halo-width': 1.8 } },
        { id: 'peak', type: 'symbol', source: 'poi', filter: ['in', ['get', 'kind'], ['literal', ['peak', 'pass']]], layout: { 'text-field': ['get', 'name'], 'text-font': FONT, 'text-size': 11, 'text-anchor': 'bottom' }, paint: { 'text-color': '#2f4a5e', 'text-halo-color': '#fff', 'text-halo-width': 1.6 } },
        { id: 'place', type: 'symbol', source: 'poi', filter: ['all', ['==', ['get', 'kind'], 'place'], ['!=', ['get', 'place'], 'locality']], layout: { 'text-field': ['get', 'name'], 'text-font': FONT, 'text-size': z(11, 12, 15, 17) }, paint: { 'text-color': '#0f2c42', 'text-halo-color': '#fff', 'text-halo-width': 2.2 } },
      ],
    },
  })
  map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left')
  // les crédits restent lisibles 5 s, puis se replient derrière le « i »
  setTimeout(() => { const a = document.querySelector('.maplibregl-ctrl-attrib'); a?.classList.remove('maplibregl-compact-show'); a?.removeAttribute('open') }, 5000)
  return map
}
export const Marker = maplibregl.Marker
export const Bounds = maplibregl.LngLatBounds
