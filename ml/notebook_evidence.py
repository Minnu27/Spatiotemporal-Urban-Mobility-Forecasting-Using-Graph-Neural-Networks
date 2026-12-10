"""Export research evidence from a completed Colab run, without changing serving weights."""
import hashlib
import json
from pathlib import Path
from datetime import datetime, timezone
import numpy as np
import pandas as pd


def holiday_tables(index, counts, excluded, holiday_flag, split_labels, origins, horizons, calendar):
    """Count the dates available in each split and the targets that are actually scored."""
    flag = np.asarray(holiday_flag, dtype=bool)
    labels = np.asarray(split_labels)
    if flag.shape != (len(index),) or counts.shape != excluded.shape:
        raise ValueError("Holiday flags, demand and evaluation masks must align")
    if counts.shape[0] != len(index) or labels.shape != flag.shape:
        raise ValueError("Holiday audit has a different timestamp grid")
    days = index.normalize()
    coverage = []
    for split, positions in origins.items():
        positions = np.asarray(positions, dtype=int)
        assigned = labels == split
        for horizon in horizons:
            target = positions + horizon
            if not len(target) or not np.all(labels[target] == split):
                raise ValueError("A target is outside its declared split")
            valid = ~excluded[target]
            holiday = flag[target]
            coverage.append(dict(split=split, horizon=int(horizon),
                holidayDays=int(days[assigned & flag].nunique()),
                holidayHours=int((assigned & flag).sum()),
                eligibleOrigins=int(len(positions)), eligibleHolidayTargets=int(holiday.sum()),
                eligibleHolidayCells=int((valid & holiday[:, None]).sum()),
                eligibleRegularCells=int((valid & ~holiday[:, None]).sum())))
    dates = []
    for day in sorted(days[flag].unique()):
        mask = days == day
        split = str(labels[np.flatnonzero(mask)[0]])
        dates.append(dict(date=pd.Timestamp(day).strftime('%Y-%m-%d'),
            name=str(calendar.get(pd.Timestamp(day).date(), 'Calendar holiday')), split=split,
            hours=int(mask.sum()), processedPickups=float(counts[mask].sum())))
    return pd.DataFrame(coverage), pd.DataFrame(dates)


def paired_week_bootstrap(index, origins, prediction, control, actual, excluded, seed=42, repeats=2000):
    """Resample paired seven-day blocks; zones are kept together within each day."""
    if prediction.shape != control.shape or prediction.shape != actual.shape or actual.shape != excluded.shape:
        raise ValueError("Paired forecasts and masks must have identical shapes")
    if not all(np.isfinite(x).all() for x in (prediction, control, actual)):
        raise ValueError("Cannot bootstrap nonfinite predictions")
    valid = ~excluded
    dates = pd.DatetimeIndex(index).normalize()
    daily = pd.DataFrame(dict(gnn=np.where(valid, np.abs(prediction-actual), 0).sum(1),
        control=np.where(valid, np.abs(control-actual), 0).sum(1), cells=valid.sum(1)), index=dates)
    daily = daily.groupby(level=0).sum().reindex(pd.date_range(dates.min(), dates.max(), freq='D'), fill_value=0)
    n = len(daily)
    if n < 14 or daily.cells.sum() == 0:
        raise ValueError("At least two weeks of paired scored targets are needed")
    values = daily.to_numpy(dtype=float)
    rng = np.random.default_rng(seed)
    starts = rng.integers(0, n-7+1, size=(repeats, int(np.ceil(n/7))))
    take = (starts[..., None] + np.arange(7)).reshape(repeats, -1)[:, :n]
    totals = values[take].sum(1)
    good = (totals[:, 2] > 0) & (totals[:, 1] > 0)
    if good.sum() < repeats * .9:
        raise ValueError("Too few valid bootstrap replicates")
    totals = totals[good]
    delta = (totals[:, 1]-totals[:, 0])/totals[:, 2]
    relative = 100*(totals[:, 1]-totals[:, 0])/totals[:, 1]
    return dict(blockDays=7, replicates=int(len(totals)), seed=int(seed),
        maeReductionLower=float(np.quantile(delta, .025)), maeReductionUpper=float(np.quantile(delta, .975)),
        percentReductionLower=float(np.quantile(relative, .025)), percentReductionUpper=float(np.quantile(relative, .975)))


