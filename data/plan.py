"""Corrections d'OpenStreetMap d'après le plan officiel Forêt Blanche 2026-27 (audit piste par piste).

PLAN : identifiant OSM -> suite de tronçons (nom, couleur), séparés par le point de coupe (way OSM, 0 = son début, -1 = sa fin).
None = absent du plan officiel, donc retiré. Couleurs : 0 verte, 1 bleue, 2 rouge, 3 noire.
"""
PLAN = {
    30116482: [('Marmottes', 1)],  # OSM : verte sur une partie
    1167740206: [('Marmottes', 1)],  # OSM : verte sur une partie
    1167740207: [('Marmottes', 1)],  # OSM : verte sur une partie
    30116477: [('Route Florins', 1)],  # OSM : verte sur une partie
    1167740209: [('Route Florins', 1)],  # OSM : verte sur une partie
    22729645: [('Mélèzes', 2), (672450091, -1), ('Alpuel', 1)],  # OSM : Mélèzes
    22935299: [('Cembros', 1), (22935297, 0), ('Eyrette', 2)],  # OSM : Peynier
    22935306: [None, (401229700, -1), ('Évasion', 3), (1118383976, -1), ('Edelweiss', 1)],  # OSM : Eyssina
    22935308: [('', 1), (30099878, 0), ('Bouquetins', 2), (30099877, -1), ('Escondus', 1)],  # OSM : Escondus
    22935309: [('Myrtilles', 2)],  # OSM : Les Tetras
    22935310: [('Chemin des Cassettes', 0)],  # OSM : Chemin des Cassettes
    22953950: [('Olympique Inférieure', 2), (30116493, -1), ('Bouisset', 1)],  # OSM : Olympique Inférieure
    22954079: [('Pré du Bois', 1), (588333171, -1), ('Hysope', 0), (1193907090, 0), None, (29121710, -1), ('Vallon Vert', 0)],  # OSM : Pré du Bois
    28790927: [('Tétras', 2)],  # OSM : Stade de slalom Tetras
    29121710: [('Vallon Vert', 0)],  # OSM : Vallon Bleu
    30099876: [None],  # OSM : sans nom
    30099887: [('Heureux', 1), (1483951856, 0), ('Gentianes', 0)],  # OSM : Gentianes
    30099891: [('Olympique Supérieure', 2), (1483951858, -1), ('Sagnes', 1)],  # OSM : Olympique Supérieure
    30116475: [('Clos Chardon', 2), (30116476, 0), ('Clos Chardon', 1)],  # OSM : Clos Chardon
    30116476: [('Clos Chardon', 2)],  # OSM : sans nom
    30116486: [('Eyrette', 2)],  # OSM : Chastardon
    30116492: [('Édelweiss', 0)],  # OSM : Orée du Bois
    30136467: [None],  # OSM : sans nom
    30136479: [('Médiane', 2)],  # OSM : sans nom
    30136480: [('Plane', 1), (100151023, 0), None],  # OSM : La Plane
    30168293: [('Édelweiss', 0)],  # OSM : sans nom
    30168297: [('Combe de la Mayt', 1), (1529350323, -1), ('Lapins', 0)],  # OSM : Combe de la Mayt
    30168298: [('Col Chérine', 1)],  # OSM : Combe de la Mayt
    100151018: [None],  # OSM : sans nom
    100151020: [('Vallon Vert', 0)],  # OSM : sans nom
    100152391: [('Chamois', 2)],  # OSM : sans nom
    100152392: [('Chamois', 2)],  # OSM : sans nom
    100152395: [('Chamois', 2)],  # OSM : sans nom
    267571377: [('Vallon Vert', 0), (100151020, 0), ('La Grande Bleue', 1), (22954079, -1), ('Vallon Vert', 0)],  # OSM : Vallon Vert
    588333170: [None],  # OSM : Pra Mouton
    606260690: [None],  # OSM : sans nom
    606260691: [None],  # OSM : sans nom
    606265941: [None],  # OSM : sans nom
    1118421308: [('Vautours', 3), (1118421307, 0), None],  # OSM : Vautour
    1167740212: [('Bérardie', 2)],  # OSM : sans nom
    1167740213: [('Blanchons', 2)],  # OSM : sans nom
    1167740218: [None],  # OSM : sans nom
    1193907089: [None],  # OSM : Platte de la Nonne
    1193907090: [('Hysope', 0)],  # OSM : sans nom
    1193907091: [None],  # OSM : Goupil
    1193993328: [None],  # OSM : sans nom
    1195999843: [None],  # OSM : sans nom
    1483951851: [('Marmotte', 1)],  # OSM : sans nom
    1483951855: [('Heureux', 1)],  # OSM : sans nom
    253711885: [('Route à Carlos', 1)],  # OSM : Liaison Vars ; en pointillés sur le plan, car derrière la crête
}
# Pistes du plan absentes d'OSM : (nom, couleur, tracé). Marquées `est` dans l'app, à confirmer sur place.
EXTRA = [
    # Chemin visible sur l'orthophoto IGN, d'Olympique Supérieure (sous Bérardie) à Sagnes : 2377 -> 2329 m, comme sur le plan.
    ('Sagnettes', 1, [(6.660261, 44.58745), (6.660534, 44.587304), (6.660821, 44.587221), (6.660917, 44.587119), (6.660753, 44.586954), (6.660493, 44.586749), (6.660384, 44.586545), (6.660315, 44.586331), (6.660294, 44.586116), (6.660384, 44.585883), (6.660562, 44.585698), (6.660985, 44.585575), (6.661382, 44.585542), (6.662175, 44.585295)]),
]
# Orthographe du plan (articles « Le, La, Les » déjà retirés).
NAMES = {
    'Faucon': 'Faucons',
    'Vautour': 'Vautours',
    'Lievre': 'Lièvre',
    'Crevoux': 'Crévoux',
    'Hermine': 'Hermines',
    'Côte de Berge': 'Côte Berge',
    'Medianes': 'Médiane',
    'Eperviers': 'Épervier',
    'Mourée': 'Mourrée',
    'Chemin des Florins': 'Route Florins',
    'Valbelle': 'La Grande Bleue',
    'Platte de la Nonne': 'Plate de la Nonne',
    'Éterlous': 'Éterlou',
    'Chemin des italiens': 'Italiens',
    'Chemin des Italiens': 'Italiens',
    'Serre-Meyrand': 'Serre Meyrand',
    'Serre-Banet': 'Serre Banet',
    'Pelinche': 'Pélinche',
    'Eskimos': 'Le Pré',
    'Route vers Col Valbelle': 'Florins Supérieurs',
    'Adroits': 'Adroit',
    'Ecureuils': 'Écureuils',
    'Ecureuil': 'Écureuils',
    'Evasion': 'Évasion',
    'Liaison Vars': 'Saluces',
    'Clapiers': 'Clapier',
    'Corniche inférieure': 'Corniche Inférieure',
    'Jas du Boeuf': 'Jas du Bœuf',
    'Ecrins': 'Écrins',
    'Pinatiaux Inférieure': 'Pinatiaux',
    'Pinatiaux Supérieure': 'Pinatiaux',
}
LIFTS = {'Clos Fournier R1': 'Télé Pulsé R1', 'Platte de la Nonne R5': 'Plate de la Nonne R5', 'Peyniers V9': 'Peynier V9', 'Homme de Pierre': 'Homme de Pierre R3'}
NO_LIFTS = {'Centre', 'Zakopane'}  # tapis absents du plan et de la liste officielle des remontées
# Toutes les pistes nommées sur le plan, avec leur(s) couleur(s).
OFFICIAL = """
verte: italiens, écureuils, le pré, chemin des cassettes, adroit, serre banet, gentianes, vallon vert, lapins, hysope, chardons, pélinche, édelweiss
bleue: faisandière, caribou, serre meyrand, alpuel, cembros, plans, cabris, petit ubac, combe, escondus, clapier, edelweiss, corniche supérieure, crévoux, hermines, mourrée, marmotte, jas du bœuf, heureux, sagnes, sagnettes, vallon, éterlou, grand vallon, bouisset, saluces, route à carlos, pra rond, route florins, florins, florins supérieurs, la grande bleue, lièvre, goupil, serpent, écureuil, faucons, marmottes, pré du bois, combe de la mayt, col chérine, côte belle, côte berge, clos des alpes, plane
rouge: mélèzes, eyrette, chastardon, résinière, zakopane, sibières, chamois, myrtilles, bouquetins, tétras, barres, corniche inférieure, col sans nom, cabrettes, lièvre, bérardie, blanchons, olympique supérieure, olympique inférieure, crêtes, alpet, bergerie, clos chardon, cimbros, plate de la nonne, médiane, pinatiaux, sources, coqs, aigles, choucas, lac
noire: écureuils, grand ubac, évasion, coni, casse, mur, vautours, gentiane, épervier
"""
