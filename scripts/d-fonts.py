#!/usr/bin/env python3
"""Builds the self-hosted Variant D font subsets and styles/d-fonts.css.

Reproducible: sources are pinned by SHA-256 and the output depends only on them.

    python3 -m venv work/fontenv
    work/fontenv/bin/pip install "fonttools[woff]==4.55.3"
    work/fontenv/bin/python scripts/d-fonts.py

Sources are downloaded once into work/d-font-sources/ (ignored by git).
Each face gets a Latin file that covers Czech and Slovak in one request and a
separate Cyrillic file; @font-face unicode-range keeps Czech pages off the
Cyrillic file. Instrument Serif has no Cyrillic and is cut to digits only.
"""

import hashlib
import io
import shutil
import sys
import urllib.request
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parent.parent
SOURCES = ROOT / "work" / "d-font-sources"
OUTPUT = ROOT / "public" / "fonts" / "d"
CSS = ROOT / "styles" / "d-fonts.css"
VERSION = "v1"
BASE_URL = "https://raw.githubusercontent.com/google/fonts/main/ofl/"

SOURCE_FILES = {
    "Alegreya[wght].ttf": ("alegreya/Alegreya%5Bwght%5D.ttf", "ba5564634b93a8f8ba57b48cd4f1ae7417d2b4656fbac779028679b00de3cf12"),
    "Alegreya-Italic[wght].ttf": ("alegreya/Alegreya-Italic%5Bwght%5D.ttf", "fa915eec76227935dc5fb678953c94b71287c360928013cfdb441dfe52f5a391"),
    "PlayfairDisplay[wght].ttf": ("playfairdisplay/PlayfairDisplay%5Bwght%5D.ttf", "c40f2293766a503bc70cce9e512ef844a4ccb7cbcde792fe2ea31d191917d8d6"),
    "PlayfairDisplay-Italic[wght].ttf": ("playfairdisplay/PlayfairDisplay-Italic%5Bwght%5D.ttf", "a5e26dc5e2e77fb2803a0bf02fd4f81ee136ec8dea863ccdb0c59a263b21378b"),
    "InstrumentSerif-Regular.ttf": ("instrumentserif/InstrumentSerif-Regular.ttf", "498efd461f6ddfcb7a111bf9a565709d2085d48201d501ead960d93e84ffbb88"),
    "alegreya-OFL.txt": ("alegreya/OFL.txt", "f6f60d5d4cf4f4b1fc4e41353c897a2f5a16e6396c0cd8fa8bdfd2f4586a9a68"),
    "playfairdisplay-OFL.txt": ("playfairdisplay/OFL.txt", "566be814f8e96e93dfa16101331557eb6b5467e9e03f627c0910fe93ca12300e"),
    "instrumentserif-OFL.txt": ("instrumentserif/OFL.txt", "129ed7618959716959f2941fdd5b49e0ad6e6c1d78726761786a00253d865521"),
}


def ranges(*spans):
    points = set()
    for span in spans:
        start, end = span if isinstance(span, tuple) else (span, span)
        points.update(range(start, end + 1))
    return points


# Latin for cs/sk (and en): ASCII, Latin-1, the Czech and Slovak letters from
# Latin Extended-A, and typographic punctuation.
LATIN = ranges(
    (0x0020, 0x007E), (0x00A0, 0x00FF),
    (0x010C, 0x010F), (0x011A, 0x011B), (0x0139, 0x013A), (0x013D, 0x013E),
    (0x0147, 0x0148), (0x0152, 0x0155), (0x0158, 0x0161), (0x0164, 0x0165),
    (0x016E, 0x016F), 0x0178, (0x017D, 0x017E),
    0x02C6, 0x02C7, 0x02D8, 0x02D9, 0x02DA, 0x02DB, 0x02DC, 0x02DD,
    (0x2009, 0x200A), (0x2010, 0x2014), (0x2018, 0x201E), (0x2020, 0x2022),
    0x2026, 0x202F, (0x2032, 0x2033), (0x2039, 0x203A), 0x2044, 0x20AC, 0x2122, 0x2212,
)
CYRILLIC = ranges((0x0400, 0x045F), (0x0490, 0x0491), (0x04B0, 0x04B1), 0x2116)
# Big numerals only: digits and the separators used in dates, times and temperatures.
DIGITS = ranges((0x0030, 0x0039), 0x002C, 0x002E, 0x002F, 0x003A)

# Fallback metrics from @capsizecss/metrics 4.5.0 (ascent, descent, unitsPerEm, xWidthAvg).
GEORGIA = {
    "regular": (1878, -449, 2048, 913),
    "italic": (1878, -449, 2048, 931),
    "bold": (1878, -449, 2048, 1062),
    "bold-italic": (1878, -449, 2048, 1082),
}

