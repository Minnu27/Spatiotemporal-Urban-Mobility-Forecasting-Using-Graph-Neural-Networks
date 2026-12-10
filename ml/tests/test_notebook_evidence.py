"""Small mathematical fixtures validate exports; none are research scores."""
import sys
import tempfile
import unittest
import json
import hashlib
from pathlib import Path
import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from notebook_evidence import holiday_tables, paired_week_bootstrap, export_forward_run


class EvidenceChecks(unittest.TestCase):
    def test_calendar_dates_and_scored_targets_are_different_counts(self):
        idx = pd.date_range('2025-01-01', periods=72, freq='h')
        values = np.ones((72, 2))
        excluded = np.zeros_like(values, dtype=bool)
        excluded[25, 0] = True
        flag = idx.day == 2
        coverage, calendar = holiday_tables(idx, values, excluded, flag,
            np.repeat('test', len(idx)), {'test': np.array([23,24,25])}, [1,3], {idx[24].date():'Fixture day'})
        self.assertEqual(coverage.holidayDays.tolist(), [1,1])
        self.assertEqual(coverage.holidayHours.tolist(), [24,24])
        self.assertEqual(coverage.eligibleHolidayTargets.tolist(), [3,3])
        self.assertEqual(coverage.eligibleHolidayCells.tolist(), [5,6])
        self.assertEqual(calendar.iloc[0]['processedPickups'], 48)
        labels = np.repeat('train', len(idx)); labels[24:] = 'test'
        with self.assertRaises(ValueError):
            holiday_tables(idx, values, excluded, flag, labels, {'train':np.array([23])}, [1], {})

    def test_paired_bootstrap_preserves_known_improvement_and_zero_difference(self):
        idx = pd.date_range('2025-11-01', periods=24*60, freq='h')
        actual = np.ones((len(idx), 3))
        excluded = np.zeros_like(actual, dtype=bool); excluded[::11, 0] = True
        result = paired_week_bootstrap(idx, np.arange(len(idx)), actual+1, actual+3, actual, excluded)
        self.assertAlmostEqual(result['maeReductionLower'], 2)
        self.assertAlmostEqual(result['maeReductionUpper'], 2)
        self.assertEqual(result['replicates'], 2000)
        same = paired_week_bootstrap(idx, np.arange(len(idx)), actual+1, actual+1, actual, excluded)
        self.assertEqual(same['maeReductionLower'], 0)
        self.assertEqual(same['maeReductionUpper'], 0)

    def test_export_has_full_precision_null_cost_fields_and_verified_artifacts(self):
        # Fixture models and tables exercise the export contract without training a research model.
        selected, control = 'Residual Graph (OD + correlation)', 'Seasonal residual (no graph)'
        models = [selected, control]+[f'Fixture model {i}' for i in range(16)]
        horizons = [1,3,6,12,24]
        groups = {'train':list(range(1,9)), 'val':[9,10], 'test':[11,12]}
        rows = []
        for model in models:
            for split in ['val','test']:
                for subset in ['all','active','events','holiday','non_holiday']:
                    for h in horizons:
                        rows.append(dict(model=model,split=split,subset=subset,horizon=h,cells=2,
                            MAE=1.234567891234 if model==selected else 2,RMSE=3,WMAPE=.1))
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder)
            pd.DataFrame(rows).to_csv(root/'model_results.csv',index=False)
            for name in ['holiday_coverage.csv','holiday_calendar.csv','graph_audit.csv','holiday_residual_uncertainty.csv']:
                pd.DataFrame([{'fixture':1}]).to_csv(root/name,index=False)
            pd.DataFrame([dict(model=name,parameters=None,fit_seconds=1,cpu_median_ms=1,cpu_p95_ms=2)
                          for name in [selected,control]]).to_csv(root/'accuracy_efficiency_comparison.csv',index=False)
            model=root/'model_fixture.pt';model.write_bytes(b'fixture checkpoint')
            manifest=dict(split_months=groups,horizons=horizons,model_files={model.name:hashlib.sha256(model.read_bytes()).hexdigest()})
            (root/'training_manifest.json').write_text(json.dumps(manifest))
            (root/'graph_build.json').write_text(json.dumps(dict(seconds=1,scope='Fixture only')))
            for name in ['demand_2025_clean.parquet','context_features.parquet','eval_exclude.parquet',
                         'event_flags.parquet','weather_2025.parquet','graphs.npz','prep.npz','requirements.txt']:
                (root/name).write_bytes(b'fixture data')
            ns=dict(SAVE=str(root),EVAL_H=horizons,month_groups=groups,T_IN=12,MIN_HISTORY=168,
                    EXTRA_SEEDS=[1,2],RUN_ID='forward-2025-fixture',versions={'Python':'fixture'})
            path=export_forward_run(ns,'notebooks/Spatiotemporal_Urban_Mobility_GNNs_Forward_Holiday_Validation.ipynb')
            payload=json.loads(path.read_text())
            self.assertEqual(len(payload['metrics']),900)
            self.assertEqual(payload['selectedGnn'],selected)
            self.assertIsNone(payload['efficiency'][0]['parameters'])
            self.assertAlmostEqual(next(row['mae'] for row in payload['metrics'] if row['model']==selected),1.234567891234)
            self.assertEqual(payload['seeds'],[42,1,2])
            self.assertTrue((root/'forward-website-results.zip').exists())
            model.write_bytes(b'changed checkpoint')
            with self.assertRaisesRegex(ValueError,'Checkpoint changed'):
                export_forward_run(ns,payload['notebookPath'])


if __name__=='__main__':
    unittest.main()
