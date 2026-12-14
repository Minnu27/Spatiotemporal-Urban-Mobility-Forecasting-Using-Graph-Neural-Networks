Current notebooks and dashboard: the two complete supplied trained files now replace the earlier compact copies and templates in `notebooks/`. The default demand dashboard uses the trained 9/1/2 random-month model in `model/random-months/`; its saved 1/3/6-hour results are in `data/random-months-results.json`. The published paper’s older five-horizon results below remain a separate study. See [the demand integration guide](DEMAND_DASHBOARD.md).

# Research paper and project evidence

The Research page presents Team 8’s **Spatiotemporal Urban Mobility Forecasting with Graph Neural Networks** as a project study. Its source is `Final Report Draft Team 8.pdf`, by Rayan Syed, Manish Chowdary Gorantla and Siddu Mula, Seidenberg School of CSIS, Pace University; advisor Dr. Krishna Bathula.

The complete eight-page report is served unchanged at `/research/team-8-final-report.pdf`, with an on-page reader and download. It includes all eleven figures, three tables, equations and nineteen references. SHA-256: `eeb235e1040d734900101ccf76459ffbb46b4fa7b52f1af9b292e0558b7c99d9`. The PDF is a supplied draft; the website does not present it as a newly revised or peer-reviewed publication.

## Paper coverage on the website

| Paper section | Website coverage |
| --- | --- |
| Abstract / I. Introduction | Title, authors, abstract, research objectives and observed-pickup target |
| II. Literature Review | Urban demand, multiple graphs, temporal models, strong baselines, residual correction and research gap |
| III-A. Data and Evaluation | TLC/Open-Meteo sources, cleaning, gap/DST masks, 2025 month assignments and eligible origins |
| III-B/C. Features, Graphs and EDA | Fourteen context features, temporal profiles, four graph constructions, edge diagnostics and Jaccard overlap |
| III-D/E. Forecasting Models | Seasonal baselines, CPU LightGBM, GRU, five GCN-GRU supports, WaveNet, four-token seasonal residual networks |
| III-F. Metrics | MAE, RMSE and WMAPE definitions, units, common masks and evaluation subsets |
| IV. Results | All eighteen configurations and five horizons; all-zone, active-zone and event-cell controls; regional/holiday errors; incremental graph benefit |
| IV-C. Complexity | Exact seven-row Table III with parameter counts and summed logged epoch seconds; separate CPU LightGBM timing scope |
| V. Conclusion | Findings, scope, limitations and future work |
| System architecture | Original Figure 1 and interactive directed data-flow explorer, selected-model Figure 7, service inventory and storage/access boundaries |
| References | All nineteen abbreviated entries with source links where provided; complete bibliography in the PDF |

`data/research-paper.json` stores report metadata, literature summaries, graph-distance diagnostics, Table III and references. Figures 1–3 are copied from the report’s embedded raster images; Figure 7 is rendered from its vector diagram. The full PDF retains every original figure and equation. `components/research-paper.tsx` renders the structured paper sections. The page also preserves the interactive model comparison in `components/research.tsx` and live-context architecture explorer.

## Paper experiment

| Setting | Original saved run |
| --- | --- |
| Data | Twelve 2025 Yellow Taxi months; 8,760 hourly labels, 263 zones including EWR |
| Processed matrix total | Reported 48,629,564 after gap/DST processing; not a fresh raw-record count |
| Split seed | 42 |
| Training | Jan, Mar, Apr, Jun, Jul, Aug, Oct, Dec; 4,376 eligible origins |
| Validation | May, Nov; 1,082 eligible origins |
| Test | Feb, Sep; 1,010 eligible origins |
| Windows | Base GRU/GCN: 12h; residual: 168h; full history plus 24h target span stays inside one month |
| Leads | 1 / 3 / 6 / 12 / 24 hours |
| Selection | Mean validation MAE |
| Metrics | MAE, RMSE, WMAPE; all valid cells, active zones and event cells |

The selected OD + correlation residual model has all-zone MAE **3.301 / 3.466 / 3.518 / 3.593 / 3.590**. It leads at 1/3/6h; distance + OD leads at 12/24h. The seasonal residual control accounts for much of the gain. Graph increments are 2.91%, 1.39%, 1.84%, 1.78% and 0.61%, with different widths (64 versus 48) and 73,641 versus 46,057 parameters. The comparison does not isolate graph effects from capacity.

