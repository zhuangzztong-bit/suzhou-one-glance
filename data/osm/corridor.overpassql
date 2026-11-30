[out:json][timeout:65][bbox:31.307,120.624,31.332,120.704];
(
  way["building"];
  way["building:part"];
  way["natural"="water"];
  way["waterway"];
  way["highway"~"^(primary|secondary|tertiary|residential|pedestrian|living_street|footway)$"];
  way["bridge"];
  nwr["barrier"="city_wall"];
  relation["type"="multipolygon"]["natural"="water"];
  relation["type"="multipolygon"]["building"];
);
out geom;
