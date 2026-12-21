# /// script
# dependencies = ["osmium", "shapely"]
# ///
"""Reads a city's street map and the walking routes between all its places.

Run it again after adding or moving a place in src/cities/<city>.ts:
    uv run scripts/build_map.py ljubljana [extract.osm.pbf ...]      (or: pip install osmium shapely, then python3)

The extracts are the countries' files from https://download.geofabrik.de, by default in
~/.cache/perambla-osm/<country>/<country>-latest.osm.pbf. Reading one takes about a minute and 1.2 GB.
Writes src/maps/<city>.json. Coordinates are metres east and south of ORIGIN.
Data: OpenStreetMap contributors, through Geofabrik's extracts. The walks are worked out here,
over the same streets, paths and steps, at the walking pace the app uses.
"""

import heapq
import json
import math
import re
import sys
from collections import Counter, defaultdict
from itertools import combinations
from pathlib import Path

import osmium
from shapely import STRtree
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
    "piran": ((45.497, 13.524, 45.560, 13.613), ["Raštel", "Mogoron", "Fiesa", "Fornače"]),
    "izola": ((45.507, 13.613, 45.570, 13.703), ["Šalet", "Jagodje", "Pregavor"]),
    "koper": ((45.517, 13.685, 45.580, 13.774), ["Semedela"]),
}[CITY]
# Written differently, so that it reads the same as the guide's own area
RENAMED = {"Center": "City centre"}
# Every country the frame reaches, or its land beyond the border reads as sea. Piran's reaches Savudrija
COUNTRIES = {"copenhagen": ["denmark"], "ljubljana": ["slovenia"], "piran": ["slovenia", "croatia"], "izola": ["slovenia"],
             "koper": ["slovenia"]}[CITY]
EXTRACTS = sys.argv[2:] or [Path.home() / f".cache/perambla-osm/{c}/{c}-latest.osm.pbf" for c in COUNTRIES]
SOUTH, WEST, NORTH, EAST = BOUNDS
ORIGIN = (NORTH, WEST)
M_PER_LAT = 111_320
M_PER_LON = M_PER_LAT * math.cos(math.radians((NORTH + SOUTH) / 2))
FRAME = box(0, 0, (EAST - WEST) * M_PER_LON, (NORTH - SOUTH) * M_PER_LAT)
AREA = box(WEST, SOUTH, EAST, NORTH)

MAIN = "motorway|trunk|primary|secondary|tertiary"
MINOR = "unclassified|residential|living_street|pedestrian"
# Not drawn, but walked on
PATHS = "footway|path|steps|service|track|cycleway"
PACE = 75  # metres a minute, as in src/streets.ts


def wanted(tags, is_way):
    """The tags the map is drawn and walked from."""
    highway, natural = tags.get("highway"), tags.get("natural")
    return (
        is_way
        and (
            re.fullmatch(f"{MAIN}|{MINOR}|{PATHS}", highway or "")
            or (highway is not None and tags.get("foot") in ("yes", "designated"))
            or tags.get("man_made") == "pier"
            or natural == "coastline"
        )
        or natural in ("water", "wood")
        or (natural == "wetland" and tags.get("wetland") == "marsh")
        or tags.get("leisure") == "park"
        or tags.get("landuse") in ("cemetery", "forest")
    )


def inside(points):
    """Whether any part of a line of (lat, lon) points is within BOUNDS."""
    lats, lons = [p[0] for p in points], [p[1] for p in points]
    if max(lats) < SOUTH or min(lats) > NORTH or max(lons) < WEST or min(lons) > EAST:
        return False  # most of a country, quickly
    return len(points) > 1 and LineString([(lon, lat) for lat, lon in points]).intersects(AREA)


def geometry(points):
    return [{"lat": lat, "lon": lon} for lat, lon in points]


def read_extracts():
    """The ways, multipolygons and neighbourhood names that touch BOUNDS, as lists and dicts like OpenStreetMap's JSON.

    Extracts overlap at borders, so each one is taken once, from the first extract that has it whole. Ways from both
    sides share their border nodes' ids, which is where the walks join up.
    ponytail: reads whole countries each time, about a minute each; cut an extract to BOUNDS once if that grows.
    """
    elements, taken = [], set()
    for extract in EXTRACTS:
        elements += read_extract(extract, taken)
    return elements


