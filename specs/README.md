# Supernote `.note` format specifications

Ratta publishes no specification for the `.note` format. These documents
describe the parts of it this library reads for vector ink, as layouts a
parser can be written from.

| Document | Covers |
|---|---|
| [totalpath.md](totalpath.md) | `TOTALPATH`: the stroke record, complete |
| [footer-features.md](footer-features.md) | `TITLE_` and `KEYWORD_` footer blocks |
| [recognfile.md](recognfile.md) | `RECOGNFILE`: MyScript's `page.bdom` and `ink.bink` |

The format is unstable across firmware. Each statement here says what it
rests on, so that a new firmware can be checked against it.

[plans/vector-format-spec.md](../plans/vector-format-spec.md) is the
investigation log these were distilled from. It keeps the per-fixture
measurements and the dead ends. Where the two disagree, these documents are
the later reading; the differences are listed [below](#corrections-to-the-investigation-log).

## Basis

| Letter | Evidence |
|---|---|
| **E** | Read from Ratta's engine: the code that writes or tests the field |
| **F** | Holds on the fixtures in `tests/input`, with the count given |
| **D** | Agrees with the device's own vector PDF export of a fixture |
| **P** | Stated in Ratta's published plugin documentation |

A count such as "3,746 trails" is over every `.note` fixture at the time of
writing (27 files, 63 pages).

### The engine

The note application on the device keeps its file handling in a native
library with its C++ symbol names intact. Field names, enumerations and the
order of the stroke record come from there.

- **Library:** `libratta_sn_process.so` (arm64) from the `SupernoteNote`
  application, Nomad firmware 3.32.46, build id
  `16b05a5e7cd9fca96d99bcfc794b7fb1552d422f`. The vector export is in
  `librecgnition.so` beside it.
- **Java constants:** `com.ratta.supernote.pluginclient.bean.PenType` in the
  same application's `classes.dex`.

To get at it from a firmware update archive:

```
unzip update.zip system_ext.new.dat.br system_ext.transfer.list
brotli -d system_ext.new.dat.br
# system_ext.transfer.list is an Android block-image transfer list: each
# "new" command copies 4096-byte blocks from the .dat, in order, to the
# listed block ranges. Applying it gives an ext4 image.
debugfs -R "rdump /app/SupernoteNote out" system_ext.img
nm -DC out/SupernoteNote/lib/arm64/libratta_sn_process.so | grep -i trail
llvm-objdump -d out/SupernoteNote/lib/arm64/libratta_sn_process.so
```

The functions the stroke record was read from:

| Function | Gives |
|---|---|
| `trail_to_data`, `get_trail_size` | the on-disk order and width of every field |
| `DEBUG_TRAILS` (logs as `logTrails`) | field names against their place in memory |
| `generate_jnitrail_by_trail` | the remaining names, through the Java setters |
| `sn_trail_operate::transform_trails` | `preNum` and `m_copy` for each tool |
| `is_titletrail`, `is_textboxtrail`, `is_*_linktrail`, `is_bitmaptrail` | the ranges of `m_trailType` |
| `is_write_trail`, `is_geometrytrail` | which pens write, the shape names |
| `convert_trail_pencolor`, `convert_markpen_pencolor`, `convertTitleTrailStyle` | the colour and style conversions |
| `is_origin_trail_version`, `is_antialiasing_trail_version` | `m_drawVersion` |
| `SnlassoProcess::sn_lasso_process` | the lasso operation codes |

The Windows Supernote Partner application ships an older build of the same
engine as `flutter_note_lib.dll`, without symbols; the investigation log
describes how to extract it.

### Tests that pin these documents

- `tests/stroke-record-layout.test.ts` walks every fixture trail with the
  layout in [totalpath.md](totalpath.md) and checks that each ends on a
  field boundary, that a Heading's `m_trailType` is its `TITLESTYLE`, and
  that `m_trailFather` and `m_eraseLineTrailNum` point where the document
  says.
- `tests/strokes.test.ts` and `tests/svg.test.ts` hold the comparisons
  against device exports.

## Not yet known

**Stroke record**

- What `recMod` and `walcomEmrType` mean.
- Names for the lasso operation codes. The engine accepts about forty; the
  fixtures exercise five.
- Which of `m_copy` 97, 98 and 99 is which of the engine's
  `LASSOED_OR_SELECT_TRAILS_COPY`, `SELECTED_CUT_TRAIL` and
  `TO_BE_PASTED_TRAILS_CUT` copy states, and whether 600 is the clear-page
  control trail.
- `m_trailStatus` values with no fixture: -1, -5 to -8, -11, -13, -15.
  Their meanings are read from function names only.
- The fields listed under "a name and no established meaning" in
  [totalpath.md](totalpath.md).
- The token meanings of `m_linkInfo` are observed, not confirmed.
- The older record readers (`data_to_trail_001` and the rest) and which
  file versions they serve.
- Anything about colour devices. No fixture exists.

**Export**

- The device's Bézier conversion (`contour2bezeirPoints`) beyond the outward
  shift, and which pages are exported as merged fills.

**Recognition archive**

- The three items at the end of [recognfile.md](recognfile.md).

## Corrections to the investigation log

| The log says | These documents say |
|---|---|
| A rectangle's colour is not anywhere in the stroke record | It is `m_trailType`, the third value of the log's `section_4` |
| Offset 128 is Ratta's `maxY`, 132 `maxX`, swapped against Ratta's table | 128 is `maxX`, 132 `maxY`; they agree with the table |
| Four tail variants, fields uncharacterised | Five lengths, append-only, every field named |
| `unk_17`, `unk_22`, `unk_25` | `m_hierarchy`, `m_eraseLineTrailNum`, `m_drawVersion` |
| `doc_kind` | `writeAppName` |
| Status `-2` is probably the clear-page erase | `-2` is undo; clear-page is `-6` |
| `m_copy` 97 is not a pasted-stroke marker | 97 is assigned only by the lasso handler, to trails it writes |
| `m_copy` 601 to 604 are tool ids with no link to the engine's categories | They are those categories, set together with `preNum` |
| The last trail of the sticker fixture's page 1 is not a stroke record | It is a well-formed trail with an uninitialised header |
| `"0000"` is the link-tag box | Also the box of a text box |
| Nothing in the binary maps the grey ids 48 and 80 | `convert_trail_pencolor` and `convertTitleTrailStyle` do |
| The export's extra ink area has no cause in the record; the exporter mixes two styles without a rule | An outward shift of about 0.4 px on filled contours; centreline strokes for `penType` 10 and 0 and for stars |
| `page.bdom`: a string table, then a recognition lattice with unexplained tags | A binary XML document; the `03` values are element names |
| `p2Decoration` does not exist | It is a real name in the table that no element uses |
| `ink.bink`: one stroke layout, a `duration`, a 44-byte trailer, a field `B` | Three stroke encodings, a constant 3145, a variable trailer, and `B` is the end point of an interval |
