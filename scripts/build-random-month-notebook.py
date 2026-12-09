"""Build the requested random whole-month alternative without changing archived results."""
import argparse
import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT / 'notebooks/Random_Month_Forecasting_Professor_Revision.ipynb'
spec = importlib.util.spec_from_file_location('chronological_revision', ROOT / 'scripts/build-chronological-notebook.py')
chronological = importlib.util.module_from_spec(spec)
spec.loader.exec_module(chronological)


def build():
    notebook = json.loads(chronological.build())
    cells = notebook['cells']

    def source(index):
        return ''.join(cells[index]['source'])

    def write(index, text):
        cells[index]['source'] = text.splitlines(keepends=True)

    write(0, '''# Random whole-month forecasting experiment — professor revision

**Status: unexecuted. No new accuracy or efficiency results are claimed.**

All twelve original 2025 TLC months are shuffled with split seed 42 and assigned once:
8 months to training, 2 to validation and 2 to testing. Individual hours are not shuffled
across partitions. Each 168h input history and 24h target span stays inside one assigned month.
Training-only profiles, weather transforms and learned OD/correlation graphs are rebuilt.
All models use the same eligible origins and scoring masks, with validation-based selection.

**Major methodological limitation:** training months include dates later than validation and
test months. Learned profiles and graphs can contain later-year patterns. This measures
within-year held-out-month generalization and does not establish future-demand accuracy.
Month-contained windows do not remove this limitation. Retain this limitation in the paper;
use the separate chronological notebook to assess performance on a later unseen period.

The width-64 graph-free residual control, absolute/relative MAE comparisons, computational
cost reporting and hashed export provenance from the revision are retained. Assess small
graph gains against parameter count, training time, warm inference latency and memory.

Run all cells in order in a fresh Colab GPU session. The output directory is separate from
both the original archived random-month run and the chronological follow-up. Rerun all
preprocessing, graph construction and training; do not reuse checkpoints from another split.

The website's current-date estimates use a historical weekly profile and recent weather,
without current observed pickups. These historical observed-history scores do not validate
that input regime, fares or disruption scores. Deployed weights are unchanged.
''')
    code = chronological.SPLIT_CODE
    code = code.replace('from google.colab import drive\n', 'import numpy as np\nimport pandas as pd\nfrom google.colab import drive\n', 1)
    start = code.index('# Declare the forward evaluation')
    end = code.index('month_to_split =')
    code = code[:start] + '''# Assign whole months before fitting any benchmark preprocessing.
SPLIT_SEED = 42
shuffled_months = np.random.default_rng(SPLIT_SEED).permutation(np.arange(1, 13))
month_groups = {
    "train": sorted(shuffled_months[:8].tolist()),
    "val": sorted(shuffled_months[8:10].tolist()),
    "test": sorted(shuffled_months[10:].tolist()),
}
assert sorted(m for group in month_groups.values() for m in group) == list(range(1, 13))
assert sum(len(group) for group in month_groups.values()) == 12
''' + code[end:]
    code = code.replace('Chronological 2025 evaluation |', 'Random whole-month 2025 evaluation (seed 42) |')
    code = code.replace('# Separate output directory prevents accidental reuse of random-month checkpoints.',
                        '# Separate output directory prevents reuse of archived or chronological checkpoints.')
    code = code.replace('cs668/chronological_five_horizons_seed', 'cs668/random_months_professor_revision_seed')
    write(18, code)
    code = source(36)
    start = code.index('# No fitted model, scaler, seasonal profile or learned graph sees later split months.')
    end = code.index('grouped_o =', start)
    code = code[:start] + '# Nonchronological assignment: enforce month containment below, not temporal ordering.\n' + code[end:]
    code = code.replace('Chronological Train / Validation / Test Split', 'Random Whole-Month Train / Validation / Test Split')
    code = code.replace('status="chronological_followup", training_seed=SPLIT_SEED,',
                        'status="random_month_followup", split_seed=SPLIT_SEED, training_seed=SPLIT_SEED,\n                prospective_accuracy_established=False,')
    write(36, code)
    write(41, source(41).replace('Run chronological preparation before LightGBM.', 'Run random-month preparation before LightGBM.'))
    write(47, source(47).replace('These are historical forward-period results with sequential observed test histories,',
                               'These are nonchronological held-out-month results with observed test histories,'))
    write(50, source(50).replace('chronological 2025 observed-history rolling origins',
                               'nonchronological random whole-month 2025 observed-history rolling origins'))
    notebook['metadata']['professor_revision'].update(
        split_method='seeded_whole_month_random', split_seed=42, prospective_accuracy_established=False)
    return json.dumps(notebook, indent=1, ensure_ascii=False) + '\n'


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    content = build()
    if args.check:
        if not TARGET.exists() or TARGET.read_text() != content:
            raise SystemExit('Regenerate the random-month notebook and review its diff.')
    else:
        TARGET.write_text(content)
    print('Verified random-month notebook.' if args.check else 'Created unexecuted random whole-month notebook.')
