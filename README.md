# Sky's Travel Atlas

The atlas, the pipeline that feeds it from `Travel_Log.xlsx`, and (soon) the Android wrapper.
Plan: `claude/Travel_Atlas_APK_Plan.md` in the Travel Log project.

## Layout

| Path | What it is |
|---|---|
| `app/index.html` | The page: every module, both themes, all code |
| `app/data.js` | Travel data derived from the workbook. Will be generated; do not edit by hand |
| `app/config.js` | Hand kept lookups: coordinates, population, flags, emoji, visa board, stamp motifs |
| `app/geo.js` | Map geometry (TopoJSON) |
| `data/Travel_Log.xlsx` | Copy of the workbook from Sky Denson Drive › 7. Travel |
| `pipeline/parse.mjs` | Reads the workbook: every leg plus the Summary tables, with checks |
| `pipeline/days.mjs` | The arrival gap walk: one country per calendar day |
| `pipeline/compare.mjs` | Golden test against the data the atlas ships today |
| `pipeline/build.mjs` | Inlines `app/` into one file: `dist/index.html` (what gets published) |
| `pipeline/rules.json` | Airport codes and "counts as" places |

## Run

```
npm ci
node pipeline/parse.mjs data/Travel_Log.xlsx   # writes data/report.md, log.json, summary.json
node pipeline/compare.mjs                      # writes data/compare.md, days.json
node pipeline/build.mjs                        # writes dist/index.html
```

`parse.mjs --check` exits with an error when the workbook has rows it cannot read
(blank mode, partial date, rows out of order). Columns are found by header name, so
"Layover(s)" and "Layover" both work and adding a year column shifts nothing.
