"""Makes the list of every town in the world with more than 1,000 people, for the city field.

Run it again once a year or so:
    python3 scripts/build_towns.py

Writes public/towns/<first two letters>.tsv, the largest towns first. Columns: id, name, region (only if the country has
another town of that name), country, latitude, longitude, thousands of people, time zone, and its names in other languages.
Data: GeoNames, CC BY 4.0.
"""

import io
import re
import shutil
import unicodedata
import urllib.request
import zipfile
from collections import Counter, defaultdict
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "public" / "towns"
SOURCE = "https://download.geonames.org/export/dump/"
PARTS = {"PPLX", "PPLH", "PPLQ", "PPLW", "PPLCH"}  # neighbourhoods, and towns that are gone
LETTERS = str.maketrans({"ø": "o", "ł": "l", "đ": "d", "ð": "d", "ı": "i", "ß": "ss", "æ": "ae", "œ": "oe", "þ": "th"})


def simple(text):
    """The same as `simple` in src/towns.ts."""
    plain = "".join(c for c in unicodedata.normalize("NFD", text.lower()) if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9 ]", "", plain.translate(LETTERS).replace("-", " ")).strip()


def get(name):
    with urllib.request.urlopen(SOURCE + name) as response:
        return response.read()


regions = dict(line.split("\t")[:2] for line in get("admin1CodesASCII.txt").decode().splitlines())
with zipfile.ZipFile(io.BytesIO(get("cities1000.zip"))) as archive:
    rows = [line.split("\t") for line in archive.read("cities1000.txt").decode().splitlines()]
rows = [row for row in rows if row[7] not in PARTS]
times = Counter((simple(row[1]), row[8]) for row in rows)

files = defaultdict(list)
for row in rows:
    id, name, names, country, people = row[0], row[1], row[3], row[8], int(row[14])
    own = simple(name)
    # Vienna is Wien, Dunaj and Beč too. Only for towns that many people look for, and only in Latin letters
    others = {simple(other) for other in names.split(",") if people >= 20_000 and re.match(r"^[A-Za-zÀ-ɏ' .-]{3,30}$", other)}
    others = {other for other in others if len(other) > 2 and not own.startswith(other)}
    region = regions.get(f"{country}.{row[10]}", "") if times[own, country] > 1 else ""
    line = [id, name, region, country, f"{float(row[4]):.4f}", f"{float(row[5]):.4f}", str(round(people / 1000)), row[17]]
    for key in {text[:2] for text in others | {own} if len(text) > 1}:
        here = sorted(other for other in others if other[:2] == key)
        files[key.replace(" ", "_")].append((people, "\t".join([*line, ",".join(here)])))

shutil.rmtree(OUT, ignore_errors=True)
OUT.mkdir(parents=True)
for key, lines in files.items():
    lines.sort(key=lambda line: -line[0])
    (OUT / f"{key}.tsv").write_text("\n".join(line for _, line in lines))
print(f"{len(rows)} towns in {len(files)} files")
