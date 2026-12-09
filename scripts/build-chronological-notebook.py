"""Build a fresh, output-free follow-up experiment; never rewrite the saved benchmark."""
import argparse
import copy
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT / 'notebooks/Chronological_Forecasting_Professor_Revision.ipynb'


def replace_once(text, before, after):
    if text.count(before) != 1:
        raise ValueError(f'Expected one source anchor: {before[:100]}')
    return text.replace(before, after, 1)


SPLIT_CODE = '''from google.colab import drive
drive.mount('/content/drive')
# Declare the forward evaluation BEFORE fitting gap profiles, weather scaling or graphs.
SPLIT_SEED = 42
month_groups = {
    "train": list(range(1, 9)),       # January-August 2025
    "val": [9, 10],                # September-October 2025
    "test": [11, 12],              # November-December 2025
}
assert max(month_groups["train"]) < min(month_groups["val"])
assert max(month_groups["val"]) < min(month_groups["test"])
month_to_split = {m: name for name, months in month_groups.items() for m in months}
split_names = {
    name: ", ".join(pd.Timestamp(2025, m, 1).strftime("%b") for m in months)
    for name, months in month_groups.items()
}
split_description = " · ".join(f"{name}: {months}" for name, months in split_names.items())
print("Chronological 2025 evaluation |", split_description)

def split_for_index(times):
    return times.month.map(month_to_split).to_numpy()

def shade_month_splits(ax, alpha=0.12):
    colors = {"train": "tab:blue", "val": "tab:orange", "test": "tab:green"}
    for name, months in month_groups.items():
        for j, m in enumerate(months):
            start = pd.Timestamp(2025, m, 1)
            ax.axvspan(start, start + pd.offsets.MonthBegin(), color=colors[name],
                       alpha=alpha, label=f"{name}: {split_names[name]}" if j == 0 else None)

# Separate output directory prevents accidental reuse of random-month checkpoints.
SAVE = f"/content/drive/MyDrive/cs668/chronological_five_horizons_seed{SPLIT_SEED}/"
import os
os.makedirs(SAVE, exist_ok=True)
updated_demand_matrix.rename(columns=str).to_parquet(SAVE + "demand_2025.parquet")
'''

EFFICIENCY_CODE = '''
def sync_device():
    if device.type == "cuda":
        torch.cuda.synchronize(device)

@torch.inference_mode()
def record_efficiency(model, name, hist, training_seconds, train_peak):
    # One complete forecast origin across all zones; input preparation is outside timing.
    # Reuse real validation windows, never fabricated or test-selected inputs.
    model.eval()
    offsets = window_offsets(model)
    windows = [get_batch(torch.as_tensor([o], device=device), offsets)[:2]
               for o in val_o[:8]]
    def invoke(i):
        xd, xc = windows[i % len(windows)]
        out = neural_forward(model, xd, xc).index_select(1, eval_steps_t).float()
        return torch.expm1(out * sd_t + mu_t).clamp_min(0)
    for i in range(10):
        invoke(i)
    sync_device()
    if device.type == "cuda":
        torch.cuda.reset_peak_memory_stats(device)
    elapsed = []
    for i in range(50):
        sync_device()
        started = time.perf_counter()
        prediction = invoke(i)
        sync_device()
        elapsed.append((time.perf_counter() - started) * 1000)
        if not torch.isfinite(prediction).all():
            raise FloatingPointError("Nonfinite performance-probe prediction")
    inference_peak = (torch.cuda.max_memory_allocated(device) / 2**20
                      if device.type == "cuda" else None)
    path = Path(SAVE) / "computational_efficiency.csv"
    record = dict(model=name, trainable_parameters=sum(p.numel() for p in model.parameters() if p.requires_grad),
                  training_seconds_including_validation_and_checkpoint=training_seconds,
                  epochs_run=len(hist), best_epoch=int(hist.loc[hist.val_loss.idxmin(), "epoch"]),
                  train_peak_allocated_cuda_mib=train_peak,
                  inference_peak_allocated_cuda_mib=inference_peak,
                  median_inference_ms=float(np.median(elapsed)), p95_inference_ms=float(np.percentile(elapsed, 95)),
                  input_hours=len(offsets), batch_size=1, zones=N, horizons="1/3/6/12/24",
                  warmup_runs=10, timed_runs=50, device=str(device),
                  hardware=torch.cuda.get_device_name(device) if device.type == "cuda" else platform.processor(),
                  torch_version=torch.__version__, threads=torch.get_num_threads(),
                  precision=str(amp_dtype) if amp_enabled else "float32",
                  timing_scope="warm neural forward + count conversion; excludes loading, input construction, network",
                  memory_scope="process CUDA allocated peak including resident tensors/models; CPU missing")
    previous = pd.read_csv(path) if path.exists() else pd.DataFrame()
    if len(previous):
        previous = previous[previous.model != name]
    pd.concat([previous, pd.DataFrame([record])], ignore_index=True).to_csv(path, index=False)

'''

