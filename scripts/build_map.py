# /// script
# dependencies = ["shapely"]
# ///
"""Fetches a city's street map and the walking routes between all its places.

Run it again after adding or moving a place in src/cities/<city>.ts:
    uv run scripts/build_map.py ljubljana      (or: pip install shapely, then python3)

Writes src/maps/<city>.json. Coordinates are metres east and south of ORIGIN.
Data: OpenStreetMap contributors, routes by the FOSSGIS walking router.
"""

import json
import math
import re
import sys
import time
import urllib.parse
import urllib.request
from itertools import combinations
from pathlib import Path

from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import linemerge, polygonize, unary_union

SRC = Path(__file__).resolve().parent.parent / "src"
CITY = sys.argv[1]
# South, west, north and east edge, and the neighbourhoods a visitor would recognise, most useful first
BOUNDS, LABELS = {
    "copenhagen": ((55.650, 12.505, 55.730, 12.635), ["Indre By", "Nørrebro", "Vesterbro", "Østerbro", "Christianshavn",
                   "Frederiksstaden", "Islands Brygge", "Nyboder", "Holmen", "Bispebjerg", "Nordhavn", "Amagerbro", "Valby"]),
    "ljubljana": ((46.028, 14.460, 46.085, 14.550), ["Center", "Trnovo", "Tabor", "Krakovo", "Prule", "Poljane", "Bežigrad",
                  "Rožna dolina", "Spodnja Šiška", "Kolezija", "Vodmat", "Kodeljevo", "Rožnik"]),
}[CITY]
SOUTH, WEST, NORTH, EAST = BOUNDS
ORIGIN = (NORTH, WEST)
M_PER_LAT = 111_320
M_PER_LON = M_PER_LAT * math.cos(math.radians((NORTH + SOUTH) / 2))
FRAME = box(0, 0, (EAST - WEST) * M_PER_LON, (NORTH - SOUTH) * M_PER_LAT)

MAIN = "motorway|trunk|primary|secondary|tertiary"
MINOR = "unclassified|residential|living_street|pedestrian"


def get(url, data=None):
    request = urllib.request.Request(url, data, {"User-Agent": "city-map-build/1.0"})
    for attempt in range(5):
        try:
            with urllib.request.urlopen(request, timeout=200) as response:
                return json.load(response)
        except OSError as error:
            print("retrying:", error)
            time.sleep(15 * (attempt + 1))
    raise SystemExit(f"gave up on {url[:80]}")


def project(lat, lon):
    return ((lon - ORIGIN[1]) * M_PER_LON, (ORIGIN[0] - lat) * M_PER_LAT)


def line(geometry):
    return [project(p["lat"], p["lon"]) for p in geometry]


def polygon(element):
    """A closed way, or a multipolygon relation, as one shape."""
    if element["type"] == "way":
        points = line(element["geometry"])
        return Polygon(points).buffer(0) if len(points) > 3 else Polygon()
    rings = {"outer": [], "inner": []}
    for member in element["members"]:
        if member["type"] == "way" and len(member.get("geometry", [])) > 1:
            rings["inner" if member["role"] == "inner" else "outer"].append(LineString(line(member["geometry"])))
    outer, inner = (unary_union(list(polygonize(unary_union(r)))) if r else Polygon() for r in rings.values())
    return outer.difference(inner)


