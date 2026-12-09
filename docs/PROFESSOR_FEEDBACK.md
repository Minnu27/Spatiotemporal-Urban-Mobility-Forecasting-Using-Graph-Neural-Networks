# Response to the professor's forecasting feedback

Reviewed against repository baseline `8dff847def101d3b2ad84d3fdd2216419e1774fe`.
This is a review of the notebook, saved results, training utilities and application code. The final
submitted research manuscript is not present in this repository; the prose below is proposed text
for its limitations/discussion sections.

## Findings and changes

| Feedback | Finding | Change |
| --- | --- | --- |
| Nonchronological partitioning | Training Jan/Mar/Apr/Jun/Jul/Aug/Oct/Dec; validation May/Nov; test Feb/Sep. Learned seasonal, OD and correlation information can come from dates later than test. Month-contained samples do not resolve this. | Preserve those scores as a historical held-out-month benchmark. Add a separate chronological notebook with Jan–Aug train, Sep–Oct validation, Nov–Dec test; assertions enforce ordering before training. |
| Small gain over seasonal residual | The validation-selected graph model reduces all-zone MAE by only 0.022–0.099 pickups per zone-hour (0.61–2.91%). At 24h its RMSE is worse than the seasonal residual control. | Add explicit absolute/relative comparisons to Research, the generated research data and chat evidence. |
| Model complexity | Original no-graph residual has hidden width 48; selected OD + correlation residual has width 64. The existing comparison changes both capacity and graph support. | Add a width-64 no-graph residual control using the same 168h history, features, residual loss and fit settings. Graph projections still add parameters; compare parameter counts rather than claiming exact parameter matching. |
| Computational efficiency | A demo's single latency measurement cannot establish an accuracy/cost tradeoff across models. | New run records all neural models' trainable parameters, fit time including validation/checkpointing, epochs, warm median/p95 inference latency and process CUDA allocation peaks. Hardware, precision, thread count and actual history length accompany each row. |
| Evaluation versus deployment | Saved metrics use observed historical TLC histories with gap/DST preprocessing. Default website inputs repeat a historical weekly profile at current dates and add recent weather; there is no current observed pickup feed. Export architecture matches do not establish identical evaluated weights. | Make the distinction prominent in Research and chat evidence. Future exports write a manifest linking hashes for checkpoint, ONNX, results, protocol, graphs, preprocessing, context and metadata. Current deployed weights and accuracy remain unchanged. |

## Exact comparison from saved results

All valid test zone-hours. Positive reduction means lower selected-GNN MAE.
These are arithmetic differences of three-decimal saved scores, not a new training run or a
statistical significance result.

| Horizon | Seasonal residual MAE | Selected GNN MAE | Absolute MAE reduction | Relative MAE reduction |
| --- | ---: | ---: | ---: | ---: |
| 1h | 3.400 | 3.301 | 0.099 | 2.91% |
| 3h | 3.515 | 3.466 | 0.049 | 1.39% |
| 6h | 3.584 | 3.518 | 0.066 | 1.84% |
| 12h | 3.658 | 3.593 | 0.065 | 1.78% |
| 24h | 3.612 | 3.590 | 0.022 | 0.61% |

At 24h, RMSE is **11.185 for the selected GNN versus 11.080 for the seasonal residual**.
Report the metric-specific tradeoff; avoid describing the GNN as universally superior. The
distance + OD graph model also has lower all-zone MAE at 12h and 24h than the selected model.

## Run the follow-up in Colab

The requested random whole-month alternative is
`notebooks/Random_Month_Forecasting_Professor_Revision.ipynb`.
It uses seed 42 and 8/2/2 disjoint months, retains the stronger controls and cost reporting,
and explicitly preserves the nonchronological limitation. Generate it with
`python scripts/build-random-month-notebook.py` (`--check` verifies the saved copy).
It does not resolve the need for a forward evaluation. Its results and checkpoints use a separate
output directory from the original run and the chronological follow-up.

Open `notebooks/Chronological_Forecasting_Professor_Revision.ipynb` in a fresh GPU runtime and run
all cells in order using the original 2025 TLC files. All twelve months remain represented, with
their assignment ordered in time. It uses a separate Drive output directory to prevent random-month
checkpoints or scores from being reused. Outputs and execution state are cleared: **no new
chronological accuracy or timing results have been produced by this code revision**.

