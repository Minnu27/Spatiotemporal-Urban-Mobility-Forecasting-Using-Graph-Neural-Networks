"""Verify the trained demand notebook and restore its lossless original on request."""
import argparse
import hashlib
import json
import lzma
from pathlib import Path

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--check', action='store_true')
parser.add_argument('--restore', type=Path)
args = parser.parse_args()
source = json.loads((root / 'data/demand-source.json').read_text())
results = json.loads((root / 'data/random-months-results.json').read_text())
digest = lambda data: hashlib.sha256(data).hexdigest()
archive = (root / source['archivePath']).read_bytes()
assert digest(archive) == source['archiveSha256']
assert len(archive) == source['archiveBytes']
original = lzma.decompress(archive)
assert digest(original) == source['notebookSha256'] == results['originalSha256']
assert len(original) == source['originalBytes']
readable = (root / source['notebookPath']).read_bytes()
assert digest(readable) == source['readableSha256'] == results['sha256']
full, view = json.loads(original), json.loads(readable)
assert len(full['cells']) == len(view['cells']) == results['cells']
assert sum(c['cell_type'] == 'code' for c in full['cells']) == results['codeCells']
removed = {(x['cellIndex'], x['outputIndex'], x['mime']) for x in source['externalizedDisplays']}
seen = set()
for i, (a, b) in enumerate(zip(full['cells'], view['cells'])):
    assert a['cell_type'] == b['cell_type'] and a['source'] == b['source']
    assert a.get('execution_count') == b.get('execution_count')
    assert len(a.get('outputs', [])) == len(b.get('outputs', []))
    for j, (x, y) in enumerate(zip(a.get('outputs', []), b.get('outputs', []))):
        assert x['output_type'] == y['output_type']
        assert x.get('text') == y.get('text')
        expected = dict(x.get('data', {}))
        for mime in list(expected):
            if (i, j, mime) in removed:
                assert mime not in ('text/plain', 'text/markdown')
                assert mime != 'text/html' or '<table' not in ''.join(expected[mime])
                del expected[mime]
                seen.add((i, j, mime))
        if 'data' in x and not expected:
            expected['text/plain'] = ['Display preserved in the complete original notebook archive.']
        assert expected == y.get('data', {}), f'Cell {i} output {j} changed'
assert seen == removed
expected_metadata = dict(full['metadata'])
for key in source['externalizedMetadata']:
    del expected_metadata[key]
assert view['metadata'] == expected_metadata
metadata = json.loads((root / 'model/random-months/metadata.json').read_text())
assert metadata['notebook_sha256'] == source['notebookSha256']
if args.restore:
    if args.restore.suffix != '.ipynb':
        parser.error('--restore needs a new .ipynb filename')
    with args.restore.open('xb') as handle:
        handle.write(original)
    print(f'Restored complete original: {args.restore}')
print('Verified exact original, every trained code cell, saved log and result table; no training executed.')
