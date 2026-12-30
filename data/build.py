"""OSM + relief -> public/data/*.json et public/dem. Usage : python3 data/build.py"""
import json, math, os, re, urllib.request, collections
from plan import PLAN, EXTRA, NAMES, LIFTS, NO_LIFTS, OFFICIAL
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = json.load(open(f'{ROOT}/data/raw/osm.json'))['elements']
S, W, N, E = 44.555, 6.590, 44.640, 6.715          # domaine skiable
WIDE = (44.44, 6.44, 44.76, 6.90)                  # montagnes autour, basse résolution
KX, KY = 111320 * math.cos(math.radians(44.6)), 110570
inside = lambda p: S <= p[1] <= N and W <= p[0] <= E
dist = lambda a, b: math.hypot((a[0]-b[0])*KX, (a[1]-b[1])*KY)

# ---- relief
def txy(lon, lat, z):
    n = 2**z
    return (lon+180)/360*n, (1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n
tiles = []
for z in range(9, 15):
    s, w, n, e = WIDE if z <= 12 else (S-.01, W-.01, N+.01, E+.01)
    x0, y0 = txy(w, n, z); x1, y1 = txy(e, s, z)
    tiles += [(z, x, y) for x in range(int(x0), int(x1)+1) for y in range(int(y0), int(y1)+1)]
def get(t):
    p = f'{ROOT}/public/dem/{t[0]}-{t[1]}-{t[2]}.webp'
    if not os.path.exists(p):
        r = urllib.request.Request('https://tiles.mapterhorn.com/%d/%d/%d.webp' % t, headers={'User-Agent': 'ski-map-build/1.0'})
        b = urllib.request.urlopen(r, timeout=60).read(); open(p, 'wb').write(b)
with ThreadPoolExecutor(6) as ex: list(ex.map(get, tiles))
cache = {}
def ele(lon, lat):
    x, y = txy(lon, lat, 14); k = (int(x), int(y))
    if k not in cache: cache[k] = Image.open(f'{ROOT}/public/dem/14-{k[0]}-{k[1]}.webp').convert('RGB').load()
    px, py = (x-k[0])*512-.5, (y-k[1])*512-.5
    i, j = min(max(int(px), 0), 510), min(max(int(py), 0), 510); u, v = px-i, py-j
    h = lambda a, b: (lambda c: c[0]*256+c[1]+c[2]/256-32768)(cache[k][a, b])
    return (h(i,j)*(1-u)+h(i+1,j)*u)*(1-v)+(h(i,j+1)*(1-u)+h(i+1,j+1)*u)*v

# ---- pistes et remontées
COLOR = {'novice': 0, 'easy': 1, 'intermediate': 2, 'advanced': 3, 'expert': 3}
# (ouverture, fermeture) en minutes : plan officiel Vars 2026-27. Peyrol : 16h20 (plan Risoul), plus prudent que 16h30.
H = lambda a, b: (int(a[:-2])*60+int(a[-2:]), int(b[:-2])*60+int(b[-2:]))
HOURS = {'Chabrières V4': H('900','1645'), 'Vars Speed Master': H('915','1615'), 'Mayt V5': H('900','1630'),
  'Escondus V15': H('900','1640'), 'Sibières V14': H('900','1640'), 'Sainte-Marie V18': H('900','1640'),
  'Peyrol V16': H('910','1620'), 'Fontbonne V11': H('900','1630'), 'Plans V10': H('900','1645'),
  'Peyniers V9': H('910','1625'), 'Bois Noir V12': H('900','1630'), 'Eyssina V18': H('915','1630'),
  'Crévoux 1 V19': H('910','1630'), 'Crévoux 2 V20': H('910','1630'), 'Baby G2 V7': H('915','1630'),
  'Écrins V6': H('900','1650'), 'Écrins V3': H('900','1650'), 'Claux V1': H('900','1650'),
  'Razis R7': H('900','1630'), 'Platte de la Nonne R5': H('900','1630')}
FAST = {'Chabrières V4','Vars Speed Master','Mayt V5','Escondus V15','Sibières V14','Sainte-Marie V18','Peyrol V16','Bois Noir V12'}
SPEED = {'chair_lift': 2.3, 'gondola': 4, 'mixed_lift': 5, 'platter': 3, 'drag_lift': 3, 'magic_carpet': .7}

nodes, edges, ways, lifts = [], [], [], []   # edges: [a, b, longueur m, dénivelé m, index way]
def node(p): nodes.append([round(p[0], 6), round(p[1], 6), round(ele(*p), 1)]); return len(nodes)-1
def dense(g, step=20):
    out = [g[0]]
    for a, b in zip(g, g[1:]):
        n = max(1, math.ceil(dist(a, b)/step))
        out += [(a[0]+(b[0]-a[0])*i/n, a[1]+(b[1]-a[1])*i/n) for i in range(1, n+1)]
    return out
def smooth(z):   # le relief mesure aussi talus et bords de piste
    return [sum(z[max(0, i-2):i+3])/len(z[max(0, i-2):i+3]) for i in range(len(z))]
GEO = {e['id']: [(p['lon'], p['lat']) for p in e['geometry']] for e in RAW if e['type'] == 'way' and 'geometry' in e}
RISOUL_ECUREUIL = 22953962
COLNAMES = ['verte', 'bleue', 'rouge', 'noire']
def add_way(i, name, c, g, ok):
    ids = [node(p) for p in dense(g)]
    for n, z in zip(ids, smooth([nodes[n][2] for n in ids])): nodes[n][2] = round(z, 1)
    ways.append({'id': i, 'name': name, 'color': c, 'nodes': ids, 'len': round(sum(map(dist, g, g[1:]))), 'ok': ok})
    if ok:
        for a, b in zip(ids, ids[1:]):
            edges.append([a, b, round(dist(nodes[a], nodes[b]), 1), round(nodes[b][2]-nodes[a][2], 1), len(ways)-1])
for e in RAW:
    t = e.get('tags', {})
    if e['type'] != 'way' or 'geometry' not in e: continue
    g = [(p['lon'], p['lat']) for p in e['geometry']]
    if not (inside(g[0]) and inside(g[-1])): continue
    name = t.get('name') or t.get('piste:name') or ''
    pt, aw = t.get('piste:type'), t.get('aerialway')
    if pt in ('downhill', 'connection'):
        d = t.get('piste:difficulty')
        if d == 'freeride' or t.get('area') == 'yes': continue
        L = sum(map(dist, g, g[1:]))
        c = COLOR.get(d, -1)
        ok = name != 'KL' and (c >= 0 or L < 150)   # KL = stade de vitesse ; couleur inconnue = jamais proposée
        if ele(*g[-1]) > ele(*g[0]) + 5:
            print('sens inversé', e['id'], name, round(ele(*g[-1])-ele(*g[0]))); g.reverse()
        base = re.sub(r"^(Les |Le |La |L['’])", '', name, flags=re.I)
        name = 'Écureuil' if e['id'] == RISOUL_ECUREUIL else 'Mur' if name == 'Mur du Vallon' else 'KL' if name == 'KL' else NAMES.get(base, base[:1].upper()+base[1:])
        plan = PLAN.get(e['id'], [(name, c)])
        pts = dense(g); cuts = [0]
        for w, end in plan[1::2]:
            cuts.append(min(range(len(pts)), key=lambda i: dist(pts[i], GEO[w][end])))
            gap = dist(pts[cuts[-1]], GEO[w][end])
            assert cuts[-1] > cuts[-2] and gap < 40, (e['id'], name, cuts, gap)
        cuts.append(len(pts)-1)
        for k, part in enumerate(plan[::2]):
            q = pts[cuts[k]:cuts[k+1]+1]
            if part is None: print('  retiré : %s, %d m' % (name or 'sans nom', sum(map(dist, q, q[1:])))); continue
            add_way(e['id']*10+k, *part, q, ok)
    elif aw in SPEED and 'Tourres' not in name and name not in NO_LIFTS:
        if ele(*g[-1]) < ele(*g[0]): g.reverse()
        L = sum(map(dist, g, g[1:]))
        sp = 5 if name in FAST else SPEED[aw]
        dur = t.get('aerialway:duration'); 
        if dur: m = dur.split(':'); secs = float(m[0])*60+(float(m[1]) if len(m) > 1 else 0)
        else: secs = L/sp
        o, c = HOURS.get(name, H('900', '1615'))     # Risoul : horaire non publié, valeur prudente
        lifts.append({'id': e['id'], 'name': LIFTS.get(name, name), 'type': aw, 'a': node(g[0]), 'b': node(g[-1]), 'secs': round(secs), 'len': round(L),
            'open': o, 'close': c, 'est': name not in HOURS, 'geom': [[round(x, 6), round(y, 6)] for x, y in g]})
for k, (name, c, g) in enumerate(EXTRA): add_way(k+1, name, c, g, True); ways[-1]['est'] = True

# ---- jonctions à pied/en glisse (index way = -1)
owner = {n: wi for wi, w in enumerate(ways) if w['ok'] for n in w['nodes']}
grid = collections.defaultdict(list)
cell = lambda p: (int(p[0]*KX/150), int(p[1]*KY/150))
for n in owner: grid[cell(nodes[n])].append(n)
def near(n, r, dz):
    """Pour chaque autre piste, le sommet le plus proche à moins de r mètres."""
    best, (cx, cy) = {}, cell(nodes[n])
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            for m in grid[cx+i, cy+j]:
                w = owner[m]; d = dist(nodes[n], nodes[m])
                if w != owner.get(n) and d < r and abs(nodes[n][2]-nodes[m][2]) < dz and d < best.get(w, (1e9,))[0]: best[w] = (d, m)
    return best.values()
seen = set()
def link(a, b, d):
    if a != b and (a, b) not in seen:
        seen.add((a, b)); edges.append([a, b, round(max(d, 1), 1), round(nodes[b][2]-nodes[a][2], 1), -1])
for wi, w in enumerate(ways):
    if not w['ok']: continue
    for k, n in enumerate(w['nodes']):
        end = k in (0, len(w['nodes'])-1)
        for d, m in near(n, 60 if end else 18, 15 if end else 5): link(n, m, d); link(m, n, d)
for l in lifts:
    for n in (l['a'], l['b']):
        for d, m in near(n, 130, 25): link(n, m, d); link(m, n, d)
    for k in lifts:
        d = dist(nodes[l['b']], nodes[k['a']])
        if k is not l and d < 150: link(l['b'], k['a'], d)
        d = dist(nodes[l['a']], nodes[k['a']])
        if k is not l and d < 200: link(l['a'], k['a'], d)

POI = []
for e in RAW:
    t = e.get('tags', {}); a = t.get('amenity')
    k = a if a in ('restaurant', 'cafe', 'bar', 'toilets') else 'peak' if t.get('natural') == 'peak' else 'pass' if t.get('natural') == 'saddle' else 'place' if t.get('place') in ('village','hamlet','town','suburb','neighbourhood','locality') else None
    if not k or (not t.get('name') and k != 'toilets'): continue
    p = (e['lon'], e['lat']) if e['type'] == 'node' else (e['geometry'][0]['lon'], e['geometry'][0]['lat']) if 'geometry' in e else None
    if p and inside(p) or p and k == 'peak': POI.append({'name': t.get('name', 'Toilettes'), 'kind': k, 'place': t.get('place'), 'p': [round(p[0], 5), round(p[1], 5)], 'ele': t.get('ele')})
dump = lambda n, o: json.dump(o, open(f'{ROOT}/public/data/{n}.json', 'w'), ensure_ascii=False, separators=(',', ':'))
stamp = json.load(open(f'{ROOT}/data/raw/osm.json'))['osm3s']['timestamp_osm_base'][:10]
dump('ski', {'date': stamp, 'nodes': nodes, 'edges': edges, 'ways': ways, 'lifts': lifts, 'poi': POI})

# ---- fond de carte
def rings(ms):
    segs, out = [[(p['lon'], p['lat']) for p in m['geometry']] for m in ms if m.get('geometry')], []
    while segs:
        r = segs.pop()
        while r[0] != r[-1]:
            for i, s in enumerate(segs):
                if s[0] == r[-1]: r += s[1:]; break
                if s[-1] == r[-1]: r += s[-2::-1]; break
            else: break
            segs.pop(i)
        if r[0] == r[-1] and len(r) > 3: out.append(r)
    return out
def inring(p, r):
    c = False
    for (x1, y1), (x2, y2) in zip(r, r[1:]):
        if (y1 > p[1]) != (y2 > p[1]) and p[0] < (x2-x1)*(p[1]-y1)/(y2-y1)+x1: c = not c
    return c
rd = lambda r: [[round(x, 5), round(y, 5)] for x, y in r]
F = []
for e in RAW:
    t = e.get('tags', {}); wood = t.get('natural') == 'wood' or t.get('landuse') == 'forest'
    if e['type'] == 'relation' and wood:
        outs = [[r] for r in rings([m for m in e['members'] if m['role'] != 'inner'])]
        for i in rings([m for m in e['members'] if m['role'] == 'inner']):
            for o in outs:
                if inring(i[0], o[0]): o.append(i); break
        F.append({'type': 'Feature', 'properties': {'k': 'wood'}, 'geometry': {'type': 'MultiPolygon', 'coordinates': [[rd(r) for r in o] for o in outs]}})
    elif e['type'] == 'way' and e.get('geometry'):
        g = [(p['lon'], p['lat']) for p in e['geometry']]; closed = g[0] == g[-1] and len(g) > 3
        if wood and closed: k, geo = 'wood', {'type': 'Polygon', 'coordinates': [rd(g)]}
        elif 'building' in t and closed and inside(g[0]): k, geo = 'building', {'type': 'Polygon', 'coordinates': [rd(g)]}
        elif 'highway' in t and 'piste:type' not in t: k, geo = 'road', {'type': 'LineString', 'coordinates': rd(g)}
        else: continue
        F.append({'type': 'Feature', 'properties': {'k': k}, 'geometry': geo})
dump('base', {'type': 'FeatureCollection', 'features': F})
# liste à précharger hors connexion
json.dump(sorted(os.listdir(f'{ROOT}/public/dem')), open(f'{ROOT}/public/data/dem.json', 'w'))

# ---- contrôles
print('pistes', len(ways), 'km', sum(w['len'] for w in ways)/1000, 'remontées', len(lifts), 'noeuds', len(nodes), 'arêtes', len(edges), 'tuiles', len(tiles))
print('horaires sans remontée :', {LIFTS.get(h, h) for h in HOURS}-{l['name'] for l in lifts}); print('horaires estimés :', [l['name'] for l in lifts if l['est']])
out = collections.defaultdict(list)
for a, b, *_ in edges: out[a].append(b)
for l in lifts:
    if not out[l['b']]: print('SOMMET ISOLÉ', l['name'])
    if not any(b == l['a'] for a, b, *_ in edges): print('DÉPART ISOLÉ', l['name'])
for w in ways:   # couleur suspecte : pente moyenne max sur 100 m
    z = [nodes[n][2] for n in w['nodes']]; q = [nodes[n] for n in w['nodes']]
    m = max([(z[i]-z[i+5])/max(1, sum(dist(q[j], q[j+1]) for j in range(i, i+5))) for i in range(len(z)-5)] or [0])
    if (w['color'] == 0 and m > .25) or (w['color'] == 1 and m > .38): print('raide', w['color'], w['name'] or w['id'], f'{m:.0%}', w['len'])

want = {(n.strip(), COLNAMES.index(l.split(':')[0])) for l in OFFICIAL.strip().splitlines() for n in l.split(':')[1].split(',')}
have = {(w['name'].lower(), w['color']) for w in ways if w['name'] and w['ok']}
print('SUR LE PLAN, SANS TRACÉ :', sorted(want-have)); print('CHEZ NOUS, PAS SUR LE PLAN :', sorted(have-want))
print('sans nom :', [(w['id'], w['color'], w['len']) for w in ways if not w['name'] and w['len'] > 60])