def sea(coastlines):
    """Cuts the frame along the coast. OpenStreetMap draws coasts with water on the right."""
    coast = unary_union(coastlines).intersection(FRAME)
    water = []
    for face in polygonize(unary_union([coast, FRAME.exterior])):
        votes = 0
        for way in coastlines:
            for a, b in zip(way.coords, way.coords[1:]):
                middle = Point((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
                length = math.dist(a, b)
                if length < 2 or face.boundary.distance(middle) > 0.01 or not FRAME.contains(middle):
                    continue
                # Right-hand side of a→b, with y pointing south
                right = Point(middle.x - (b[1] - a[1]) / length, middle.y + (b[0] - a[0]) / length)
                votes += length if face.contains(right) else -length
        if votes > 0:
            water.append(face)
    return water


def path(shape, tolerance, closed=False):
    """Compact SVG path with whole-metre relative coordinates."""
    out = []
    for part in getattr(shape, "geoms", [shape]):
        if part.is_empty:
            continue
        if isinstance(part, Polygon):
            out += [path(LineString(r.coords), tolerance, True) for r in (part.exterior, *part.interiors)]
            continue
        points = [(round(x), round(y)) for x, y in part.simplify(tolerance).coords]
        points = [p for i, p in enumerate(points) if i == 0 or p != points[i - 1]]
        if len(points) < 2:
            continue
        steps = "".join(f" {b[0] - a[0]} {b[1] - a[1]}" for a, b in zip(points, points[1:]))
        out.append(f"M{points[0][0]} {points[0][1]}l{steps.strip().replace(' -', '-')}{'z' if closed else ''}")
    return "".join(out)


def read_places():
    # The cafés further down are only ever "nearby", so they need no routes
    source = (SRC / f"cities/{CITY}.ts").read_text().split("  places: [")[1].split("  cafes: [")[0]
    found = re.findall(r"id: '([^']+)'.*?at: \[([\d.]+), ([\d.]+)\]", source, re.S)
    return {name: (float(lat), float(lon)) for name, lat, lon in found}


def build_map():
    bounds = f"({SOUTH},{WEST},{NORTH},{EAST})"
    query = f"""[out:json][timeout:180];(
      way[highway~"^({MAIN}|{MINOR})$"]{bounds};
      way[natural=coastline]{bounds};
      way[natural=water]{bounds}; relation[natural=water]{bounds};
      way[leisure=park]{bounds}; relation[leisure=park]{bounds};
      way[landuse~"^(cemetery|forest)$"]{bounds}; relation[landuse~"^(cemetery|forest)$"]{bounds};
      way[natural=wood]{bounds}; relation[natural=wood]{bounds};
      node[place~"^(suburb|quarter|neighbourhood)$"]{bounds};
    );out geom;"""
    data = get("https://overpass-api.de/api/interpreter", urllib.parse.urlencode({"data": query}).encode())
    streets, coast, water, parks, labels = {"main": [], "minor": []}, [], [], [], []
    for element in data["elements"]:
        tags = element["tags"]
        if element["type"] == "node":
            if tags["name"] in LABELS:
                x, y = project(element["lat"], element["lon"])
                labels.append([tags["name"], round(x), round(y)])
        elif "highway" in tags:
            kind = "main" if re.match(MAIN, tags["highway"]) else "minor"
            if tags.get("tunnel") != "yes":
                streets[kind].append(LineString(line(element["geometry"])))
        elif tags.get("natural") == "coastline":
            coast.append(LineString(line(element["geometry"])))
        elif tags.get("natural") == "water":
            water.append(polygon(element))
        else:
            parks.append(polygon(element))
    all_water = unary_union([w for w in sea(coast) + water if w.area > 400]).intersection(FRAME)
    big_parks = unary_union([p for p in parks if p.area > 15_000]).intersection(FRAME)
    merged = {k: linemerge(unary_union(v).intersection(FRAME)) for k, v in streets.items()}
    print(len(data["elements"]), "elements, water km²:", round(all_water.area / 1e6, 2))
    return {
        # To place a phone's position: north edge, west edge, metres per degree north and east
        "origin": [*ORIGIN, M_PER_LAT, round(M_PER_LON, 1)],
        "size": [round(FRAME.bounds[2]), round(FRAME.bounds[3])],
        "water": path(all_water, 3),
        "parks": path(big_parks, 4),
        "main": path(merged["main"], 2),
        "minor": path(merged["minor"], 2),
        "labels": sorted(labels, key=lambda label: LABELS.index(label[0])),
    }


def main_streets(steps):
    """The streets that make up most of a walk, in order, for a short description."""
    streets = {}
    for step in steps:
        if step["name"] and step["mode"] != "ferry":
            streets[step["name"]] = streets.get(step["name"], 0) + step["distance"]
    longest = sorted(streets, key=streets.get, reverse=True)[:3]
    return [name for name in streets if name in longest and streets[name] >= 60]


def build_walks(places):
    """Walking minutes, harbour bus minutes, streets and path for each pair, keyed 'from|to' in the order of the city's places."""
    walks = {}
    for a, b in combinations(places, 2):
        ends = ";".join(f"{lon},{lat}" for lat, lon in (places[a], places[b]))
        url = f"https://routing.openstreetmap.de/routed-foot/route/v1/foot/{ends}?overview=full&geometries=geojson&steps=true"
        route = get(url)["routes"][0]
        ferry = sum(s["duration"] for leg in route["legs"] for s in leg["steps"] if s["mode"] == "ferry")
        shape = LineString([project(lat, lon) for lon, lat in route["geometry"]["coordinates"]])
        walks[f"{a}|{b}"] = {
            "walk": max(1, round((route["duration"] - ferry) / 60)),
            "ferry": round(ferry / 60),
            "streets": main_streets([s for leg in route["legs"] for s in leg["steps"]]),
            "path": [[round(x), round(y)] for x, y in shape.simplify(3).coords],
        }
        time.sleep(1.1)  # the router is a free public service
    return walks


if __name__ == "__main__":
    places = read_places()
    result = build_map()
    result["places"] = {name: [round(v) for v in project(*at)] for name, at in places.items()}
    result["walks"] = build_walks(places)
    (SRC / f"maps/{CITY}.json").write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n")
    for key, value in result.items():
        print(key, len(json.dumps(value)) // 1024, "KB")