REPORT_CODE = '''

# Professor revision: show the marginal gain over a strong graph-free model.
control_names = ["Seasonal residual (no graph)", "Seasonal residual (no graph, hidden=64)"]
marginal = []
for graph_name in dict.fromkeys([best_gnn, "Residual Graph (OD + correlation)", "Residual Graph (distance + OD)"]):
    for control in control_names:
        for h in PAPER_HORIZONS:
            graph_mae, control_mae = mae[(graph_name, h)], mae[(control, h)]
            marginal.append(dict(graph_model=graph_name, control=control, horizon=h,
                                 gnn_mae=graph_mae, control_mae=control_mae,
                                 absolute_mae_reduction=control_mae - graph_mae,
                                 relative_mae_reduction_percent=100 * (1 - graph_mae / control_mae)))
marginal = pd.DataFrame(marginal)
print("MARGINAL GRAPH GAIN: positive = lower MAE than seasonal residual control")
display(marginal.round(4))
marginal.to_csv(SAVE + "marginal_graph_gain.csv", index=False)
cost = pd.read_csv(SAVE + "computational_efficiency.csv")
mean_mae = test_all.groupby("model").MAE.mean().rename("mean_test_mae_across_horizons")
cost = cost.merge(mean_mae, left_on="model", right_index=True, how="left")
cost.to_csv(SAVE + "accuracy_complexity_tradeoff.csv", index=False)
display(cost)
print("Interpretation: compare MAE reductions with parameter count, fit time and warm latency.")
print("The hidden=64 no-graph control matches the OD + correlation residual candidate's width, history,")
print("loss and training settings; graph support still changes projection parameter count.")
print("These are historical forward-period results with sequential observed test histories,")
print("not a single forecast of the entire two-month test block and not current-date accuracy.")
print("Repeat the complete run for additional training seeds and forward folds before claiming robustness.")
'''


