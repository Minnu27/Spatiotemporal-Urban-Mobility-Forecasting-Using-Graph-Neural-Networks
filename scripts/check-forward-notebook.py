"""Verify the supplied Colab source; optionally restore its complete original bytes."""
import argparse
import hashlib
import json
import lzma
from pathlib import Path

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--check', action='store_true', help='Verify source and archive without training')
parser.add_argument('--restore', type=Path, help='Write the complete original to a new .ipynb file')
args = parser.parse_args()
source = json.loads((root / 'data/forward-notebook-source.json').read_text())
review = json.loads((root / 'data/evaluations/forward-2025/source-review.json').read_text())

def digest(data):
    return hashlib.sha256(data).hexdigest()

archive = (root / source['archive']['path']).read_bytes()
readable = (root / source['readable']['path']).read_bytes()
original = lzma.decompress(archive) if source['archive']['path'].endswith('.xz') else archive
for name, data in [('archive', archive), ('readable', readable), ('original', original)]:
    assert len(data) == source[name]['bytes'], f'{name} byte count changed'
    assert digest(data) == source[name]['sha256'], f'{name} hash changed'
assert source['original']['sha256'] == review['notebook']['sha256']
assert source['runId'] == review['runId']
full, view = json.loads(original), json.loads(readable)
assert len(full['cells']) == len(view['cells']) == source['cells']
assert sum(c['cell_type'] == 'code' for c in full['cells']) == source['codeCells'] == 36
code = '\n\n'.join(''.join(c['source']) for c in full['cells'] if c['cell_type'] == 'code')
assert digest(code.encode()) == source['codeSha256'] == review['notebook']['codeSha256']
removed = {(x['cellIndex'], x['outputIndex'], x['mime']) for x in source['externalizedDisplays']}
seen = set()
for i, (a, b) in enumerate(zip(full['cells'], view['cells'])):
    assert a['cell_type'] == b['cell_type'] and a['source'] == b['source'], f'Cell {i} source changed'
    assert a.get('execution_count') == b.get('execution_count'), f'Cell {i} execution count changed'
    assert len(a.get('outputs', [])) == len(b.get('outputs', []))
    for j, (x, y) in enumerate(zip(a.get('outputs', []), b.get('outputs', []))):
        assert x['output_type'] == y['output_type'] != 'error'
        assert x.get('text') == y.get('text'), f'Cell {i} training log changed'
        expected = dict(x.get('data', {}))
        for mime in list(expected):
            if (i, j, mime) in removed:
                assert mime != 'text/plain' and mime != 'text/markdown'
                assert mime != 'text/html' or '<table' not in ''.join(expected[mime])
                del expected[mime]
                seen.add((i, j, mime))
        if 'data' in x and not expected:
            expected['text/plain'] = ['Display preserved in the complete original notebook archive.']
        assert expected == y.get('data', {}), f'Cell {i} output {j} changed beyond display extraction'
assert seen == removed
printed = '\n'.join(''.join(o.get('text', o.get('data', {}).get('text/plain', [])))
                    for c in full['cells'] for o in c.get('outputs', []))
assert source['runId'] in printed
if args.restore:
    if args.restore.suffix != '.ipynb':
        parser.error('--restore needs a .ipynb filename')
    with args.restore.open('xb') as handle:
        handle.write(original)
    print(f'Restored complete original: {args.restore}')
print('Verified exact original archive, all 36 code cells, saved logs and result tables; no training executed.')
