# `RECOGNFILE`: the recognition archive

A page that has had handwriting recognition run on it carries the working
files of MyScript's iink engine. Nothing in them is needed to draw a page:
ink geometry, erasure and Heading style all live in the trails (see
[totalpath](totalpath.md)). They matter for recognised text and its
positions.

All integers are little-endian. See [README](README.md) for the **Basis**
letters. Every layout below parses to the last byte on all 49 pages with a
`RECOGNFILE` in the fixtures. No MyScript library was read; names of
elements are MyScript's own (they are stored in the files), the names of
binary fields are descriptive.

## Container

`page.RECOGNFILE` is a file offset, `0` when the page has no recognition
data. The block there is a `u32` length followed by a ZIP archive:

```
meta.json               engine and format versions
rel.json                { pages: {...}, objects: {...} }
index.bdom              document skeleton
pages/<id>/meta.json    creation date, renderer settings
pages/<id>/page.bdom    the recognition result for the page
pages/<id>/ink.bink     captured ink and the ranges the result refers to
pages/<id>/style.css    style classes named by ink.bink
```

The fixtures were written by iink 2.1.0 and 3.0.3.

## BDOM: `index.bdom` and `page.bdom`

A BDOM file is an XML document in binary form: a table of names, then one
element tree.

```
"BDOM" 00 02
names:    repeat { u32 length, bytes }       // element and attribute names
          ff 00 00 00                        // ends the table
04
element
ff

element:  03, u32 nameIndex
          repeat { u32 length, prefix, u32 length, uri }   // namespaces
          ff 00 00 00
          repeat { 00, u32 nameIndex, u8 type, value }     // attributes
          ff
          repeat { element | 01, u32 length, text }        // children
          ff
```

A name of length 0 is a valid table entry and counts as an index. Only the
root element declares a namespace, with an empty prefix.

Attribute values by `type`:

| `type` | Value |
|---|---|
| `01`, `02` | string: `u32` length, bytes |
| `03` | empty string, no bytes |
| `04` | `i64` |
| `05` | `f64` |
| `06` | `u8` boolean |
| `07` | `i32` |
| `0a` | `f32` |

`01` and `02` differ only by length. The engine writes `02` for short
strings (up to 7 bytes on iink 2.1.0, up to 15 on 3.0.3) and `01` for longer
ones; no string in the fixtures breaks that split.

**Basis.** F: 98 of 98 files (49 `page.bdom`, 49 `index.bdom`) parse to
their last byte, 15,786 elements and 16,876 strings.

### `index.bdom`

```
<document xmlns="http://www.myscript.com/ns/myscript/document">
  <pages><page id="..."/></pages>
  <objects/>
</document>
```

It lists the page and nothing else.

### `page.bdom`

The root is `<page xmlns="http://www.myscript.com/ns/myscript/page">`.
Under `content/activeArea` sit the fields the engine ran:

| Element | Holds |
|---|---|
| `analyzerField` | text / non-text split: `textStrokes`, `nonTextStrokes`, `textLines/textLine`, `textBlocks/textBlock` |
| `textField` | recognition: `textResult` with `charSegmentList`, `wordSegmentList`, `text`, `lines` |
| `shapeField`, `drawingField` | shapes and free drawing |
| `layout` | `strokes`, the strokes placed by layout |

Three attributes carry the result.

- **`tag`** (`i64`) is the id of an entry in the same page's `ink.bink`
  table. It appears on `input`, `textStrokes`, `nonTextStrokes`,
  `textLine`, `textBlock`, `charSegment`, `wordSegment`, `text`,
  `strokes` and `frozenStrokes`.
- **`range`** (string) is the ink the element covers, as a list of
  intervals joined by `U`. An interval is `[stroke:point,stroke:point$]`,
  or with `[` in place of `$]` when it stops before the end of the last
  stroke. Stroke numbers index the strokes of `ink.bink`.
- **`nrs`** (string) on a candidate is its score, a decimal between 0 and 1
  in the fixtures.

A candidate's text is a text child:

```
<charSegment range="[31:0,31:69$]" tag=204 line=1>
  <charCandidate nrs="0.416">n</charCandidate>
</charSegment>
```

**Basis.** F: all 3,032 `tag` values resolve to an `ink.bink` entry, and
all 2,606 `range` strings equal the intervals of that entry exactly.

The name table also holds names no element uses. `p2Decoration` is one, in
every `page.bdom`. `x-Color` is an attribute that reads `0xffffffff` on
every page, and `rectangle/1` appears once per archive however many
rectangles the page has; neither describes a Heading.

## BINK: `ink.bink`

Header, strokes, an entry table, a trailer.

### Header