The first seven days of each month are reserved for history and the final 24h for targets, preserving
the original eligibility rule. This conservative design discards some boundary-adjacent samples.
Later test forecasts may use earlier test observations as history, as they would become available
in an hourly rolling forecast; weights and transforms stay frozen. It does not predict the entire
November–December block from an October-only history.

Seasonal profiles, gap-filling profiles, weather transforms and OD/correlation graphs are rebuilt
from training months. The same target origins and masks apply to comparisons. Model/checkpoint
selection uses mean validation MAE across the five horizons; test results are for final reporting.
The revised downstream analysis follows the validation choice, and the missing model-construction
helper in the original demo/export path is supplied. Duplicate paper table rows are removed.

After training, retain these files from the run's output directory:

- `model_results.csv`, `month_split.csv`, `evaluation_protocol.json`
- `marginal_graph_gain.csv`, `computational_efficiency.csv`, `accuracy_complexity_tradeoff.csv`
- Checkpoints, graphs and all preprocessing files
- Exported `model/evaluation-provenance.json` after ONNX parity succeeds

Latency uses one real validation origin per call across all zones and five reported horizons,
with 10 warmups and 50 measurements. CUDA work is synchronized before and after timing.
It covers warm forward inference and count conversion; it excludes loading, input construction,
network calls and application overhead. CUDA peaks include resident tensors and other live models,
so they are process-level allocation observations, not isolated model memory. CPU memory is
unmeasured. Latency and memory results are not Vercel service benchmarks.

A single chronological fold is a useful correction, not sufficient evidence across future years.
Repeat complete runs for multiple training seeds and additional forward folds before claiming
robustness. Report uncertainty using paired errors with temporal dependence accounted for, such as
time-block resampling; aggregate rounded MAEs cannot supply confidence intervals. Retain identical
folds, masks, history and tuning budgets across models. Archived weather and local-clock DST
handling remain limitations. Assess the application separately using its actual profile-based
inputs and ground truth collected for those dates.

Do not substitute new scores into the archived research snapshot or replace deployed weights until
the follow-up has executed, been reviewed, and been integrated with matching preprocessing. The
existing `ml/mobility/train.py` utility already uses chronological boundaries, but it is a different
GRU/GCN/WaveNet pipeline and does not reproduce the paper's selected residual architecture.

## Proposed paper wording

**Evaluation limitation.** Our original experiment assigned whole calendar months to partitions
without preserving temporal order. Although each input/target window remained in one month and
fitted preprocessing used only the assigned training months, those months included dates later
than validation and test. Learned seasonal profiles and spatial relationships could therefore
reflect later-year information. This is a major limitation for a forecasting claim: the results
measure held-out-month generalization within 2025 and do not establish performance when predicting
unseen future demand. The protocol may produce optimistic prospective error estimates, but the
size and direction of that bias have not been measured. Forward temporal testing is required.

**Incremental benefit and complexity.** Against the stronger graph-free seasonal residual model,
the selected GNN reduced all-zone MAE by approximately 0.61–2.91% across the five horizons. These
gains are small in absolute terms and do not extend to every metric: at 24h the selected GNN's
RMSE was higher. Because the selected graph model and original residual control also differ in
hidden width, these results do not isolate the effect of graph message passing. Any deployment
benefit must be weighed against model capacity, graph construction, training time, memory and
inference latency. A control with the same hidden width and repeated chronological evaluations
are needed to assess whether the added complexity is justified.

**Application boundary.** The evaluated model received historical observed pickup histories with
the stated preprocessing and masks. The deployed application's default current-date estimates
instead use a historical weekly pickup profile and recent weather, without current observed
pickups. The historical benchmark therefore does not validate the application's current-date
estimates, disruption exposure or fare calculations. ONNX numerical parity is an export check,
and matching architecture settings alone do not establish that the evaluated and deployed weights
are identical.

## Validation and references

```bash
python scripts/build-chronological-notebook.py --check
python scripts/sync-research.py --check
python -m unittest discover -s tests -p 'test_*.py'
npm test
npm run typecheck
npm run build
```

Protocol rationale: [scikit-learn TimeSeriesSplit](https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.TimeSeriesSplit.html).
Timing practice: [PyTorch benchmarking tutorial](https://docs.pytorch.org/tutorials/recipes/recipes/benchmark.html).
