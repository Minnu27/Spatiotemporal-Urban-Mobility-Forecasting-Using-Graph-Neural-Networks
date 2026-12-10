# Run the companion Colab and publish both evaluations

The website uses two separate sources of research evidence. Colab performs training; Vercel reads checked-in result exports. Opening or uploading a notebook alone does not execute training or update website scores.

| Source | Purpose | Current status |
| --- | --- | --- |
| Root `Spatiotemporal_Urban_Mobility_Forecasting_System_using_Graph_Neural_Networks_(GNNs).ipynb` | Published random-month study, with February/September 2025 test months | Saved 18-model, five-horizon benchmark imported through `scripts/sync-research.py` |
| `notebooks/Spatiotemporal_Urban_Mobility_GNNs_Forward_Holiday_Validation.ipynb` | Companion with earlier training and November/December test months, holiday coverage and cost analysis | Code supplied; train and import its completed evidence bundle |

The existing `Random_Months_Enhanced` template remains available separately. It is a different 9/1/2, three-horizon configuration and does not inherit either evaluation's scores. The published random-month notebook and its archive are preserved unchanged.

## 1. Train in Google Colab

Open the companion using the **Open companion in Colab** link under Research → Two notebook evaluations → Forward companion. Select a GPU runtime, then **Runtime → Run all**. Mount the same Google Drive account you used for the project.

The notebook downloads the real 2025 TLC data, prepares demand and calendar/weather features, and rebuilds learned graphs from January–August only. It validates on September–October and tests on November–December. All 18 model families are retained at 1/3/6/12/24 hours. Residual models use width 64; graph projections still add parameters. The selected GNN is chosen using mean validation MAE, not the best test score.

Every model is evaluated on the same eligible origins and target masks. The full 168-hour history and 24-hour target span stay inside one contiguous split. This omits a warm-up week at the start of each split and can remove early-month holidays from scoring, even when the calendar lists them. The exported coverage table counts those usable targets explicitly. The published random-month study instead keeps each window inside one calendar month, another reason cross-protocol scores are not a controlled before/after comparison.

The full run can take several hours and requires space in Drive. A fresh timestamped directory under `MyDrive/cs668/forward_holiday_seed42/` prevents reuse of a random-month checkpoint. If a session disconnects, recover the live runtime or rerun the notebook in order; do not skip missing models or copy results from another run. Save the executed notebook alongside its run directory.

The final cell downloads `forward-website-results.zip`, containing:

- `website-run.json`: structured, full-precision validation/test metrics and provenance;
- `benchmark.csv`: all 18 models, five horizons and available evaluation subsets;
- holiday coverage and calendar tables, graph audits, paired seven-day block intervals and measured model costs;
- `training_manifest.json`: split, horizon and checkpoint hashes.

Only the small research evidence package belongs in this import. Keep model checkpoints, parquet data, complete predictions and the executed notebook in Drive for reproducibility. No token or password is needed to export the bundle, and the notebook does not push to GitHub automatically.

Keep the checked-in companion as a source template; do not overwrite it with an executed notebook. CI regenerates that template to check its embedded helpers. Link your retained executed copy in the results PR instead.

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

The importer rejects missing models/horizons, nonfinite or negative metrics, duplicate records, incompatible splits, inconsistent holiday counts, different scoring masks across models, GNN selection that contradicts validation MAE, and changed evidence attachments. It copies only allowlisted tables. It does not execute notebook code, change the original benchmark, upload data to another service or replace serving weights. Supplied exports are not independently reproduced training results; retain the executed notebook for review.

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

In Research → Two notebook evaluations, the random-month view keeps its original source and scores. The forward view changes from **Awaiting trained results** to the imported run ID and shows all models, horizon/subset selectors, holiday/non-holiday errors, actual scored holiday coverage, uncertainty intervals, parameter counts and measured costs. The assistant receives each experiment as separately labeled evidence. A download exposes the imported forward JSON.

Compare results within each protocol against its own graph-free control. Different test months, preprocessing fits and original residual widths prevent interpreting the cross-notebook difference as a controlled before/after improvement. An interval spanning zero does not establish consistent graph benefit. CPU inference measurements exclude model loading, feature construction and network latency; training hardware may differ.

## 4. Treat serving as a separate decision

The website does not average predictions from the notebooks. Its forecast API continues to run one existing ONNX export. To replace it, export the chosen new checkpoint with its exact graph/node order, preprocessing, context features, calendar definitions and horizon mapping; verify PyTorch/ONNX parity on untouched examples; then test the server input/output contract before deployment. Matching architecture names is insufficient.

Historical forward results still do not establish accuracy for the application's historical-profile-plus-weather inputs on current dates. Keep **Current-date demand estimate** labels until that serving pipeline has been evaluated against observed demand. Neither notebook imports nor a successful deployment resolve missing current pickup observations.