```
"BINK" 00 05
u32 0, u32 1
u32 channelCount                    // 4
per channel:
  string name                       // "X", "Y", "F", "T"
  u8[4] type                        // 20 04 01 00 (f32) for X, Y, F; 20 02 01 00 for T
  u32 hasUnit; if 1: string unit    // "mm", "mm", none, "ms"
string layout                       // per channel: offset in group, group offset, group stride, type
u32 1000, u32 1000, u32 3, u8 0
u32 strokeCount
```

A *string* here is `u32 length` and that many bytes. Every constant in the
header is the same on all 49 files.

### Strokes

Each stroke starts with a `u32` that selects its encoding.

| First `u32` | Encoding | Strokes |
|---|---|---|
| `0x00000000` | raw | 2,229 |
| `0x80000000` | delta | 277, in three fixtures |
| `0xffffffff` | empty slot: nothing follows | 102 |

An empty slot is a stroke that was erased. It keeps its index, so the
stroke numbers in ranges stay valid.

```
raw:    u64 timestamp               // microseconds since the epoch
        u32 3145
        u32 n
        n x (f32 x, f32 y)          // millimetres
        n x f32 force               // 0 on every stroke
        n x u32 t                   // milliseconds from the start of the stroke;
                                    // a plain sample index on 370 strokes

delta:  u64 timestamp               // small values, not epoch time
        f32 x0, f32 y0              // millimetres
        u16 unknown
        u32 3145
        u32 n
        n x i16 dx, n x i16 dy      // steps of 1/500 mm; the first is 0
        n x u8                      // 0 on every stroke
```

Pressure is not here. It is only in the trail.

**Basis.** F: byte-exact on all 2,608 strokes. The 1/500 mm unit of the
delta form was checked against the trail coordinates on ten strokes of one
fixture (agreement within 0.13 mm) and no further.

### Entry table

```
u32 0
u32 entryCount
u8                                  // 0 on 46 files
per entry:
  string name
  u32 intervalCount
  per interval:
    begin cursor: 03 00, u16 point, u32 stroke
    end cursor:   05 ff, u16 point, u32 stroke   // to the end of that stroke
              or  01 00, u16 point, u32 stroke   // stops before `point`
  string payload
  u32 kind
  u32 id
  u32 0
```

An entry names a set of ink intervals and gives it an `id`. That id is what
a `tag` attribute in `page.bdom` refers to, and the intervals are what the
element's `range` attribute spells out as text.

`kind` says which part of the engine owns the entry:

| `kind` | Owner | Entry names |
|---|---|---|
| `0x0c` | style class | `defaultPenBrushStyle`, `black-color`, `pen-035`, `raw-content`, `.STYLE` |
| `0x64` | `textField` | `INPUT`, `CHAR`, `WORD`, `TEXT` |
| `0x67` | `analyzerField` | `INPUT`, `TEXT_STROKES`, `NON_TEXT_STROKES`, `TEXT_LINE`, `TEXT_BLOCK`, `FROZEN_STROKES` |
| `0x69` | `drawingField` | `INPUT` |
| `0x0b` | `layout` | `LAYOUT_STROKES` |
| `0x00` | Supernote's own | `DIAGRAM`, `DIAGRAM_ERASURE_SURVIVORS` |

A style-class entry applies a class from `style.css` to its intervals, by
name. `.STYLE` carries a raw CSS declaration as its payload. A `DIAGRAM`
entry carries Supernote's own JSON as its payload, with keys such as
`DWShape`, `DWLabel` (the recognised text), `DWTagId` (equal to the entry's
`id`) and `DWAlignment`.

**Basis.** F: 3,286 entries on 49 files. The end-cursor reading holds on
every interval: `05 ff` always names the stroke's last point (3,498 of
3,498) and `01 00` always an earlier one (279 of 279).

### Trailer

```
u32 nextId                          // at least the largest id + 1
u32 0
u32 n
n intervals                         // the runs of strokes that are not empty slots
u8 0                                // only when n > 0
fe 00 00 08, then 11 zero bytes
```

Its length is 27 bytes, plus `16n + 1` when `n` is not zero.

## `style.css`

Plain CSS. The classes that `ink.bink` names are defined here, for example
`.black-color { color: #000000FF; }` and
`.pen-035 { -myscript-pen-width: 0.625; }`.

Two groups of rules look like they describe Headings and do not.
`.headingBox` is a fixed style that never varies with the page. The
`*-color-decoration` classes (about twenty named colours, one of them
spelled `drak-grey`) share one translucent yellow background and differ only
in text colour, which is the shape of the Keywords feature; their greys
(128 and 217) are not the Heading palette (157 and 201).

## Not yet known

- The `u16` in the delta stroke header.
- The `u8` after `entryCount`. It is 11, 11 and 17 on the three files whose
  strokes are all empty slots and whose table is empty.
- What `00 02` after `BDOM`, `00 05` after `BINK`, `fe 00 00 08` in the
  trailer and the three zero bytes after each `ff` stand for. All are
  constant.