def export_forward_run(namespace, notebook_path):
    """Export only a completed, internally consistent run. No scores are filled in."""
    ns = namespace
    root = Path(ns['SAVE'])
    horizons = [int(h) for h in ns['EVAL_H']]
    expected_split = {'train': list(range(1, 9)), 'val': [9, 10], 'test': [11, 12]}
    if ns['month_groups'] != expected_split or horizons != [1, 3, 6, 12, 24]:
        raise ValueError('This export is for the declared five-horizon forward evaluation')
    raw = pd.read_csv(root/'model_results.csv')
    main = raw[~raw.model.str.contains(r'\[', regex=True)]
    models = sorted(main.loc[(main.split == 'val') & (main.subset == 'all'), 'model'].unique())
    if len(models) != 18:
        raise ValueError('Finish all 18 model families before exporting')
    val = main[(main.split == 'val') & (main.subset == 'all')]
    for name in models:
        for split in ['val', 'test']:
            for subset in ['all', 'active', 'holiday', 'non_holiday']:
                found = main[(main.model == name) & (main.split == split) & (main.subset == subset)]
                if len(found) != 5 or set(found.horizon) != set(horizons):
                    raise ValueError(f'Missing {split}/{subset} horizons for {name}')
    candidates = [m for m in models if (m.startswith('GCN-GRU') and 'random' not in m)
                  or m.startswith(('Graph WaveNet', 'Residual Graph'))]
    selected = val[val.model.isin(candidates)].groupby('model').MAE.mean().sort_values(kind='stable').index[0]
    benchmark = main[main.split.isin(['val', 'test'])].copy()
    benchmark = benchmark.rename(columns={'MAE':'mae', 'RMSE':'rmse', 'WMAPE':'wmape'})
    fields = ['model', 'split', 'subset', 'horizon', 'cells', 'mae', 'rmse', 'wmape']
    benchmark = benchmark[fields].sort_values(['model', 'split', 'subset', 'horizon'])
    if benchmark.duplicated(['model', 'split', 'subset', 'horizon']).any():
        raise ValueError('Duplicate benchmark keys')
    if not np.isfinite(benchmark[['mae','rmse','wmape']]).all().all() or (benchmark[['mae','rmse','wmape']] < 0).any().any():
        raise ValueError('Invalid benchmark values')
    benchmark.to_csv(root/'benchmark.csv', index=False)
    coverage = pd.read_csv(root/'holiday_coverage.csv')
    calendar = pd.read_csv(root/'holiday_calendar.csv')
    graphs = pd.read_csv(root/'graph_audit.csv', keep_default_na=False, dtype={'isolated_zones':str})
    costs = pd.read_csv(root/'accuracy_efficiency_comparison.csv')
    uncertainty = pd.read_csv(root/'holiday_residual_uncertainty.csv')
    manifest = json.loads((root/'training_manifest.json').read_text())
    if manifest['split_months'] != expected_split or manifest['horizons'] != horizons:
        raise ValueError('Training manifest belongs to another experiment')
    control = 'Seasonal residual (no graph)'
    for name in [selected, control]:
        if len(costs[costs.model == name]) != 1:
            raise ValueError(f'Missing measured cost for {name}')
    def records(frame):
        # pandas converts missing cost fields to JSON null, never NaN.
        return json.loads(frame.to_json(orient='records', double_precision=15))
    def descriptor(path):
        data = path.read_bytes()
        return dict(path=path.name, sha256=hashlib.sha256(data).hexdigest(), bytes=len(data))
    attached = ['benchmark.csv', 'holiday_coverage.csv', 'holiday_calendar.csv', 'graph_audit.csv',
                'accuracy_efficiency_comparison.csv', 'holiday_residual_uncertainty.csv', 'training_manifest.json', 'graph_build.json']
    retained = attached + ['demand_2025_clean.parquet', 'context_features.parquet', 'eval_exclude.parquet',
        'event_flags.parquet', 'weather_2025.parquet', 'graphs.npz', 'prep.npz', 'requirements.txt']
    retained += sorted(manifest['model_files'])
    hashes = [descriptor(root/name) for name in dict.fromkeys(retained)]
    for name, digest in manifest['model_files'].items():
        if next(item['sha256'] for item in hashes if item['path'] == name) != digest:
            raise ValueError(f'Checkpoint changed after evaluation: {name}')
    run = dict(schemaVersion=1, protocol='forward', runId=ns['RUN_ID'], year=2025,
        completedAt=datetime.now(timezone.utc).isoformat(), notebookPath=notebook_path,
        splitMonths=expected_split, horizons=horizons, baseHistory=int(ns['T_IN']), residualHistory=int(ns['MIN_HISTORY']),
        residualWidth=64, seeds=[42, *ns['EXTRA_SEEDS']], models=models, selectedGnn=selected, residualControl=control,
        metrics=records(benchmark), coverage=records(coverage), holidays=records(calendar),
        graphs=records(graphs), graphConstruction=json.loads((root/'graph_build.json').read_text()),
        efficiency=records(costs), uncertainty=records(uncertainty),
        artifactHashes=hashes, bundleFiles=attached, environment={k:str(v) for k,v in ns['versions'].items()},
        limitations=[
            'Historical 2025 forward holdout; not measured accuracy on current dates.',
            'Repeated seeds cover the GRU, selected GNN and residual control; the other model families use the main seed.',
            'Only one calendar year is available. Individual annual holidays do not have independent occurrences in every split.',
            'Holiday flags use the model calendar, including observed dates; this does not cover all NYC events.',
            'Weather uses archived observations through the input origin, with at most three hours of causal forward filling. Publication delays and later revisions are not simulated.',
            'Gap-imputed and DST-adjusted target cells are excluded; coverage counts use these masks.',
            'Residual models share width 64, but graph projections add parameters. Equal width is not equal capacity.',
            'CPU timings are warm local calls, excluding feature building, model loading and network latency.',
            'Paired seven-day block intervals describe this one test period; they do not cover all model-selection uncertainty.',
            'Importing this evidence does not replace or validate the deployed ONNX model.'
        ])
    target = root/'website-run.json'
    target.write_text(json.dumps(run, indent=2, allow_nan=False)+'\n')
    import zipfile
    with zipfile.ZipFile(root/'forward-website-results.zip', 'w', zipfile.ZIP_DEFLATED) as archive:
        for name in ['website-run.json', *attached]:
            archive.write(root/name, arcname=name)
    return target