def read_extract(extract, taken):
    elements = []
    processor = (
        osmium.FileProcessor(str(extract))
        # Built as areas: multipolygon relations only. Closed ways are read as ways, as before
        .with_areas(osmium.filter.EntityFilter(osmium.osm.RELATION), osmium.filter.KeyFilter("natural", "leisure", "landuse"))
        # So that untagged nodes, nearly all of them, never reach Python
        .with_filter(osmium.filter.KeyFilter("highway", "man_made", "natural", "leisure", "landuse", "place"))
    )
    for element in processor:
        # A relation's area has an id of its own, so the relation's is used
        key = (element.type_str(), element.orig_id() if element.is_area() else element.id)
        if key in taken:
            continue
        if element.is_area():
            if element.from_way() or not wanted(element.tags, False):
                continue
            rings = []
            for outer in element.outer_rings():
                rings.append(("outer", [(n.lat, n.lon) for n in outer]))
                rings += [("inner", [(n.lat, n.lon) for n in inner]) for inner in element.inner_rings(outer)]
            if any(inside(points) for _, points in rings):
                members = [{"type": "way", "role": role, "geometry": geometry(points)} for role, points in rings]
                elements.append({"type": "relation", "tags": dict(element.tags), "members": members})
                taken.add(key)
        elif element.is_way():
            if not wanted(element.tags, True):
                continue
            nodes = element.nodes
            # A way leaving the country can lack nodes beyond the border
            points = [(node.lat, node.lon) for node in nodes if node.location.valid()]
            if len(points) == len(nodes) and inside(points):
                elements.append({"type": "way", "tags": dict(element.tags), "nodes": [node.ref for node in nodes], "geometry": geometry(points)})
                taken.add(key)
        elif element.is_node() and re.fullmatch("suburb|quarter|neighbourhood", element.tags.get("place", "")):
            if SOUTH <= element.lat <= NORTH and WEST <= element.lon <= EAST:
                elements.append({"type": "node", "tags": dict(element.tags), "lat": element.lat, "lon": element.lon})
                taken.add(key)
    return elements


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
    elements = read_extracts()
    streets, coast, water, parks, labels, ways = {"main": [], "minor": []}, [], [], [], [], []
    for element in elements:
        tags = element["tags"]
        if element["type"] == "node":
            # One name, also where the data has two languages, such as "Fiesa / Fiesso"
            name = tags.get("name", "").split(" / ")[0]
            if name in LABELS:
                x, y = project(element["lat"], element["lon"])
                labels.append([name, round(x), round(y)])
        elif "highway" in tags or tags.get("man_made") == "pier":
            highway, foot, access = tags.get("highway", ""), tags.get("foot"), tags.get("access")
            # Not on motorways and trunk roads, as NO_WALKING in src/streets.ts
            if foot in ("yes", "designated", "permissive") or (
                foot not in ("no", "private") and access not in ("no", "private") and highway not in ("motorway", "trunk")
            ):
                # A closed pier is one, as is a square marked as an area
                is_area = tags.get("area") == "yes" or (not highway and element["nodes"][0] == element["nodes"][-1])
                ways.append((element["nodes"], line(element["geometry"]), tags.get("name"), is_area))
            kind = "main" if re.match(MAIN, highway) else "minor"
            if tags.get("tunnel") != "yes" and re.fullmatch(f"{MAIN}|{MINOR}", highway):
                streets[kind].append(LineString(line(element["geometry"])))
        elif tags.get("natural") == "coastline":
            coast.append(LineString(line(element["geometry"])))
        # A marsh reads as water on a city plan. Koper's lagoon, Škocjanski zatok, is mapped as one
        elif tags.get("natural") in ("water", "wetland"):
            water.append(polygon(element))
        else:
            parks.append(polygon(element))
    all_water = unary_union([w for w in sea(coast) + water if w.area > 400]).intersection(FRAME)
    big_parks = unary_union([p for p in parks if p.area > 15_000]).intersection(FRAME)
    merged = {k: linemerge(unary_union(v).intersection(FRAME)) for k, v in streets.items()}
    print(len(elements), "elements, water km²:", round(all_water.area / 1e6, 2))
    return ways, {
        # To place a phone's position: north edge, west edge, metres per degree north and east
        "origin": [*ORIGIN, M_PER_LAT, round(M_PER_LON, 1)],
        "size": [round(FRAME.bounds[2]), round(FRAME.bounds[3])],
        "water": path(all_water, 3),
        "parks": path(big_parks, 4),
        "main": path(merged["main"], 2),
        "minor": path(merged["minor"], 2),
        "labels": [[RENAMED.get(name, name), x, y] for name, x, y in sorted(labels, key=lambda label: LABELS.index(label[0]))],
    }


