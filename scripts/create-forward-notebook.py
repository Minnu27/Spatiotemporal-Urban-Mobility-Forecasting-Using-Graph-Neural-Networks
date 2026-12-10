"""Build the companion notebook while retaining the original experiment unchanged."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT/'notebooks/Spatiotemporal_Urban_Mobility_GNNs_Random_Months_Enhanced.ipynb'
TARGET = ROOT/'notebooks/Spatiotemporal_Urban_Mobility_GNNs_Forward_Holiday_Validation.ipynb'
n = json.loads(SOURCE.read_text())
n['cells'] = n['cells'][:45]
cells = n['cells']
def source(i): return ''.join(cells[i]['source'])
def write(i, text): cells[i]['source'] = text.splitlines(keepends=True)
def replace(i, before, after):
    if source(i).count(before) != 1: raise ValueError(f'Cell {i}: missing unique replacement: {before[:50]}')
    write(i, source(i).replace(before, after, 1))

write(0, '''# Companion evaluation: future periods and holiday coverage

Keep the published random-month notebook as the main seasonal-generalization study.
This companion asks a separate question: how do the same model families perform on later months?
We train on January–August 2025, select on September–October, and test on November–December.
No results are included in this template. Run every cell in order on the real TLC data.

All 18 original model families remain, with 1/3/6/12/24-hour results. The residual graph models
and graph-free residual control share width 64; parameter counts still differ and are reported.
Holiday coverage, holiday/non-holiday errors, graph audits, training cost and paired seven-day
block intervals are exported with the benchmark. A single year cannot put an independent
Christmas or Thanksgiving occurrence into every split.

Choose a GPU runtime. The full-year downloads and repeated-seed training can take several hours.
The final cell downloads `forward-website-results.zip`. Import that small evidence bundle into
GitHub using `npm run research:import -- /path/to/website-run.json`, then follow the repository's
`docs/TWO_NOTEBOOKS.md`. Keep checkpoints and the executed notebook in Drive. Research import
does not change the website's serving model or establish current-date accuracy.
''')
write(1, '%pip -q install "pandas>=2.2,<3" "numpy>=1.26,<3" pyarrow holidays lightgbm geopandas mapclassify scipy statsmodels folium ipywidgets tabulate\n'+source(1))
notes = {4:'Use the printed January summary to inspect the raw records before cleaning.',
 6:'The lookup defines geographic zone IDs; preserve that order in demand matrices and graphs.',
 10:'The duration report separates suspect records from valid pickups; demand is a pickup-count target.',
 12:'A zero-duration trip can still represent a pickup. Keep valid pickups unless the record meets the explicit phantom rules below.',
 13:'The following totals are computed from this run. No saved numerical findings are carried over from the random-month experiment.',
 15:'Validate the hourly matrix and zone IDs before fitting any model.',
 17:'Inspect missing clock labels before making the documented DST adjustments.',
 20:'The spring gap is filled causally from the prior hour. The repeated fall hour is adjusted, and both DST target hours are excluded from scoring.'}
for i,text in notes.items(): write(i,text+'\n')
text = source(18)
start, end = text.index('# Keep the same number'), text.index('month_to_split =')
text = text[:start]+'''# Declare the forward split before fitting profiles, weather scaling or graphs.
SPLIT_SEED = 42
month_groups = {"train": list(range(1, 9)), "val": [9, 10], "test": [11, 12]}
assert max(month_groups["train"]) < min(month_groups["val"])
assert max(month_groups["val"]) < min(month_groups["test"])
'''+text[end:]
text = text.replace('print(f"2025 month split (seed {SPLIT_SEED})")','print("2025 forward evaluation: earlier training, later validation and test")')
text = text.replace('SAVE = f"/content/drive/MyDrive/cs668/random_months_enhanced_9_1_2_seed{SPLIT_SEED}/"',
'''from datetime import datetime, timezone
RUN_ID = datetime.now(timezone.utc).strftime("forward-2025-%Y%m%dT%H%M%S%fZ")
SAVE = f"/content/drive/MyDrive/cs668/forward_holiday_seed{SPLIT_SEED}/{RUN_ID}/"''')
write(18,text)
replace(30, '''weather = (weather.drop_duplicates("time").set_index("time")
           .reindex(final_demand_matrix.index).interpolate(limit_direction="both"))''', '''def align_weather(observed, target_index):
    # Short gaps can use earlier weather; future hours must not fill an input.
    aligned = observed.drop_duplicates("time").set_index("time").sort_index().reindex(target_index)
    aligned = aligned.ffill(limit=3)
    if aligned.isna().any().any() or not np.isfinite(aligned.to_numpy()).all():
        raise ValueError("Weather has a missing beginning or a gap longer than three hours")
    return aligned

weather = align_weather(weather, final_demand_matrix.index)''')
write(34, 'import time, json\ngraph_started = time.perf_counter()\n'+source(34))
replace(34, 't["PULocationID"].isin(zone_ids) & t["DOLocationID"].isin(zone_ids))',
    '(t["tpep_dropoff_datetime"] < end) &\n         t["PULocationID"].isin(zone_ids) & t["DOLocationID"].isin(zone_ids))')
replace(34, '# ---------- Visualize each graph on the map ----------', '''# Record graph fitting separately from neural training and inference.
with open(SAVE + "graph_build.json", "w") as handle:
    json.dump({"seconds": time.perf_counter()-graph_started,
               "scope": "Distance, OD and correlation fitting and audits; excludes earlier geometry/contiguity preparation and plotting."}, handle)

# ---------- Visualize each graph on the map ----------''')
replace(36,'H = 6                # maximum forecast horizon (hours)','H = 24               # maximum forecast horizon (hours)')
replace(36,'EVAL_H = [1, 3, 6]   # horizons reported','EVAL_H = [1, 3, 6, 12, 24]   # horizons reported')
replace(36,'"events": valid & event_flags[tgt]}','''"events": valid & event_flags[tgt],
                   "holiday": valid & context["is_holiday"].to_numpy(dtype=bool)[tgt, None],
                   "non_holiday": valid & ~context["is_holiday"].to_numpy(dtype=bool)[tgt, None]}''')
replace(36,'Random Whole-Month Train / Validation / Test Split','Forward Train / Validation / Test Split')
replace(36,'print("\\nSPLIT AND EVALUATION FRAMEWORK READY!")','''assert idx[train_o + H].max() < idx[val_o + 1].min()
assert idx[val_o + H].max() < idx[test_o + 1].min()
print("\\nFORWARD SPLIT AND EVALUATION FRAMEWORK READY!")''')

# Embed the helpers so the downloaded Colab file has no repository-runtime dependency.
helpers = (ROOT/'ml/notebook_evidence.py').read_text()
write(43, helpers+'''
# Count usable holiday targets; calendar dates alone do not show evaluation coverage.
coverage, holiday_calendar = holiday_tables(idx, counts, eval_exclude,
    context["is_holiday"].to_numpy(), hour_split,
    {"train": train_o, "val": val_o, "test": test_o}, EVAL_H, us_hol)
coverage.to_csv(SAVE+"holiday_coverage.csv", index=False)
holiday_calendar.to_csv(SAVE+"holiday_calendar.csv", index=False)
display(coverage)
display(holiday_calendar)

uncertainty_rows = []
for h in EVAL_H:
    audit = paired_week_bootstrap(idx[test_o+h], test_o, test_pred(best_gnn,h),
        test_pred(residual_control,h), counts[test_o+h], eval_exclude[test_o+h])
    uncertainty_rows.append(dict(horizon=h, selectedGnn=best_gnn, control=residual_control, **audit))
pd.DataFrame(uncertainty_rows).to_csv(SAVE+"holiday_residual_uncertainty.csv", index=False)
display(pd.DataFrame(uncertainty_rows))
display(show("test", "holiday"))
display(show("test", "non_holiday"))
print("An interval spanning zero does not establish a consistent positive graph gain.")
''')
write(44, source(44).replace('Do not claim superiority where accuracy or cost is worse, or treat random-month scores as future-date accuracy.',
    'Report losses as well as gains. This historical forward holdout does not establish current-date application accuracy.'))
cells.append(dict(cell_type='code',execution_count=None,metadata={},outputs=[],source=('''# Export the completed run for the website. Checkpoints stay in Drive.
website_run = export_forward_run(globals(), "'''+str(TARGET.relative_to(ROOT))+'''")
print("Saved:", website_run)
print("Keep this executed notebook and the full run directory with your research records.")
from google.colab import files
files.download(str(website_run.parent / "forward-website-results.zip"))
''').splitlines(keepends=True)))
for c in cells:
    if c['cell_type']=='code': c['execution_count']=None; c['outputs']=[]
    c['metadata']={}
n['metadata']={'kernelspec':{'display_name':'Python 3','language':'python','name':'python3'},
    'language_info':{'name':'python'},'colab':{'name':TARGET.name},'accelerator':'GPU'}
TARGET.write_text(json.dumps(n,indent=1,ensure_ascii=False)+'\n')
print(TARGET)
