"""Protocol checks use timestamp fixtures, not fabricated research observations.

Run: python -m unittest discover -s tests -p 'test_*.py'
"""
import ast
import importlib.util
import json
from pathlib import Path
import unittest

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('revision', ROOT / 'scripts/build-chronological-notebook.py')
revision = importlib.util.module_from_spec(spec)
spec.loader.exec_module(revision)


class ChronologicalProtocol(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.notebook = json.loads(revision.TARGET.read_text())

    def source(self, index):
        return ''.join(self.notebook['cells'][index]['source'])

    def test_output_free_and_reproducible(self):
        self.assertEqual(revision.TARGET.read_text(), revision.build())
        self.assertEqual(self.notebook['metadata']['professor_revision']['status'], 'unexecuted')
        for i, cell in enumerate(self.notebook['cells']):
            if cell['cell_type'] == 'code':
                self.assertEqual(cell['outputs'], [])
                self.assertIsNone(cell['execution_count'])
                # IPython shell/magic lines preserve their original indentation.
                code = '\n'.join(line[:len(line) - len(line.lstrip())] + 'pass'
                                 if line.lstrip().startswith(('!', '%')) else line
                                 for line in self.source(i).splitlines())
                compile(code, f'notebook_cell_{i}', 'exec')

    def test_real_calendar_origins_are_forward_and_month_contained(self):
        scope = {'np': np, 'pd': pd}
        code = self.source(18)
        # Execute the actual split definitions without Colab or filesystem side effects.
        exec(code[code.index('SPLIT_SEED ='):code.index('# Separate output directory')], scope)
        idx = pd.date_range('2025-01-01', '2026-01-01', freq='h', inclusive='left')
        scope.update(idx=idx, T=len(idx))
        code = self.source(36)
        exec(code[code.index('hour_split ='):code.index('def combine_predictions')], scope)
        train, val, test = [scope[key] for key in ('train_o', 'val_o', 'test_o')]
        for origins, months in zip((train, val, test), (range(1, 9), (9, 10), (11, 12))):
            self.assertTrue(set(idx[origins].month).issubset(set(months)))
            self.assertTrue(np.all(idx[origins - 167].month == idx[origins + 24].month))
        self.assertLess(idx[train + 24].max(), idx[val - 167].min())
        self.assertLess(idx[val + 24].max(), idx[test - 167].min())
        self.assertEqual(len(np.unique(np.concatenate([train, val, test]))), 6468)

    def test_width_control_matches_selected_residual_settings(self):
        tree = ast.parse(self.source(44))
        assignment = next(n for n in tree.body if isinstance(n, ast.Assign)
                          and any(isinstance(t, ast.Name) and t.id == 'residual_specs' for t in n.targets))
        scope = {'residual_control': 'Seasonal residual (no graph)'}
        exec(compile(ast.Module(body=[assignment], type_ignores=[]), 'specs', 'exec'), scope)
        specs = scope['residual_specs']
        self.assertEqual(specs['Seasonal residual (no graph, hidden=64)'], ((), 64))
        self.assertEqual(specs['Residual Graph (OD + correlation)'][1], 64)

    def test_selection_ignores_test_winner_and_random_control(self):
        # Candidate rankings deliberately differ between validation and test.
        rows = pd.DataFrame([
            dict(model='Residual Graph (distance + OD)', split='val', subset='all', MAE=2.0),
            dict(model='Residual Graph (OD + correlation)', split='val', subset='all', MAE=3.0),
            dict(model='Residual Graph (OD + correlation)', split='test', subset='all', MAE=0.1),
            dict(model='GCN-GRU (random (control) graph)', split='val', subset='all', MAE=0.01),
        ])
        code = self.source(44)
        scope = {'results': rows}
        exec(code[code.index('validation_scores ='):code.index('def build_model')], scope)
        self.assertEqual(scope['best_gnn'], 'Residual Graph (distance + OD)')


class RandomMonthProtocol(unittest.TestCase):
    def test_requested_random_month_assignment_and_safe_windows(self):
        path = ROOT / 'notebooks/Random_Month_Forecasting_Professor_Revision.ipynb'
        notebook = json.loads(path.read_text())
        code = ''.join(notebook['cells'][18]['source'])
        scope = {'np': np, 'pd': pd}
        exec(code[code.index('SPLIT_SEED ='):code.index('# Separate output directory')], scope)
        self.assertEqual(scope['month_groups'], {'train': [1, 3, 4, 6, 7, 8, 10, 12], 'val': [5, 11], 'test': [2, 9]})
        idx = pd.date_range('2025-01-01', '2026-01-01', freq='h', inclusive='left')
        scope.update(idx=idx, T=len(idx))
        code = ''.join(notebook['cells'][36]['source'])
        exec(code[code.index('hour_split ='):code.index('def combine_predictions')], scope)
        self.assertEqual(len(scope['full_o']), 6468)
        for split, key in [('train', 'train_o'), ('val', 'val_o'), ('test', 'test_o')]:
            origins = scope[key]
            self.assertTrue(np.all(idx[origins - 167].month == idx[origins + 24].month))
            self.assertTrue(np.all(scope['split_for_index'](idx[origins + 24]) == split))
        self.assertGreater(idx[scope['train_o']].max(), idx[scope['test_o']].min())
        self.assertFalse(notebook['metadata']['professor_revision']['prospective_accuracy_established'])

    def test_random_notebook_is_reproducible_output_free_and_compiles(self):
        spec = importlib.util.spec_from_file_location('random_revision', ROOT / 'scripts/build-random-month-notebook.py')
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        self.assertEqual(module.TARGET.read_text(), module.build())
        for i, cell in enumerate(json.loads(module.TARGET.read_text())['cells']):
            if cell['cell_type'] == 'code':
                self.assertEqual(cell['outputs'], [])
                code = '\n'.join(line[:len(line) - len(line.lstrip())] + 'pass'
                                 if line.lstrip().startswith(('!', '%')) else line
                                 for line in ''.join(cell['source']).splitlines())
                compile(code, f'random_notebook_cell_{i}', 'exec')


if __name__ == '__main__':
    unittest.main()