def build():
    manifest = json.loads((ROOT / 'data/notebook-source.json').read_text())
    raw = (ROOT / manifest['notebookPath']).read_bytes()
    if hashlib.sha256(raw).hexdigest() != manifest['notebookSha256']:
        raise ValueError('Source benchmark changed; review anchors before generating a revision.')
    notebook = copy.deepcopy(json.loads(raw))
    cells = notebook['cells']

    def set_source(index, value):
        cells[index]['source'] = value.splitlines(keepends=True)

    def src(index):
        return ''.join(cells[index]['source'])

    set_source(0, '''# Chronological forecasting follow-up — professor revision

**Status: unexecuted. No new accuracy or efficiency results are claimed.**

The original saved benchmark remains unchanged in the repository root. It randomly assigns months,
including training dates later than test dates. It measures within-year held-out-month generalization
and cannot establish future-demand performance. Its learned seasonal profiles and OD/correlation
graphs can contain later-year information even though individual windows stay inside each month.

This follow-up uses **Jan–Aug train / Sep–Oct validation / Nov–Dec test (2025)** and all original TLC
months. Run all cells in a fresh Colab GPU session. Preprocessing and learned graphs are refitted on
training months. Each 168h history + 24h target span still stays within one month for comparability.
All models use the same eligible origins and scoring masks. Rolling test origins use observations
available up to each origin; earlier test observations may enter later test histories without refitting.

The test period is for final reporting, never tuning. Changing the test dates after seeing its errors
requires a new untouched test period. This single fold cannot prove generalization across years.
The local-clock/DST exclusions, training-profile imputations and archived weather remain limitations.

Added: a width-64 graph-free seasonal residual control; parameters, training time, warm median/p95
inference time and CUDA allocation peaks; absolute/relative MAE gains; and hashed export provenance.
Compare the graph against the seasonal residual controls before claiming graph-specific benefits.

The Vercel app's default current-date estimates use a historical weekly pickup profile plus recent
weather, with no observed current pickups. This notebook's observed-history test scores do not
measure that input regime, disruption scores or taxi fares. New exports require separate integration
and evaluation; this notebook does not replace the application's currently deployed weights.
''')
    set_source(18, SPLIT_CODE)
    set_source(1, 'from IPython.display import display\n' + src(1))
    code = src(36)
    anchor = 'train_o, val_o, test_o = (origins[hour_split[origins] == name] for name in month_groups)'
    code = replace_once(code, anchor, anchor + '''
# No fitted model, scaler, seasonal profile or learned graph sees later split months.
assert idx[train_mask].max() < idx[hour_split == "val"].min()
assert idx[hour_split == "val"].max() < idx[test_mask].min()
assert (train_o + H).max() < (val_o - MIN_HISTORY + 1).min()
assert (val_o + H).max() < (test_o - MIN_HISTORY + 1).min()
''')
    code = code.replace('Seeded Whole-Month Train / Validation / Test Split', 'Chronological Train / Validation / Test Split')
    code += '''
import json
from pathlib import Path
protocol = dict(status="chronological_followup", training_seed=SPLIT_SEED,
                split_months=month_groups, history_hours=MIN_HISTORY, horizons=EVAL_H,
                boundary_rule="168h history and 24h targets inside a single assigned month",
                scoring="observed-history rolling origins; common target masks",
                test_used_for_tuning=False, current_date_accuracy_established=False)
(Path(SAVE) / "evaluation_protocol.json").write_text(json.dumps(protocol, indent=2))
'''
    set_source(36, code)
    # Fail explicitly after a reset instead of reading the archived random-month output directory.
    code = replace_once(src(41), "SAVE = globals().get('SAVE', '/content/drive/MyDrive/cs668/random_months_five_horizons_seed42/')",
                        "if 'SAVE' not in globals():\n    raise RuntimeError('Run chronological preparation before LightGBM.')")
    set_source(41, code)
    code = src(42)
    code = replace_once(code, 'def fit_and_evaluate(model, name, **kw):', 'import platform\nfrom pathlib import Path\n' + EFFICIENCY_CODE + 'def fit_and_evaluate(model, name, **kw):')
    code = replace_once(code, '    model, hist = train_model(model, name, **kw)', '''    sync_device()
    if device.type == "cuda":
        torch.cuda.reset_peak_memory_stats(device)
    started = time.perf_counter()
    model, hist = train_model(model, name, **kw)
    sync_device()
    training_seconds = time.perf_counter() - started
    train_peak = (torch.cuda.max_memory_allocated(device) / 2**20
                  if device.type == "cuda" else None)
    record_efficiency(model, name, hist, training_seconds, train_peak)''')
    set_source(42, code)
    code = replace_once(src(44), '    residual_control: ((), 48),', '    residual_control: ((), 48),\n    "Seasonal residual (no graph, hidden=64)": ((), 64),')
    code += '''
# Select once from validation before downstream error analysis and exports.
validation_scores = results[(results["split"] == "val") & (results["subset"] == "all")]
candidate_scores = validation_scores[validation_scores.model.str.startswith(("GCN-GRU", "Graph WaveNet", "Residual Graph"))
                                    & ~validation_scores.model.str.contains("random", regex=False)]
best_gnn = candidate_scores.groupby("model").MAE.mean().idxmin()

def build_model(name):
    if name in residual_specs:
        return make_residual_model(name)
    if name.startswith("GCN-GRU ("):
        graph_name = name[len("GCN-GRU ("):-len(" graph)")]
        return GCNGRU(N, N_CTX, sym_norm(graph_set[graph_name]))
    if name == "Graph WaveNet (adaptive only)":
        return GraphWaveNet(N, N_CTX, supports=[], adaptive=True)
    if name == gwn_name:
        return GraphWaveNet(N, N_CTX, supports=[row_norm(graph_set[best_gname])], adaptive=True)
    raise ValueError(f"Unsupported checkpoint architecture: {name}")
'''
    set_source(44, code)
    code = replace_once(src(45), '"Best GNN": "Residual Graph (OD + correlation)"', '"Best GNN": best_gnn')
    code = code.replace('Where the Graph Helps:', 'Selected Model vs GRU:')
    code = code.replace('4. PER-ZONE IMPROVEMENT (Best GNN vs GRU, active zones)', '4. PER-ZONE MODEL COMPARISON (Best GNN vs GRU, active zones)')
    code = replace_once(code, '# Re-evaluate absolute errors (E) on the held-out test split', '''def abs_err(model_name, horizon):
    target = test_o + horizon
    error = np.abs(test_pred(model_name, horizon) - counts[target].astype(np.float64))
    return np.where(eval_exclude[target], np.nan, error)

# Re-evaluate absolute errors (E) on the held-out test split''')
    set_source(45, code)
    set_source(43, src(43) + '\nThe follow-up additionally compares the OD + correlation model to a width-64 no-graph residual control. The original width-48 control alone confounds graph support and model width. Both controls share the residual history, features, loss and fit settings. More parameters or lower MAE do not by themselves establish a useful deployment tradeoff.\n')
    code = replace_once(src(47), 'paper_table = (test_all', 'paper_models = list(dict.fromkeys(paper_models + ["Seasonal residual (no graph, hidden=64)"]))\npaper_table = (test_all')
    code = code.replace('Effect of Graph Structure (negative = better than no graph)', 'Model comparisons vs GRU (architecture and capacity differ)')
    set_source(47, code + REPORT_CODE)
    set_source(48, '''## Export and deployment boundary

Run after training and final evaluation. The export checks PyTorch/ONNX numerical parity at three
real held-out origins and writes hashes linking the checkpoint, ONNX model, results and protocol.
Parity checks numerical conversion, not prospective accuracy. Keep the exported weights, scaling,
graphs, context order and zone order together. Review these outputs before replacing any website
artifact. The generated standalone example is a historical demo; the existing repository's Next.js
application needs its own integration. Its current-date profile-based estimates require a separate
evaluation using that same estimated-history input regime and contemporaneous ground truth.
''')
    code = src(50)
    code = replace_once(code, 'archive = shutil.make_archive(str(project), "zip", root_dir=project)', '''# Link the evaluated checkpoint and tables to this exact export; no retroactive linkage claim.
import hashlib
def sha256_file(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()
provenance_paths = {"checkpoint": Path(SAVE) / f"model_{slug(best_gnn)}.pt",
                    "onnx": model_file, "results": Path(SAVE) / "model_results.csv",
                    "protocol": Path(SAVE) / "evaluation_protocol.json",
                    "preprocessing": Path(SAVE) / "prep.npz",
                    "graphs": Path(SAVE) / "graphs.npz",
                    "context": Path(SAVE) / "context_features.parquet",
                    "metadata": project / "model" / "metadata.json"}
provenance = dict(model=best_gnn, sha256={key: sha256_file(path) for key, path in provenance_paths.items()},
                  parity_origins=[str(idx[o]) for o in validation_examples],
                  evaluation="chronological 2025 observed-history rolling origins",
                  current_date_accuracy_established=False)
write_json(project / "model" / "evaluation-provenance.json", provenance)
archive = shutil.make_archive(str(project), "zip", root_dir=project)''')
    set_source(50, code)
    set_source(51, 'from google.colab import files\nfiles.download(SAVE + "nyc-taxi-vercel.zip")\n')
    for cell in cells:
        # Drop saved display state so archived scores cannot masquerade as a new chronological run.
        if cell['cell_type'] == 'code':
            cell['execution_count'] = None
            cell['outputs'] = []
        cell['metadata'] = {}
    notebook['metadata'].pop('widgets', None)
    notebook['metadata']['professor_revision'] = {'status': 'unexecuted', 'source_sha256': manifest['notebookSha256']}
    return json.dumps(notebook, indent=1, ensure_ascii=False) + '\n'


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    content = build()
    if args.check:
        if not TARGET.exists() or TARGET.read_text() != content:
            raise SystemExit('Regenerate the chronological notebook and review its diff.')
    else:
        TARGET.parent.mkdir(parents=True, exist_ok=True)
        TARGET.write_text(content)
    print('Verified chronological notebook.' if args.check else 'Created unexecuted chronological follow-up; archived benchmark untouched.')
