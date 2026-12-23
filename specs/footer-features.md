# Footer feature blocks: Headings and Keywords

The `.note` footer is a list of `<KEY:value>` pairs. Besides the page and
file keys it holds one key per Heading and per Keyword, whose value is a
file offset. The block at that offset is a `u32` length followed by more
`<KEY:value>` text. See [README](README.md) for the **Basis** letters.

The footer is append-only in places: a `TITLE_`, `KEYWORD_` or `LINKO_` key
can occur more than once, and a reader must keep every occurrence.

## Headings: `TITLE_PPPPYYYYXXXX`

The key carries the page number, then the rectangle's y and x, each as four
decimal digits.

```
<TITLESEQNO:0><TITLELEVEL:1><TITLERECT:500,329,356,148>
<TITLERECTORI:500,329,356,148><TITLEBITMAP:430>
<TITLEPROTOCOL:RATTA_RLE><TITLESTYLE:1000254>
```

| Key | Meaning |
|---|---|
| `TITLERECT` | `x,y,width,height` in page pixels. Equals the corners of the Heading's `0001` trail to within a pixel |
| `TITLERECTORI` | the rectangle as first created |
| `TITLEBITMAP` | offset of a `RATTA_RLE` bitmap of the Heading, used by the device's title list |
| `TITLESTYLE` | style code, below |

### `TITLESTYLE`

```
TITLESTYLE = 1000000 + background * 1000 + text
```

`background` and `text` are pen colours (see
[totalpath](totalpath.md#pen-colours)), so the seven digits read as
`1BBBFFF`. The engine accepts 1,000,000 to 1,255,255 as a title style.

| `TITLESTYLE` | Background | Text shown |
|---|---|---|
| `1000254` | black | white |
| `1157254` | dark grey (157) | white |
| `1201000` | light grey (201) | black |
| `1000000` | cross-hatch | black |
| `1048254` | older form of `1157254` | white |
| `1080000` | older form of `1201000` | black |

`1000000` cannot mean solid black, because a black Heading always has white
text.

The text digits are how the device displays ink written inside the Heading,
whatever colour that ink was drawn in. The trails themselves keep their real
colour.

The same number is stored in the Heading's own trail, as `m_trailType`. The
footer is therefore not needed to draw a Heading; it adds the title list
(`TITLESEQNO`, `TITLELEVEL`) and the bitmap.

**Basis.** F: the four current codes appear on Manta and Nomad fixtures with
identical meaning, and `1048254` on the one `SN_FILE_VER_20220011` fixture.
D: the device export fills at exactly 157/255 and 201/255, including on the
page that stores `1048254`. E: `is_titletrail` gives the range, and
`convertTitleTrailStyle` rewrites `1048254` to `1157254` and `1080000` to
`1201000`. `1080000` has no fixture.

The code has room for one grey level per part. How a colour device stores a
Heading is not known.

## Keywords: `KEYWORD_PPPPYYYY`

```
<KEYWORDPAGE:1><KEYWORDSEQNO:0><KEYWORDRECT:259,1591,404,86>
<KEYWORDRECTORI:...><KEYWORDSITE:440><KEYWORDLEN:7>
<KEYWORD:KEYWORD>
```

`KEYWORD` is the recognised text, stored in the `.note` itself.
`KEYWORDRECT` is the selected region in page pixels. A Keyword adds no
trail of its own apart from the lasso loop that selected it.

**Basis.** F.
