"""Record supplied-source provenance and a within-protocol feedback comparison.

This reads saved outputs. It does not retrain models or verify retained checkpoint bytes.
"""
import argparse, csv, hashlib, json, zipfile, subprocess
from pathlib import Path
from datetime import datetime, timezone

parser=argparse.ArgumentParser()
parser.add_argument('notebook',type=Path)
parser.add_argument('bundle',type=Path)
args=parser.parse_args()
root=Path(__file__).resolve().parents[1]
state=json.loads((root/'data/forward-evaluation.json').read_text())
run=state['run']
if state['source'].get('verification')!='tables-only':
 raise ValueError('This source-review helper is for the supplied T4 table-only export')
with zipfile.ZipFile(args.bundle) as archive:
 if archive.read('website-run.json')!=(root/'data/evaluations/forward-2025/website-run.json').read_bytes():
  raise ValueError('The supplied ZIP does not match the imported run')
 for name in run['bundleFiles']:
  if archive.read(name)!=(root/'data/evaluations/forward-2025'/name).read_bytes():
   raise ValueError('An imported table does not match the supplied ZIP: '+name)
subprocess.run(['node','--import','tsx','scripts/import-evaluation.ts','--check'],cwd=root,check=True)
old=json.loads((root/'data/research.json').read_text())
notebook=json.loads(args.notebook.read_text())
cells=notebook['cells']
errors=[dict(cell=i,error=o.get('ename'),message=o.get('evalue')) for i,c in enumerate(cells) for o in c.get('outputs',[]) if o.get('output_type')=='error']
if errors:raise ValueError('The supplied notebook contains saved errors')
printed='\n'.join(''.join(o.get('text',o.get('data',{}).get('text/plain',[]))) for c in cells for o in c.get('outputs',[]))
if run['runId'] not in printed:
 raise ValueError('The imported run ID is not present in the notebook output')
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
source=dict(runId=run['runId'],notebook=dict(filename=args.notebook.name,sha256=sha(args.notebook),bytes=args.notebook.stat().st_size,
    cells=len(cells),codeCells=sum(c['cell_type']=='code' for c in cells),
    executedCodeCells=sum(c['cell_type']=='code' and c.get('execution_count') is not None for c in cells),
    cellsWithOutputs=sum(bool(c.get('outputs')) for c in cells),savedErrors=errors,
    codeSha256=hashlib.sha256('\n\n'.join(''.join(c['source']) for c in cells if c['cell_type']=='code').encode()).hexdigest()),
    bundle=dict(filename=args.bundle.name,sha256=sha(args.bundle),bytes=args.bundle.stat().st_size),
    verification=dict(level='tables-only',includedArtifacts=len(run['bundleFiles']),metrics=len(run['metrics']),models=len(run['models']),
      tableHashesChecked=True,csvJsonValuesChecked=True,commonScoringMasksChecked=True,validationSelectionChecked=True,
      checkpointManifestSupplied=False,checkpointBytesSupplied=False,trainingIndependentlyReproduced=False,
      notebookPathInExport='Protocol template identifier; not the hash of the supplied executed copy.'),
    limitations=['The user supplied a modified packaging cell using graph_validation.csv and omitting training_manifest.json.',
                 'Retained parquet/graph hashes are declarations; those bytes were not in the uploaded evidence ZIP.',
                 'Checkpoints were not supplied. No benchmark-to-serving weight identity is established.'])
target=root/'data/evaluations/forward-2025/source-review.json'
target.write_text(json.dumps(source,indent=2)+'\n')
(root/'public/research/forward-source-review.json').write_bytes(target.read_bytes())
rows=[]
for r in old['graphContribution']['rows']:
 rows.append(dict(protocol='random-month',testMonths='Feb, Sep 2025',horizon=r['horizon'],gnnMae=r['gnnMae'],controlMae=r['controlMae'],
                  absoluteMaeReduction=r['absoluteMaeReduction'],relativeMaeReductionPercent=r['relativeMaeReductionPercent'],
                  gnnRmse=r['gnnRmse'],controlRmse=r['controlRmse'],gnnParameters=73641,controlParameters=46057,
                  gnnWidth=64,controlWidth=48))
metrics={(r['model'],r['horizon'],r['subset']):r for r in run['metrics'] if r['split']=='test'}
cost={r['model']:r for r in run['efficiency']}
forward=[]
for h in run['horizons']:
 g,c=(metrics[(run[m],h,'all')] for m in ['selectedGnn','residualControl'])
 row=dict(protocol='forward',testMonths='Nov, Dec 2025',horizon=h,gnnMae=g['mae'],controlMae=c['mae'],
          absoluteMaeReduction=c['mae']-g['mae'],relativeMaeReductionPercent=100*(1-g['mae']/c['mae']),
          gnnRmse=g['rmse'],controlRmse=c['rmse'],gnnParameters=cost[run['selectedGnn']]['parameters'],
          controlParameters=cost[run['residualControl']]['parameters'],gnnWidth=64,controlWidth=64)
 rows.append(row);forward.append(row)
with (root/'public/research/professor-feedback-forward.csv').open('w',newline='') as handle:
 writer=csv.DictWriter(handle,fieldnames=list(rows[0]),lineterminator="\n");writer.writeheader();writer.writerows(rows)
review=json.loads((root/'data/professor-feedback-review.json').read_text())
if 'previousUploadReview' not in review:review['previousUploadReview']=review.pop('latestUpload')
review['latestUpload']=source['notebook']
review['status']='two_protocol_feedback_response_with_remaining_provenance_and_serving_limits'
review['scope']='two_evaluation_website_and_data'
review['reviewedAt']=datetime.now(timezone.utc).isoformat()
review['forwardEvidence']={**source,'selectedGnn':run['selectedGnn'],'residualControl':run['residualControl'],'comparison':forward,
 'uncertainty':run['uncertainty'],'efficiency':[cost[run[m]] for m in ['selectedGnn','residualControl']],
 'interpretation':'Modest short-horizon gains, essentially tied 24-hour all-cell MAE, worse 24-hour holiday MAE and RMSE, and higher complexity than the graph-free residual control. Scores across protocols are not a controlled before/after improvement.'}
for entry in review['professorFeedback']:
 entry.setdefault('originalResponseForProfessor',entry['responseForProfessor'].split(' The completed companion is now reported separately')[0])
 entry['responseForProfessor']=entry['originalResponseForProfessor']+' The completed companion is now reported separately in forwardEvidence: Jan–Aug training, Sep–Oct validation and Nov–Dec test. The original experiment retains its own limitations; website current-date accuracy and checkpoint identity remain unverified.'
 entry['evidenceStatus']='Original benchmark retained; completed forward table evidence added with explicit provenance limits.'
(root/'data/professor-feedback-review.json').write_text(json.dumps(review,indent=2)+'\n')
knowledge_path=root/'data/knowledge.json'
knowledge=json.loads(knowledge_path.read_text())
for doc in knowledge:
 if doc['id']=='validation':doc['title']='Published random-month study: which model performed best? Validation selection and test results'
 if doc['id']=='residual-model-design':doc['title']='Published random-month residual model design and DeepETA inspiration'
 for entry in review['professorFeedback']:
  if doc['id']=='professor-feedback-'+entry['id']:
   doc['text']='Two separately reported experiments. '+entry['responseForProfessor']
knowledge=[doc for doc in knowledge if doc['id']!='completed-forward-feedback']
knowledge_path.write_text(json.dumps(knowledge,indent=2)+'\n')
print(f'Recorded {len(rows)} comparison rows and supplied notebook provenance; no checkpoint claims added.')
