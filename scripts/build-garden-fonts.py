#!/usr/bin/env python3
"""Rebuild the spring garden fonts (styles/spring/fonts/*.woff2) from the OFL sources.

  pip install fonttools brotli skia-pathops
  python3 scripts/build-garden-fonts.py

Zahrada Display: Playfair (wdth 112.5, wght 900, opsz 24) with lining figures by default, whose small-caps feature maps every
lowercase letter, Latin and Cyrillic, to its own capital scaled to 76 % (Metaphor-style caps). Overlapping contours
are merged, because outlined text (-webkit-text-stroke) strokes every contour and shows the joins inside letters.
Zahrada Text: Noto Serif at width 75, weights 400-700 kept variable.
"""
import io
import os
import urllib.request

from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.subset import Options, Subsetter
from fontTools.ttLib.removeOverlaps import removeOverlaps
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

SOURCES = 'https://raw.githubusercontent.com/google/fonts/main/ofl/'
OUT = os.path.join(os.path.dirname(__file__), '..', 'styles', 'spring', 'fonts')
CAPS_SCALE = 0.76
UNICODES = (
    [(0x0000, 0x024F), (0x0259, 0x0259), (0x02BB, 0x02BC), (0x02C6, 0x02DD), (0x0300, 0x036F),
     (0x0400, 0x045F), (0x0490, 0x0491), (0x1E9E, 0x1E9E), (0x2000, 0x206F), (0x20AC, 0x20AC),
     (0x20B4, 0x20B4), (0x2116, 0x2116), (0x2122, 0x2122), (0x2190, 0x2195), (0x2212, 0x2212),
     (0x2215, 0x2215), (0x25CB, 0x25CF), (0xFEFF, 0xFEFF), (0xFFFD, 0xFFFD)]
)
FEATURES = ['kern', 'liga', 'calt', 'ccmp', 'locl', 'mark', 'mkmk', 'case', 'lnum', 'pnum', 'tnum',
            'frac', 'numr', 'dnom', 'smcp']


def fetch(path):
    with urllib.request.urlopen(SOURCES + path) as response:
        return TTFont(io.BytesIO(response.read()))


def has_caps_form(cp):
    return cp < 0x250 or 0x400 <= cp < 0x460 or cp == 0x491 or 0x1E00 <= cp < 0x1F00


def add_scaled_caps(font):
    """Point smcp at scaled copies of the capitals, so small caps read as smaller capitals."""
    cmap = font.getBestCmap()
    glyf, hmtx = font['glyf'], font['hmtx']
    glyph_set = font.getGlyphSet()
    order = font.getGlyphOrder()[:]
    mapping = {}
    for cp, name in cmap.items():
        ch = chr(cp)
        upper = ch.upper()
        if not ch.islower() or len(upper) != 1 or ord(upper) not in cmap or not has_caps_form(cp):
            continue
        capital = cmap[ord(upper)]
        scaled = capital + '.mc'
        if scaled not in glyf.glyphs:
            pen = TTGlyphPen(glyph_set)
            recording = DecomposingRecordingPen(glyph_set)
            glyph_set[capital].draw(recording)
            recording.replay(TransformPen(pen, (CAPS_SCALE, 0, 0, CAPS_SCALE, 0, 0)))
            glyf.glyphs[scaled] = pen.glyph()
            order.append(scaled)
            advance, lsb = hmtx[capital]
            hmtx.metrics[scaled] = (round(advance * CAPS_SCALE), round(lsb * CAPS_SCALE))
        mapping[name] = scaled
    font.setGlyphOrder(order)
    glyf.glyphOrder = order
    for name in mapping.values():
        glyf[name].recalcBounds(glyf)
    font['maxp'].numGlyphs = len(order)
    gsub = font['GSUB'].table
    for record in gsub.FeatureList.FeatureRecord:
        if record.FeatureTag == 'smcp':
            for index in record.Feature.LookupListIndex:
                for subtable in gsub.LookupList.Lookup[index].SubTable:
                    subtable.mapping = dict(mapping)


def reload(font):
    buffer = io.BytesIO()
    font.save(buffer)
    buffer.seek(0)
    return TTFont(buffer)


def default_lining_figures(font):
    """Playfair's default figures are old-style; dates and day numbers need full-height ones."""
    gsub = font['GSUB'].table
    lining = {}
    for record in gsub.FeatureList.FeatureRecord:
        if record.FeatureTag == 'lnum':
            for index in record.Feature.LookupListIndex:
                for subtable in gsub.LookupList.Lookup[index].SubTable:
                    lining.update(getattr(subtable, 'mapping', {}))
    for table in font['cmap'].tables:
        for cp, name in list(table.cmap.items()):
            if name in lining:
                table.cmap[cp] = lining[name]


def save_subset(font, name):
    font = reload(font)
    options = Options()
    options.flavor = 'woff2'
    options.layout_features = FEATURES
    subsetter = Subsetter(options)
    subsetter.populate(unicodes=[cp for lo, hi in UNICODES for cp in range(lo, hi + 1)])
    subsetter.subset(font)
    font.flavor = 'woff2'
    font.save(os.path.join(OUT, name))


def main():
    display = fetch('playfair/Playfair%5Bopsz,wdth,wght%5D.ttf')
    instantiateVariableFont(display, {'wdth': 112.5, 'wght': 900, 'opsz': 24}, inplace=True)
    add_scaled_caps(display)
    removeOverlaps(display)
    default_lining_figures(display)
    save_subset(display, 'zahrada-display.woff2')

    text = fetch('notoserif/NotoSerif%5Bwdth,wght%5D.ttf')
    instantiateVariableFont(text, {'wdth': 75, 'wght': (400, 700)}, inplace=True)
    save_subset(text, 'zahrada-text.woff2')


if __name__ == '__main__':
    main()