# family, file stem, source, axis limits, style, weight, display, preload, fallback
FACES = [
    dict(family="D Alegreya", stem="alegreya", source="Alegreya[wght].ttf", axes={"wght": (400, 700)},
         style="normal", weight="400 700", display="swap", metrics=(1016, -345, 1000, 410),
         fallback=("Georgia", "regular"), subsets=("latin", "cyrillic")),
    dict(family="D Alegreya", stem="alegreya-italic", source="Alegreya-Italic[wght].ttf", axes={"wght": 400},
         style="italic", weight="400", display="swap", metrics=(1016, -345, 1000, 364),
         fallback=("Georgia Italic", "italic"), subsets=("latin", "cyrillic")),
    dict(family="D Playfair Display", stem="playfair-900", source="PlayfairDisplay[wght].ttf", axes={"wght": 900},
         style="normal", weight="900", display="optional", metrics=(1082, -251, 1000, 471),
         fallback=("Georgia Bold", "bold"), subsets=("latin", "cyrillic")),
    dict(family="D Playfair Display", stem="playfair-700-italic", source="PlayfairDisplay-Italic[wght].ttf", axes={"wght": 700},
         style="italic", weight="700", display="swap", metrics=(1082, -251, 1000, 456),
         fallback=("Georgia Bold Italic", "bold-italic"), subsets=("latin", "cyrillic")),
    dict(family="D Instrument Serif", stem="instrument-serif", source="InstrumentSerif-Regular.ttf", axes=None,
         style="normal", weight="400", display="swap", metrics=(990, -310, 1000, 341),
         fallback=("Georgia", "regular"), subsets=("digits",)),
]
SUBSETS = {"latin": LATIN, "cyrillic": CYRILLIC, "digits": DIGITS}


def fetch_sources():
    SOURCES.mkdir(parents=True, exist_ok=True)
    for name, (path, digest) in SOURCE_FILES.items():
        target = SOURCES / name
        if not target.exists():
            print(f"download {name}")
            with urllib.request.urlopen(BASE_URL + path) as response:
                target.write_bytes(response.read())
        actual = hashlib.sha256(target.read_bytes()).hexdigest()
        if actual != digest:
            sys.exit(f"{name}: checksum {actual} does not match the pinned {digest}")


def instance(face):
    font = TTFont(SOURCES / face["source"], recalcTimestamp=False)
    if face["axes"]:
        font = instancer.instantiateVariableFont(font, face["axes"])
        wght = face["axes"]["wght"]
        if isinstance(wght, int):
            font["OS/2"].usWeightClass = wght
        # Round-trip so the subsetter sees fully compiled tables.
        buffer = io.BytesIO()
        font.save(buffer)
        buffer.seek(0)
        font = TTFont(buffer, recalcTimestamp=False)
    return font


def cut(font, codepoints, path):
    options = subset.Options()
    options.flavor = "woff2"
    options.hinting = False
    options.desubroutinize = True
    options.name_IDs = [0, 1, 2, 3, 4, 5, 6]
    options.notdef_outline = True
    options.layout_features = ["kern", "liga", "calt", "ccmp", "locl", "mark", "mkmk", "case"]
    covered = sorted(set(font.getBestCmap()) & codepoints)
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=covered)
    subsetter.subset(font)
    font.flavor = "woff2"
    font.save(path)
    return covered


def unicode_range(points):
    spans, start, previous = [], None, None
    for point in points:
        if start is None:
            start = previous = point
        elif point == previous + 1:
            previous = point
        else:
            spans.append((start, previous))
            start = previous = point
    if start is not None:
        spans.append((start, previous))
    return ", ".join(f"U+{a:04X}" if a == b else f"U+{a:04X}-{b:04X}" for a, b in spans)


def percent(value):
    return f"{value * 100:.2f}%"


def fallback_rule(face):
    ascent, descent, upm, width = face["metrics"]
    local_name, georgia_key = face["fallback"]
    g_ascent, g_descent, g_upm, g_width = GEORGIA[georgia_key]
    size_adjust = (width / upm) / (g_width / g_upm)
    return "\n".join([
        "@font-face {",
        f'  font-family: "{face["family"]} fallback";',
        f'  src: local("{local_name}");',
        f'  font-style: {face["style"]};',
        f'  font-weight: {face["weight"]};',
        f"  size-adjust: {percent(size_adjust)};",
        f"  ascent-override: {percent(ascent / upm / size_adjust)};",
        f"  descent-override: {percent(-descent / upm / size_adjust)};",
        "  line-gap-override: 0%;",
        "}",
    ])


def main():
    fetch_sources()
    if OUTPUT.exists():
        shutil.rmtree(OUTPUT)
    OUTPUT.mkdir(parents=True)
    css = [
        "/* Generated by scripts/d-fonts.py: do not edit by hand. Variant D faces (SIL OFL 1.1,\n"
        "   licences in public/fonts/d/), self-hosted subsets with metric-matched Georgia fallbacks. */",
    ]
    report = []
    for face in FACES:
        for subset_name in face["subsets"]:
            file_name = f"{face['stem']}-{subset_name}.{VERSION}.woff2"
            covered = cut(instance(face), SUBSETS[subset_name], OUTPUT / file_name)
            size = (OUTPUT / file_name).stat().st_size
            report.append(f"{file_name}: {size / 1024:.1f} KB, {len(covered)} code points")
            css.append("\n".join([
                "@font-face {",
                f'  font-family: "{face["family"]}";',
                f'  src: url("/fonts/d/{file_name}") format("woff2");',
                f'  font-style: {face["style"]};',
                f'  font-weight: {face["weight"]};',
                f'  font-display: {face["display"]};',
                f"  unicode-range: {unicode_range(covered)};",
                "}",
            ]))
        css.append(fallback_rule(face))
    for name in SOURCE_FILES:
        if name.endswith("-OFL.txt"):
            shutil.copy(SOURCES / name, OUTPUT / name)
    CSS.write_text("\n\n".join(css) + "\n", encoding="utf-8")
    print("\n".join(report))


if __name__ == "__main__":
    main()
