Current notebooks and dashboard: two runnable copies of the supplied trained files replace the earlier templates in `notebooks/`. All source code, logs and result tables remain; complete figures and interactive outputs are preserved in the lossless archives under `notebooks/original/`. The default demand dashboard uses the trained 9/1/2 random-month model in `model/random-months/`; its saved 1/3/6-hour results are in `data/random-months-results.json`. The published paper’s older five-horizon results below remain a separate study. See [the demand integration guide](DEMAND_DASHBOARD.md).

# Run the companion Colab and publish both evaluations

The website uses two separate sources of research evidence. Colab performs training; Vercel reads checked-in result exports. Opening or uploading a notebook alone does not execute training or update website scores.

| Source | Purpose | Current status |
| --- | --- | --- |
| Root `Spatiotemporal_Urban_Mobility_Forecasting_System_using_Graph_Neural_Networks_(GNNs).ipynb` | Published random-month study, with February/September 2025 test months | Saved 18-model, five-horizon benchmark imported through `scripts/sync-research.py` |
| Forward run export (`data/evaluations/forward-2025/website-run.json`); source template can be regenerated locally | Companion with earlier training and November/December test months, holiday coverage and cost analysis | Completed T4 run imported: 18 models, five horizons, 900 validation/test metric rows; table-level verification |

The existing `Random_Months_Enhanced` template remains available separately. It is a different 9/1/2, three-horizon configuration and does not inherit either evaluation's scores. The published random-month notebook and its archive are preserved unchanged.

## Imported T4 follow-up experiment

The current forward run is `t4-forward-2025-20261210T220051395437Z`. The supplied executed notebook records all 36 code cells as executed, no saved error outputs, and T4 CUDA/FP16 neural training plus OpenCL LightGBM. Its file hash and the uploaded ZIP hash are recorded in `data/evaluations/forward-2025/source-review.json`. The supplied executed notebook is committed as a runnable copy at `notebooks/NYC_Taxi_T4_Forward_Holiday_Validation.ipynb`, with its exact complete original preserved in a lossless archive under `notebooks/original/`. All code, execution counts, training logs and result tables are retained in the runnable copy; large display outputs are in the archive. Model weights were not supplied and are not installed by this update.

The random-month results are unchanged. Within the new forward holdout, the validation-selected OD + correlation residual GNN reduces all-cell MAE by 3.33%, 4.98%, 3.38%, 2.02% and 0.0026% versus the graph-free seasonal residual control at 1/3/6/12/24 hours. The 24-hour paired interval includes zero; its RMSE is higher and holiday MAE is 7.66% higher. Widths now both equal 64, but parameter counts are 83,673 versus 75,481 (+10.85%). Warm CPU median inference is 29.64 versus 9.62 ms. These are modest gains with additional cost, not evidence of universal GNN superiority. Spatial LightGBM has lower mean test MAE across horizons, while the selected GNN has lower measured fitting and warm CPU inference time than that LightGBM model bank.

The supplied packaging cell uses `graph_validation.csv` and omits `training_manifest.json`. The importer accepts this exact seven-file layout only with `--allow-table-only`. It verifies the seven attachment hashes, CSV/JSON values, all models/horizons, common scoring masks and validation-based selection, and labels the result **tables-only**. It does not manufacture checkpoint hashes or treat declared hashes of unbundled parquet/graph files as verified bytes. The website adds the methodological limitations even though the supplied JSON contains only one limitation sentence.

For this supplied layout:

```bash
npm run research:import -- --allow-table-only /absolute/path/to/unzipped/website-run.json
python scripts/review-completed-forward.py /path/to/executed.ipynb /path/to/forward-website-results.zip
npm run research:check
```

The standard eight-file exporter with a checkpoint manifest remains supported without that flag. A supplied checkpoint manifest can link declared checkpoint hashes; it still does not independently reproduce training or verify the retained weights on another machine.

The T4 baseline uses sparse one-hot zone identities to keep all 263 zones while avoiding the large-category GPU path. This differs from the earlier LightGBM categorical feature representation. Numeric `max_bin=255`, 127 leaves, a 1,500-round cap and validation stopping remain recorded. Across-notebook accuracy differences therefore cannot be attributed solely to the split or GPU hardware. Warm CPU inference excludes model loading, feature preparation and network time; tail timing variability is visible in the p95 measurements.

## 1. Train in Google Colab

Use **Research → Follow-up validation → Open chronological notebook in Colab** to open the supplied runnable notebook. Select a T4 GPU runtime, then **Runtime → Run all**, and mount the same Google Drive account used for the project. Saved results show the completed source run; rerunning starts its training pipeline. The importer validates result bundles independently of whether a source template is present locally.

To recover every original figure and interactive output before opening the file, run:

```bash
python scripts/check-forward-notebook.py --restore full-forward-notebook.ipynb
```

This validates and decompresses the exact original upload without executing notebook code. It will not overwrite an existing output file. The supplied notebook and compressed archive have SHA-256 and code hashes recorded in `data/forward-notebook-source.json`.

The separately generated canonical template remains absent from main. To recreate that different source template locally, run `python scripts/create-forward-notebook.py`; it does not replace the supplied executed file.