def main_streets(legs):
    """The streets that make up most of a walk, in order, for a short description. Legs are (name, metres)."""
    streets = {}
    for name, metres in legs:
        if name:
            streets[name] = streets.get(name, 0) + metres
    longest = sorted(streets, key=streets.get, reverse=True)[:3]
    return [name for name in streets if name in longest and streets[name] >= 60]


def build_walks(places, ways):
    """Walking minutes, streets and path for each pair, keyed 'from|to' in the order of the city's places.

    The shortest way over the walkable ways (Dijkstra), joined where they share a node, like network() in src/streets.ts.
    ponytail: no turn costs, steps and hills are as quick as flat streets, and no harbour bus; the FOSSGIS router
    did all three, but its terms rule it out. A self-hosted router (OSRM, Valhalla) would bring them back.
    """
    links, at = defaultdict(list), {}
    for nodes, points, name, is_area in ways:
        at.update(zip(nodes, points))
        # A square is walked across, not round. ponytail: straight across, also where a square isn't convex.
        for a, b in combinations(set(nodes), 2) if is_area else zip(nodes, nodes[1:]):
            metres = math.dist(at[a], at[b])
            links[a].append((b, metres, name))
            links[b].append((a, metres, name))
    # Only the largest connected part counts, so that no place hangs on a path in a closed courtyard
    part = {}
    for start in links:
        if start not in part:
            part[start], queue = start, [start]
            for node in queue:
                for next, _, _ in links[node]:
                    if next not in part:
                        part[next] = start
                        queue.append(next)
    largest = Counter(part.values()).most_common(1)[0][0]
    # Across squares too, so that a place in the middle of one is on it
    segments = [(a, b, name) for a in links for b, _, name in links[a] if a < b and part[a] == largest]
    tree = STRtree([LineString([at[a], at[b]]) for a, b, _ in segments])

    def entry(place):
        """The nearest point on a walkable way, and the metres from the place to both ends of that piece of way."""
        point = Point(project(*place))
        index = int(tree.nearest(point))
        a, b, name = segments[index]
        on = tree.geometries[index].interpolate(tree.geometries[index].project(point))
        return on, {a: point.distance(on) + on.distance(Point(at[a])), b: point.distance(on) + on.distance(Point(at[b]))}, name

    def tree_from(ends):
        length, before, heap = dict(ends), {}, [(metres, node) for node, metres in ends.items()]
        heapq.heapify(heap)
        while heap:
            so, node = heapq.heappop(heap)
            if so > length[node]:
                continue
            for next, more, name in links[node]:
                if so + more < length.get(next, math.inf):
                    length[next], before[next] = so + more, (node, more, name)
                    heapq.heappush(heap, (so + more, next))
        return length, before

    entries = {name: entry(place) for name, place in places.items()}
    trees = {name: tree_from(entries[name][1]) for name in places}
    walks = {}
    for a, b in combinations(places, 2):
        (start, starts, name), (end, ends, _), (length, before) = entries[a], entries[b], trees[a]
        node = min(ends, key=lambda node: length.get(node, math.inf) + ends[node])
        total, legs, points = length[node] + ends[node], [], [end.coords[0], at[node]]
        while node in before:  # back to where the walk joined the ways
            node, more, street = before[node]
            legs.append((street, more))
            points.append(at[node])
        points.append(start.coords[0])
        direct = Point(project(*places[a])).distance(start) + start.distance(end) + Point(project(*places[b])).distance(end)
        if starts.keys() == ends.keys() and direct < total:  # both on the same piece of way
            total, legs, points = direct, [(name, start.distance(end))], [end.coords[0], start.coords[0]]
        walks[f"{a}|{b}"] = {
            "walk": max(1, round(total / PACE)),
            "ferry": 0,
            "streets": main_streets(reversed(legs)),
            "path": [[round(x), round(y)] for x, y in LineString(points[::-1]).simplify(3).coords],
        }
    return walks


if __name__ == "__main__":
    places = read_places()
    ways, result = build_map()
    result["places"] = {name: [round(v) for v in project(*at)] for name, at in places.items()}
    result["walks"] = build_walks(places, ways)
    (SRC / f"maps/{CITY}.json").write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n")
    for key, value in result.items():
        print(key, len(json.dumps(value)) // 1024, "KB")
