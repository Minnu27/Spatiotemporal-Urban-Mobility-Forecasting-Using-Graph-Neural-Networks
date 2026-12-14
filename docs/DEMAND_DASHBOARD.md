# Demand dashboard

The default website page follows the supplied random-month notebook’s Gradio dashboard. **Forecast**, **Ask the assistant** and **About the model** provide:

- A New York date picker, all 263 taxi zones and a Run forecast button.
- Citywide daily pickups, a normal-day total, percentage change and peak hour.
- Citywide and selected-zone hourly forecast/normal curves, with accessible data tables.
- An hourly zone demand map with play/pause and a 24-hour slider.
- A daily deviation map, hiding zones with fewer than 50 normal pickups.
- Top ten busiest zones, increases and decreases; change rankings require at least 100 normal pickups.
- CSV export and a chatbot whose numerical evidence uses the displayed forecast date.
- The supplied run’s actual 1/3/6-hour MAE table and limitations.

## Executed notebook originals

The runnable copies retain every code cell, execution count, training log and result table. Large display payloads and widget state are preserved in lossless `.ipynb.xz` archives, keeping the source easy to open in GitHub and Colab. The serving model pins the complete original notebook hash; the readable-copy hash is recorded separately. Restore either complete original without running training:

```bash
python scripts/check-demand-notebook.py --restore random-months-complete.ipynb
python scripts/check-forward-notebook.py --restore forward-holiday-complete.ipynb
```

Each command verifies the archive, complete original, runnable source, logs and tables before creating a new file. Existing files are never overwritten.

## Inference

`GET /api/demand?date=YYYY-MM-DD` executes `model/random-months/forecast.onnx` on the server. The input is `[1,168,263]` raw pickup history and `[1,168,14]` aligned context. Log scaling and inverse scaling are embedded in the packaged graph; output is `[1,6,263]` nonnegative pickup counts. The weights and fitted per-zone scaling come from the supplied trained run, with no retraining.

The website matches notebook Step 29: initialize the weekly history from the recent normal profile, call the trained model, append its first prediction, and repeat for 24 local clock hours. The direct benchmark evaluates 1/3/6 hours. The daily display is recursive; it is not a directly evaluated 24-hour output.

The reference profile is the notebook’s last four weeks of October 2026 NYC TLC pickups. It is never labeled as observed current demand. Weather comes from Open-Meteo. On provider failure, training-period weather averages are used and the summary says so. Dates are limited to the previous 60 days and following 14 days. Model sessions and date results are cached within a server process; simultaneous calls share one date calculation. No Gradio URL or running Colab is required.

The reference data comes from the [public NYC TLC monthly downloads](https://www.nyc.gov/site/tlc/about/tlc-trip-record-data.page), specifically [October 2026 yellow-taxi records](https://d37ci6vzurychx.cloudfront.net/trip-data/yellow_tripdata_2026-10.parquet). Notebook cell 45, `recent_typical_pattern()`, aggregates the final 28 days into mean pickup counts by hour of the week and taxi zone. The packaged reference contains only that 168 × 263 aggregate table, public zone IDs and source labels; it matches the exported `recent_typical_2026-10.npz` values exactly. It contains no individual trip records or passenger/driver identifiers. The full input Parquet datasets are not included in this PR.

`metadata.json` pins the active notebook, packaged graph and reference profile hashes. `provenance.json` records the downloaded graph, external tensor file and checkpoint hashes. The checkpoint matches the supplied training manifest. Packaging verifies raw-export versus packaged-output agreement on three real held-out histories. This is numerical export validation, not an independent training rerun or a current-date accuracy claim.

## Refreshing the trained export

Keep these files from the same trained run together:

```text
model_residual_graph_od_correlation.onnx
model_residual_graph_od_correlation.onnx.data
model_residual_graph_od_correlation.pt
training_manifest.json
prep.npz
context_features.parquet
demand_2025_clean.parquet
weather_2025.parquet
recent_typical_YYYY-MM.npz
```

Install Python `numpy pandas pyarrow onnx onnxruntime` and CPU PyTorch, then run:

```bash
python scripts/package-demand-model.py /path/to/the/trained/export
npm run typecheck
npm test
npm run build
```

The script embeds external weights and wraps the existing graph. It checks the training manifest, zone order, dimensions and numerical parity before writing the active model package. Commit that package together with its trained notebook. The root `model/forecast.onnx` remains the earlier five-horizon artifact for existing trip-cost context and is identified separately in the published paper’s evidence. The new demand page always uses `model/random-months/`.

## Deployment

The normal GitHub-to-Vercel build includes the model through Next.js file tracing. No new environment variable is required for demand inference. Qwen credentials and the existing request limits are still needed for generated assistant answers. Taxi fare estimates remain accessible through **Trip costs**.