The notebook downloads the real 2025 TLC data, prepares demand and calendar/weather features, and rebuilds learned graphs from January–August only. It validates on September–October and tests on November–December. All 18 model families are retained at 1/3/6/12/24 hours. Residual models use width 64; graph projections still add parameters. The selected GNN is chosen using mean validation MAE, not the best test score.

Every model is evaluated on the same eligible origins and target masks. The full 168-hour history and 24-hour target span stay inside one contiguous split. This omits a warm-up week at the start of each split and can remove early-month holidays from scoring, even when the calendar lists them. The exported coverage table counts those usable targets explicitly. The published random-month study instead keeps each window inside one calendar month, another reason cross-protocol scores are not a controlled before/after comparison.

The full run can take several hours and requires space in Drive. A fresh timestamped directory under `MyDrive/cs668/forward_holiday_seed42/` prevents reuse of a random-month checkpoint. If a session disconnects, recover the live runtime or rerun the notebook in order; do not skip missing models or copy results from another run. Save the executed notebook alongside its run directory.

The final cell downloads `forward-website-results.zip`, containing:

- `website-run.json`: structured, full-precision validation/test metrics and provenance;
- `benchmark.csv`: all 18 models, five horizons and available evaluation subsets;
- holiday coverage and calendar tables, graph audits, paired seven-day block intervals and measured model costs;
- `training_manifest.json`: split, horizon and checkpoint hashes.

Only the small research evidence package belongs in the metrics importer. Keep model checkpoints, parquet data and complete predictions in Drive for reproducibility. The supplied executed source is versioned separately with its original archive. No token or password is needed to export the bundle, and the notebook does not push to GitHub automatically.

Keep generated source templates separate from executed notebooks. CI generates a disposable template to check its embedded helpers. Link your retained executed copy in the results PR instead.

## 2. Import the completed bundle into your repository

Unzip the downloaded package. Keep all files together; the importer verifies their hashes. In a terminal:

```bash
git clone https://github.com/Minnu27/Spatiotemporal-Urban-Mobility-Forecasting-Using-Graph-Neural-Networks.git
cd Spatiotemporal-Urban-Mobility-Forecasting-Using-Graph-Neural-Networks
git switch -c research/import-forward-results
ONNXRUNTIME_NODE_INSTALL=skip npm ci
npm run research:import -- /absolute/path/to/unzipped/website-run.json
npm run research:check
python scripts/sync-research.py --check
npm run typecheck
npm test
npm run build
```

In Windows PowerShell, use `$env:ONNXRUNTIME_NODE_INSTALL="skip"` followed by `npm ci`, and quote any path containing spaces. If the repository is already cloned, pull the latest `main` before creating your branch.

The importer cross-checks the CSV values against JSON as well as file hashes. It rejects missing models/horizons, nonfinite or negative metrics, duplicate records, incompatible splits, inconsistent holiday counts, different scoring masks across models, GNN selection that contradicts validation MAE, and changed evidence attachments. It copies only allowlisted tables. It does not execute notebook code, change the original benchmark, upload data to another service or replace serving weights. Supplied exports are not independently reproduced training results; retain the executed notebook for review.

Generated changes are limited to:

```text
data/evaluations/forward-2025/
data/forward-evaluation.json
public/research/forward-2025.json
```

Review those files and the holiday/cost tables. Then:

```bash
git add data/evaluations/forward-2025 data/forward-evaluation.json public/research/forward-2025.json
git commit -m "Import completed forward and holiday evaluation"
git push -u origin research/import-forward-results
```

Open a pull request to `main`. Link your executed notebook or its retained research location in the PR description, identify the run ID, and summarize any worse results as well as improvements. Wait for **Verify dashboard** and Vercel checks. Merge after review; the linked Vercel project deploys the updated research evidence. No new API keys or database migration are required.

## 3. Check the website

In Research → Follow-up validation, the random-month view keeps its original source and scores. The forward view changes from **Awaiting trained results** to the imported run ID and shows all models, horizon/subset selectors, holiday/non-holiday errors, actual scored holiday coverage, uncertainty intervals, parameter counts and measured costs. The assistant receives each experiment as separately labeled evidence. A download exposes the imported forward JSON.

Compare results within each protocol against its own graph-free control. Different test months, preprocessing fits and original residual widths prevent interpreting the cross-notebook difference as a controlled before/after improvement. An interval spanning zero does not establish consistent graph benefit. CPU inference measurements exclude model loading, feature construction and network latency; training hardware may differ.

## 4. Treat serving as a separate decision

The website does not average predictions from the notebooks. Its forecast API continues to run one existing ONNX export. To replace it, export the chosen new checkpoint with its exact graph/node order, preprocessing, context features, calendar definitions and horizon mapping; verify PyTorch/ONNX parity on untouched examples; then test the server input/output contract before deployment. Matching architecture names is insufficient.

Historical forward results still do not establish accuracy for the application's historical-profile-plus-weather inputs on current dates. Keep **Current-date demand estimate** labels until that serving pipeline has been evaluated against observed demand. Neither notebook imports nor a successful deployment resolve missing current pickup observations.
