[out:json][timeout:120][bbox:44.52,6.55,44.69,6.78];
(
  way["piste:type"];
  relation["piste:type"];
  way["aerialway"];
  node["aerialway"];
  way["natural"="wood"]; way["landuse"="forest"];
  relation["natural"="wood"]; relation["landuse"="forest"];
  node["natural"~"^(peak|saddle)$"];
  node["place"];
  node["amenity"~"^(restaurant|toilets|cafe|bar)$"];
  way["amenity"~"^(restaurant|toilets)$"];
  way["building"];
  way["highway"~"^(primary|secondary|tertiary|residential|unclassified)$"];
);
out body geom;
