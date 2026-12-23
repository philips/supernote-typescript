# `TOTALPATH`: the stroke record

Every page of a `.note` (and `.mark`) file keeps the pen input it was drawn
from: one record per stroke, eraser sweep, lasso loop and generated shape.
Ratta's engine calls a record a *trail* (`TrailContainer`). This document is
the on-disk layout of a trail and the meaning of its fields.

All integers are little-endian. Field names are Ratta's own where the engine
gives one; the name this library uses follows in parentheses where it
differs. See [README](README.md) for how each kind of evidence was obtained
and what the **Basis** letters mean.

## Container

`page.TOTALPATH` is a file offset. The block there is:

```
u32 blockLength
u32 trailCount
trailCount times:
  u32 trailLength        // bytes in this trail, not counting this field
  <trailLength bytes>
```

`trailLength` is always enough to step to the next trail. The last trail
ends exactly at the end of the block on every fixture.

## Trail layout

A trail is a 208-byte header followed by length-prefixed arrays and fixed
groups, in this order. A *vector* is `u32 count` followed by `count`
elements; a *string* is `u32 length` followed by that many bytes.

| # | Field | Encoding |
|---|---|---|
| 1 | header | 208 bytes, see below |
| 2 | `disableAreaList` | vector of 24-byte `FlagRect` |
| 3 | `m_points` | vector of `(u32, u32)` |
| 4 | `pressures` | vector of `u16` |
| 5 | `angles` | vector of `(i16, i16)` |
| 6 | `flagDraw` | vector of `u8` (0 or 1) |
| 7 | `epaPoints` | vector of 8-byte points |
| 8 | `epaGrays` | vector of `i32` |
| 9 | `m_trailStatus` | `i32` |
| 10 | `m_copy` | `i32` |
| 11 | `m_trailNumInPage` | `i32` |
| 12 | `m_beforeShiftAngle`, `m_afterShiftAngle` | 2 x `i32` |
| 13 | `m_beforeShiftRect`, `m_afterShiftRect` | 2 x (`i32` x, y, width, height) |
| 14 | `m_controlNums` | vector of `i32` |
| 15 | `m_groupNum`, `m_groupNest` | 2 x `i32` |
| 16 | `m_groupEnd`, `m_renderFlag` | 2 x `u8` |
| 17 | `m_contours` (`point_contour`) | `u32 ringCount`, then per ring a vector of `(f32 x, f32 y)` |
| 18 | `m_hierarchy` | vector of 4 x `i32`, one per ring |
| 19 | `m_trailFather` | `i32` |
| 20 | `m_factorResize` | `f64` |
| 21 | `m_filterFlag` | `u8` |
| 22 | `m_rotateAngle` | `i32` |
| 23 | `m_eraseLineTrailNum` | vector of `i32` |
| 24 | `m_redrawWidth`, `m_redrawHeight` | 2 x `i32` |
| 25 | `m_trailType` | `i32` |
| 26 | `m_recognFlag` | `u8` |
| 27 | `m_linkInfo` | string |
| 28 | `m_linkImageString` | string |
| 29 | `m_customString` | string |
| 30 | `m_drawVersion` | `i32` |
| 31 | `markPenDFillDir` | vector of `(f32, f32)` |
| 32 | `m_userData` | string |
| 33 | `m_flagDrawUseCont` | `u8` |

Fields 9 to 13 are 52 bytes together, 15 and 16 are 10, 19 to 22 are 17 and
24 to 26 are 13; older notes on this format call those four groups
`section_1` to `section_4`.

**Basis.** E: this is the order and width in which `trail_to_data` writes a
trail, with names taken from `logTrails` and from the JNI accessors
(`generate_jnitrail_by_trail`). F: walking all 3,746 trails in the 27 `.note`
fixtures with this table reaches each trail's declared end with no bytes left
over (`tests/stroke-record-layout.test.ts`).

### The tail is append-only