Contiguity / distance / OD / correlation graphs have 672 / 1,254 / 2,320 / 2,421 edges. OD and correlation use assigned training months. These months include dates after the held-out months, so this is a retrospective within-year benchmark. Month-contained windows do not establish prospective accuracy. Quiet zones, holidays and event cells have distinct error patterns; the page preserves unfavorable results as well as improvements.

GPU epoch-duration sums and CPU LightGBM pipeline durations have different scopes and cannot establish a direct speed ranking. The paper leaves inference latency, peak memory and repeated-run timing unmeasured.

## Follow-up validation

The completed T4 run `t4-forward-2025-20261210T220051395437Z` appears after the paper’s conclusion as a separate study. It trains on Jan–Aug, validates on Sep–Oct and tests Nov–Dec 2025. It contains 900 validation/test rows with holiday coverage, paired block intervals and cost measurements. Its graph-free and graph residual models both use width 64, but parameter counts still differ. Its recurrent residual implementation and LightGBM budget/representation also differ from the paper’s attention residual and CPU tree configuration. Across-study differences are not a controlled before/after improvement.

The supplied export is tables-only: seven attachment hashes and CSV/JSON values are verified, but no checkpoint manifest or weight bytes were supplied. Training was not independently reproduced. Detailed import instructions and scope are in [TWO_NOTEBOOKS.md](TWO_NOTEBOOKS.md). The supplied completed notebook is available at `notebooks/NYC_Taxi_T4_Forward_Holiday_Validation.ipynb`. Its 45 cells retain all 36 code cells, execution counts, training logs and result tables. Large display outputs are externalized to the complete supplied chronological notebook, which restores the exact 27,630,445-byte upload (SHA-256 `5624b07b6513a8ee25b9cb72a134a52f83be86a49e5bdddd02188c3a314fd675`). `data/forward-notebook-source.json` records both copies and a pinned source commit. Run `python scripts/check-forward-notebook.py --check` to verify all sources and saved tables, or `--restore full-forward-notebook.ipynb` to restore the complete original. No code or training comments were rewritten. The separate generated template remains absent from main; evidence imports do not require it.

## System design

Colab produces offline research outputs. GitHub versions the project and Vercel hosts the Next.js application. ONNX Runtime serves the bundled network through `/api/forecast`, using a historical weekly pickup reference and recent weather/calendar by default. MTA alerts and arrivals, NYC DOT permits, Open-Meteo weather, routing through configured OSRM or Mapbox, and TLC fare logic have separate API paths. These integrations describe implementation, not a guarantee that every provider is configured or available.

The Qwen assistant receives bounded public evidence and authorized private retrieval. Supabase Auth, approved membership, owner checks, row-level security and quotas protect private workspace records. Storage retains original text/Markdown files; PostgreSQL stores chunks and 1,024-dimensional pgvector embeddings. Hybrid search combines full-text and vector retrieval; chat history is opt-in.

Historical benchmark errors remain separate from current-date estimate accuracy. The paper reports ONNX/PyTorch parity on three held-out origins, but the supplied evidence does not cryptographically connect the evaluated checkpoint to the serving weights. Importing tables does not install new weights. Fare estimates are route/rule calculations, separate from pickup forecasting.

## Notebook provenance and checks

The supplied `Spatiotemporal_Urban_Mobility_Forcasting_GNNs (1).ipynb` contains 52 cells, 39 code cells and 37 cells with outputs. Its complete original is archived losslessly at the earlier Git archive commit recorded in `data/notebook-source.json`. Original SHA-256: `f91d8494a1499a09737d8fdd45132d2fd133306ecefd806bd63c761943dc5f67`. `data/notebook-source.json` records archive, readable-copy and code hashes. The readable root notebook retains identical code, plaintext logs and 78 result tables, with large presentation outputs externalized to that archive.

`scripts/sync-research.py` parses saved outputs without executing training, extracts all 270 test rows, verifies unique keys and finite/nonnegative metrics, and checks the paper’s overlapping table values. `data/research.json` and `/research/benchmark.csv` retain source locations and reported precision. Earlier preprocessing results remain in a collapsed archive and are not pooled with the paper experiment. The separate 9/1/2 three-horizon enhanced template still has no imported results.

```bash
python scripts/sync-research.py --check
python scripts/check-forward-notebook.py --check
npm run research:check
npm run typecheck
npm test
npm run build
```

Browser checks cover paper links and assets, navigation, all model/horizon controls, follow-up subsets, architecture paths and mobile overflow. They use local API fixtures and do not assert external-provider uptime. No model weights, keys or database schema change is required by this presentation update.