Firmware has added fields at the end over time and never rewrote old trails,
so a trail may stop early. It always stops on a field boundary. A reader
must bound every read by `trailLength` and treat missing fields as absent.
The tail length belongs to the trail and not to the file: one fixture
(`textbox-n5-20260016-digest.note`) holds trails of two lengths.

| Last field present | Seen in | Trails |
|---|---|---|
| `m_trailType` (25) | `SN_FILE_VER_20220011` (A5X) | 88 |
| `m_drawVersion` (30) | `SN_FILE_VER_20230015`, A5X and Nomad 3.15 | 1,034 |
| `markPenDFillDir` (31) | `SN_FILE_VER_20230015`, later firmware | 1,825 |
| `m_userData` (32) | `SN_FILE_VER_20260016` | 792 |
| `m_flagDrawUseCont` (33) | `SN_FILE_VER_20260016`, newest fixture | 7 |

No field in the header says which tail a trail has. The engine also carries
readers for older generations (`data_to_trail_001`, `_002`, `_016`, `_007`,
`_009`, `_010`, called from `SnfileUpdate::read_path_data_v1` to `_v10`);
none of the fixtures needs them and they are not described here.

## Header

| Offset | Field | Type | Values |
|---|---|---|---|
| 0 | `penType` (`pen`) | i32 | tool, see [Pen types](#pen-types) |
| 4 | `penColor` (`color`) | i32 | see [Pen colours](#pen-colours) |
| 8 | `m_thickness` | i32 | width in hundredths of a page pixel |
| 12 | `recMod` | i32 | `10` on pen input, `0` on engine-generated trails; meaning unknown |
| 16 | `fontWidth` | i32 | `0` on pen input, `32` on engine-generated trails |
| 20 | `fontHeight` | i32 | `32` everywhere |
| 24 | `flagPenUp` | i32 | `-1` on pen input, `0` on engine-generated trails |
| 28 | `pageNum` | i32 | 1-based page number |
| 32 | `trailNum` | i32 | `0` everywhere |
| 36 | `flagSpecial` | i32 | `0` everywhere |
| 40 | `preNum` (`record_class`) | i32 | see [Trail classes](#trail-classes) |
| 44 | `layer` | i32 | `0` main layer, `1` for `LAYER1` (no fixture uses a higher layer) |
| 48 | `predictName` (`stroke_kind`) | char[52] | NUL-terminated, see [Shape names](#shape-names) |
| 100 | `upLeftPoint` | i32 x, i32 y | bounding box corner, page pixels |
| 108 | `keyPoint` | i32 x, i32 y | bounding box centre |
| 116 | `downRightPoint` | i32 x, i32 y | bounding box corner |
| 124 | `walcomEmrType` | i32 | `26` on most trails, `2` on three fixtures (one per device family), `-1` on engine-generated trails |
| 128 | `maxX` (`screen_height`) | i32 | digitizer range along the page's vertical axis |
| 132 | `maxY` (`screen_width`) | i32 | digitizer range along the horizontal axis |
| 136 | `writeAppName` (`doc_kind`) | char[52] | `superNoteNote` on pen input; `name is not set` or empty on engine-generated trails |
| 188 | `m_emrPointAxis` | i32 | `1` everywhere; the engine rejects anything else |
| 192 | `m_mupdfChapter`, `m_mupdfPosition`, `m_mupdfOffsetX`, `m_mupdfOffsetY` | 4 x i32 | zero in `.note`; they anchor a trail to a PDF location in `.mark` files |

"Engine-generated" means a trail the engine built itself and no pen drew: a
Heading background, a link or text box, a ruler line.

`flagPenUp` is named by elimination: it is the one name in `logTrails` with
no other slot, and offset 24 is the one header slot with no other name.

The bounding box is the transformed point extents grown by half the stroke
width, with x mirrored like the points.

**Basis.** E for names and offsets (`trail_to_data` copies the in-memory
struct into the header field by field). F for values, over all 3,746 trails.

## Coordinates

`m_points` holds digitizer (EMR) coordinates. Each point is two `u32`:
the first runs down the page from the top, the second across it from the
**right**.

```
scale  = maxX / pageHeight
pixelY = first  / scale
pixelX = pageWidth - second / scale
```

`maxX` is `15819` for a 1404 x 1872 page, `11864` for the same page in
landscape and `21632` for 1920 x 2560 on current devices (8.45 units per
pixel), which is the table in Ratta's
[coordinate system documentation](https://docs.supernote.com/en/plugin-base/coordinate-system).
Older A5X firmware writes `20967` for 1404 x 1872 (11.2 units per pixel), so
the per-trail field is authoritative and the published table is not a
substitute for it.

`m_contours`, the bounding box and `m_redrawWidth`/`m_redrawHeight` are
already in page pixels and need no transform.

**Basis.** F and D: pixel-exact against page renders and device exports on
A5X, Nomad and Manta pages, portrait and landscape. P for the range table.

## Per-point arrays

`pressures`, `angles` (pen tilt) and `flagDraw` have one entry per point.
`flagDraw` is `1` on every point of every fixture, erased strokes included,
so it does not record visibility. `epaPoints` and `epaGrays` are empty on
every fixture. `disableAreaList` is empty on all but 37 trails; where
present it holds screen regions (`FlagRect`: x, y, width, height, flag,
coordinate origin, by the order of the JNI accessors) and has no bearing on
rendering.

## Pen types

| `penType` | Ratta's name | What it is |
|---|---|---|
| 0 | `NEEDLE_POINT_PEN` | in trails: only on engine-generated box records |
| 1 | `BALL_PEN` | the ink pen on older firmware. With `penColor` 255 it is the line eraser |
| 2 | `NEUTRAL_PEN` | not in fixtures |
| 3 | `GRID_LINE` | path of the area eraser |
| 4 | `SEPARATION_ELLIPSE_LINE` | path of a lasso selection |
| 5 | `MARK_PEN` | marker on older firmware |
| 6 | `PENCIL` | not in fixtures |
| 7 | `FOUNTAIN_PEN` | not in fixtures |
| 8 | `RUBBER_ERASE_PIXES` | not in fixtures |
| 9 | `RUBBER_ERASE_TRAILS` | path of the stroke eraser |
| 10 | `FIXED_CIRCLR_PEN` | needle-point pen |
| 11 | `MARK_PEN_RECT_CAP_ROUND_JOIN` | marker |
| 13 | `FILL_PEN` | not in fixtures |
| 15 | `CALLIGRAPHY_PEN` | calligraphy pen |
| 16 | `INK_PEN` | ink pen on current firmware. With `penColor` 255 it is the line eraser |

The engine's own test for "this trail is writing" (`is_write_trail`) is:
`penType` in {0, 5, 10, 11, 13, 14, 15}, or `penType` in {1, 16} with
`penColor` other than 255.

The star mark is a special case. On save the engine overwrites `penType`
with 5 and `m_thickness` with 100 on every trail whose `predictName` is
`fiveStarsSignal`, so the tool that drew a star cannot be recovered.

**Basis.** E: names are the constants of
`com.ratta.supernote.pluginclient.bean.PenType` in the note app. The link
between that enum and the stored field rests on nine ids (1, 3, 4, 5, 9, 10,
11, 15, 16) each matching the behaviour seen in fixtures. F for the
behaviour column.

## Pen colours

| `penColor` | Meaning |
|---|---|
| 0 | black |
| 157 | dark grey |
| 201 | light grey |
| 254 | white |
| 1, 158, 202 | black, dark grey, light grey drawn with a marker |
| 255 | not ink: an eraser path (Ratta's `ERASE_LINE_COLOR_VALUE`) |
| 48, 49, 80, 81 | older firmware's ids for 157, 158, 201, 202 |

The value is the grey level itself, plus one when a marker (`penType` 5 or
11) drew it. The engine applies both rules: `convert_markpen_pencolor` turns
0, 48, 80 into 1, 49, 81 for a marker, and `convert_trail_pencolor` rewrites
the older ids 48, 49, 80, 81 to 157, 158, 201, 202.
Device exports paint a marker at the base grey (157 or 201).

No colour-device fixture exists, so nothing is known about values outside
this table.

**Basis.** E for the two conversion routines. F: across all fixtures no
marker writes a base value and no pen writes a marker value. D: export fill
colours are exactly 157/255 and 201/255.

## Trail classes

`preNum` says what kind of trail this is. The engine sets it when the trail
arrives (`sn_trail_operate::transform_trails`) and gives the same trail a
matching `m_copy`.

| `preNum` | `m_copy` | Condition the engine tests | Ratta's log name | Trails |
|---|---|---|---|---|
| 5000 | 0, 97, 98, 99 | otherwise | normal trail | 3,646 |
| 0 | 400, 500, others | built by the engine | (generated shape) | 32 |
| -1 | 602 | `penColor` 255 and `penType` not 3 or 9 | `ERASE_LINE_COLOR_VALUE` | 24 |
| -2 | 601 | `penType` 3; `penColor` forced to 255 | `TRAIL_ERASE_AREA` | 13 |
| -4 | 603 | `penType` 9 | `ERASER select` | 12 |
| -5 | 604 and operation codes | `penType` 4 | region selection | 19 |

Classes below zero are control trails. They record a gesture, not ink, and
are never drawn. `preNum` identifies the tool, not the outcome: whether an
eraser removed anything is recorded on the affected ink, in
`m_trailStatus`.

One trail in the fixtures has class 5000 without being ink:
`sticker-n5-20260016-plugin-artwork.note` page 1 holds a trail with
`penType` 4, `m_copy` 25 and no geometry, whose header was left
uninitialised (`maxX` 120, a meaningless colour). It is well formed and
parses to its exact end. Test `penType == 4` as well as `preNum == -5` to
drop lasso trails.

**Basis.** E for the conditions and constants. F: every pairing in the
table holds on all fixture trails.

## Shape names

`predictName` is `others` for anything drawn freehand. Other values name a
shape the engine recognised or generated.

| `predictName` | Meaning | Trails |
|---|---|---|
| `others` | freehand trail, any tool | 3,713 |
| `0001` | filled rectangle behind a Heading; two points, opposite corners | 14 |
| `0000` | box of a link or a text box; five points | 10 |
| `straightLine` | ruler line; two points, the ends | 8 |
| `fiveStarsSignal` | star mark | 1 |
| `curveLine`, `curvePolygon`, `GEO_circle`, `GEO_ellipse`, `GEO_polygon` | geometry tool shapes | none |

A two-point trail is a rectangle only when `predictName` is `0001`. A ruler
line and an ordinary tap also have two points.

**Basis.** F for the first five rows. E for the last row: these are the
strings `is_geometrytrail` compares against, together with `straightLine`.

## `m_trailType`: what a generated trail is

`m_trailType` is `0` on ordinary trails. On a generated trail it says what
the trail stands for, by range.

| Range | Engine predicate | Meaning | In fixtures |
|---|---|---|---|
| 1,000,000 to 1,255,255 | `is_titletrail` | Heading, with its style | 1000254, 1157254, 1201000, 1000000, 1048254 |
| 2,000,000 | `is_bitmaptrail` | picture | none |
| 5,000,000 to 5,002,000 | `is_textboxtrail` | text box | 5000000, 5000001 |
| 20,000,000, 21,000,000, 22,000,000, 23,004,006 | `is_lasso_linktrail` | link made from a lasso selection | 20000000 |
| 24,000,000 to 24,000,003 | `is_png_linktrail` | picture link | none |
| 25,000,000 to 25,000,003 | `is_text_linktrail` | text link | 25000000 |
| 30,000,000 to 33,004,006 | `is_todo_linktrail` | to-do link | none |

**A Heading's style is in its own trail.** For a title, `m_trailType` is the
same number as `TITLESTYLE` in the footer (see
[footer-features](footer-features.md)):

```
m_trailType = 1000000 + background * 1000 + text
```

where `background` and `text` are pen colours. The four styles the device
offers are `1000254` (black, white text), `1157254` (dark grey, white text),
`1201000` (light grey, black text) and `1000000` (cross-hatch, black text).
An older file stores `1048254` and `1080000`, which the engine's
`convertTitleTrailStyle` rewrites to `1157254` and `1201000`. The other
header fields of a title trail (`penType` 0, `penColor` 0, `m_thickness`
1500 or 2000) say nothing about its appearance.

**Basis.** E for the ranges and the conversion. F: on all 14 Heading trails
in the fixtures, `m_trailType` equals the `TITLESTYLE` of the footer entry
for that Heading.

## `m_trailStatus`: is the trail still drawn

`0` means the trail is live. A negative value means the device no longer
draws it, and says why. The engine's render filters test `< 0`.

| Value | Assigned by (engine function) | Meaning | Trails |
|---|---|---|---|
| 0 | | live | 3,553 |
| -1 | `eraser_delete_shadow` | an eraser removed a generated trail (title, link, text box, picture) | 0 |
| -2 | `refund_note_data_process` | undone | 1 |
| -3 | `sn_lasso_process` | superseded by a lasso move or transform; the ink lives on in a later trail | 9 |
| -4 | `refund_restore_eraseline_process` | cut by the line eraser; the surviving pieces follow as separate trails | 22 |
| -5 | `generate_fill_trail`, `refund_note_data_process` | not determined | 0 |
| -6 | `clean_screen` | page cleared | 0 |
| -7 | `clear_pages_fivestar` | star removed | 0 |
| -8 | `remove_titles_by_page` | Heading removed | 0 |
| -11 | `remove_links_by_page` | link removed | 0 |
| -13 | `change_lasso_linkinfo` | link replaced | 0 |
| -15 | `merge_layers` | merged into another layer | 0 |
| -16 | `sn_lasso_process`, `generate_fill_trail` | deleted through a lasso selection | 36 |
| -99 | `delete_trails`, `defrag_trails`, `clean_restore_list`, `remove_title_by_note`, `remove_link_by_note`, `removeLayer` | deleted; the general case, including the stroke and area erasers | 125 |

**Basis.** E: each value is listed against the functions that store that
constant into the field. The meanings are read from those function names and
not from a full reading of each function, so treat the wording of rows with
no fixture as provisional. F and D for the rows with fixtures: device
exports draw exactly the live trails (152 of 189, 61 of 82 and 113 of 143 on
three pages from different firmware), `-16` appears exactly where the
fixture notes record a lasso delete, and the single `-2` is the only stroke
on a page that was drawn and then undone.

### Partial erase

The line eraser (`m_copy` 602) can cut a stroke in two. The cut stroke keeps
its full geometry and gets status `-4`. Each surviving piece is written as a
new trail with no `m_points`, a single contour, status `0`, and
`m_trailFather` set to the `m_trailNumInPage` of the stroke it came from. A
later sweep that re-cuts a piece marks that piece `-4` in turn and writes
new ones. Draw the live trails and nothing else; the pieces then appear and
the cut stroke does not.

`m_trailFather` is `-1` on every other trail.

A stroke that a line eraser crossed lists the eraser trails involved in
`m_eraseLineTrailNum`, by their `m_trailNumInPage`.

Splitting happens only in notes with real-time recognition off. With it on,
the eraser removes whole strokes (`-99`). `FILE_RECOGN_TYPE` in the header
is the notebook's current setting and does not tell you how an existing
page was drawn.

**Basis.** F: all 80 fragment trails whose parent is on the same page point
at a `-4` trail; all 228 resolvable `m_eraseLineTrailNum` entries point at a
trail with `penColor` 255 and `m_copy` 602. D: on three pages the export
draws the pieces one for one and never the cut stroke.

## `m_copy`: the operation that produced the trail

| Value | Meaning | Basis |
|---|---|---|
| 0 | drawn directly | F (2,910) |
| 601, 602, 603, 604 | control trail, see [Trail classes](#trail-classes) | E, F |
| 600 | appears in `clean_screen`; probably the clear-page control trail | E, unconfirmed |
| 400 | Heading rectangle (`generate_title_trail`) | E, F (9) |
| 500 | link box (`generate_link_trail`) | E, F (4) |
| 20 | picture (`generate_bitmap_trail`) | E |
| 97, 98 | assigned by the lasso handler to trails it writes: moved, pasted, resized or sticker ink | E, F (751 with 97) |
| 99 | tested by `generate_geometry_trail` | E, F (2) |
| any other small number | a lasso *operation code*, see below | E, F |

A lasso is stored as its loop (`m_copy` 604) and, if something was done to
the selection, a second trail with the same loop geometry whose `m_copy` is
the operation code. The handler (`SnlassoProcess::sn_lasso_process`)
switches on that code and accepts 1 to 7, 9 to 17, 20, 21, 23 to 25, 30,
31, 40 to 43, 50 to 53 and 60 to 66. Only five appear in fixtures:

| Code | Effect, as observed |
|---|---|
| 14 | delete: 36 of the 37 enclosed strokes are gone and all carry status `-16` |
| 2, 4 | edit in place (move, recolour): the enclosed strokes carry `-3` and reappear as new trails |
| 25 | written when a sticker is placed |
| 30 | written with a new text box |

A loop with no second trail selected something and did nothing destructive
(for example a Keyword was created from it).

Nothing needs the operation code to render a page. `m_trailStatus` already
records the outcome per stroke.

## `m_linkInfo`: properties of a generated trail

On a generated trail `m_linkInfo` is a list of tokens joined by commas, each
token base64-encoded on its own. On ordinary trails it is the literal text
`none`. The number of tokens grew with firmware, from 9 to 20.

| Token | Heading | Link | Text box |
|---|---|---|---|
| 3 | style code (`m_trailType`) | type code (`m_trailType`) | `0` |
| 4 | `none` | creation timestamp | creation timestamp |
| 5, 6 | rectangle `x,y,w,h`, current and original | same | same |
| 7 | `none` | path of the target file | `none` |
| 8, 9 | `none` | target file id (`F...`), target page id (`P...`) | `none` |
| 11 | | | font size |
| 12 | | | font file |
| 13 | | | the text |

Tokens are numbered from 1. `m_linkImageString` reads `none` and
`m_customString` and `m_userData` are empty on every fixture trail.

**Basis.** F, by inspection of the 22 generated trails that have the field.
The token meanings are read off the values and are not confirmed against
the engine.

## Fields with a name and no established meaning

| Field | Values in fixtures |
|---|---|
| `recMod` | `10` on 3,614 trails, `0` on 128 (engine-generated ones and all of `color-n6-20230015-unknown-palette.note`), uninitialised on 4 |
| `m_controlNums` | empty on 3,670 trails, up to 58 entries on the rest |
| `m_groupNum`, `m_groupNest`, `m_groupEnd` | `0` everywhere |
| `m_renderFlag` | `1` on 79 of the 100 control and generated trails and on about a third of ink |
| `m_filterFlag` | `1` on 5 pasted, contour-only trails |
| `m_factorResize` | `1.0` except on 268 trails a lasso resized |
| `m_rotateAngle` | degrees; non-zero on 7 rotated trails |
| `m_redrawWidth`, `m_redrawHeight` | the page size in pixels |
| `m_recognFlag` | `0` everywhere |
| `markPenDFillDir` | 2 entries or none |
| `m_flagDrawUseCont` | `0` on the 7 trails that have it |
| `m_beforeShiftAngle`, `m_afterShiftAngle` | `0` everywhere |
| `m_beforeShiftRect`, `m_afterShiftRect` | `0,0,1,1`, except on 3 trails where they hold a selection's rectangle before and after a move |

## Contours

`m_contours` is the outline the device fills for this trail: closed rings
of `(f32 x, f32 y)` in page pixels. `m_hierarchy` has one entry per ring in
OpenCV's `findContours` form, `[next, previous, firstChild, parent]` as
ring indexes with `-1` for none, so a ring with a parent is a hole in that
parent.

A hole always winds the opposite way to its parent (1,767 of 1,767 holes),
and no ring is nested more than one level deep. Filling all of a trail's
rings as one path with the nonzero rule therefore draws the holes correctly
without reading the hierarchy.

A trail may have contours and no points. Partial-erase pieces and the
silhouette of a sticker are stored that way; the outline is all the
geometry they have.

A stroke's contour is never clipped by an erase. An erased stroke stores the
same full outline as a live one.

`m_drawVersion` says how the contour was produced. `1` (and `400`) is the
original rasteriser, whose contours lie on whole pixels; `3` and `4` are
the anti-aliased one, with sub-pixel contours
(`is_origin_trail_version`, `is_antialiasing_trail_version`). Fixtures hold
1 and 3.

**Basis.** F: ring bounds match the transformed points grown by half the
width on 2,387 trails; ring and hierarchy counts are equal on all 3,746. E
for the names and the version tests.

## Width

`m_thickness / 100` is the configured width in page pixels. The device
states it directly in exports: a needle-point stroke with `m_thickness` 400
is drawn with `4 w`, and the slider positions map to 200, 400, 600, 700,
900 and 1200.

Only the needle-point pen (`penType` 10) renders at its configured width.
The other tools vary with pressure and tilt, and their true shape is the
contour: measured against it, the older ink pen (`penType` 1) lays down
about 1.95 times its nominal width, the newer ink pen (16) 0.82, the marker
(11) 1.01 and the calligraphy pen (15) 0.17.

## How the device exports a trail

The vector export (`trail2pdfStream` in `librecgnition.so`, reached from
`SnfileExport::export_note_epsfile_by_trails`) draws each live trail one of
two ways.

1. **Stroked centreline**, when the trail has points and `penType` is 10 or
   0, or `predictName` is `fiveStarsSignal`. The path is the points, the
   width `m_thickness / 100`.
2. **Filled contour** for everything else. The rings are converted to
   Bézier curves and each outline point is moved outward by a fraction of a
   pixel on the way.

The outward shift is why a filled export covers more than the stored
contour. It is a constant distance and not a scale: `(exportArea -
contourArea) / perimeter` has a median of 0.36 to 0.42 px for the older ink
pen, the calligraphy pen and the marker alike, and the contour-to-export
area ratio therefore runs from 0.84 on thin handwriting to 0.98 on a 38 px
marker band. Growing the contour by 0.4 px brings the total within 0.2% of
the export.

Some exported pages are not drawn per trail. They carry a few merged fills
per colour, already clipped to what is visible.

**Basis.** E for the two branches. D and F for the numbers: 323 strokes
matched one to one between contour and export; all 307 stroked export paths
correspond to the 307 live needle-point trails with points. The Bézier
routine (`contour2bezeirPoints`) was read only far enough to find the
clamp on the shift (0.473 px); the rest of it is not decoded, and which
pages take the merged route is not known.

## Drawing a page

1. Skip trails with `m_trailStatus < 0`.
2. Skip control trails: `preNum < 0`, `penColor` 255, or `penType` 4.
3. Skip `0000` boxes; they mark a link or text box and are not ink.
4. Draw `0001` rectangles first, styled from `m_trailType`. A Heading's
   rectangle is stored after the ink written inside it.
5. Draw the remaining trails in stored order, filling the contour where
   there is one and stroking the points otherwise.
6. One exception to stored order, confirmed against exports and page
   renders: a marker (`penType` 5 or 11) lighter than ink it crosses is
   drawn under that ink. A white marker (254) is exempt and covers what it
   crosses.
7. Ink inside a Heading is displayed in the Heading's text colour (the last
   three digits of its style), whatever colour it was written in.
