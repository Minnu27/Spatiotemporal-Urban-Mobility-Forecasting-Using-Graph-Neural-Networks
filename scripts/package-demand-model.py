"""Package the supplied trained ONNX export for Vercel; never fit new weights.

Usage: python scripts/package-demand-model.py /path/to/random_months_enhanced_9_1_2_seed42
Requires numpy, pandas, pyarrow, onnx, onnxruntime and CPU PyTorch.
"""
import argparse
import ast
import hashlib
import json
from pathlib import Path
import numpy as np
import pandas as pd
import onnx
from onnx import helper, numpy_helper, TensorProto
import onnxruntime as ort
import torch
import torch.nn as nn
import torch.nn.functional as F

ROOT = Path(__file__).resolve().parents[1]

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def package(source):
    raw_path = source / 'model_residual_graph_od_correlation.onnx'
    weights = source / 'model_residual_graph_od_correlation.pt'
    manifest = json.loads((source / 'training_manifest.json').read_text())
    assert digest(weights) == manifest['model_files'][weights.name], 'Checkpoint differs from the supplied training manifest.'
    assert manifest['horizons'] == [1, 3, 6]
    assert manifest['split_months'] == {'train': [1,3,4,5,6,7,8,10,12], 'val': [11], 'test': [2,9]}
    prep = np.load(source / 'prep.npz', allow_pickle=False)
    mu, sd = prep['mu'].astype('float32'), prep['sd'].astype('float32')
    assert mu.shape == sd.shape == (263,) and np.isfinite(mu).all() and (sd > 0).all()
    demand = pd.read_parquet(source / 'demand_2025_clean.parquet')
    context = pd.read_parquet(source / 'context_features.parquet')
    weather = pd.read_parquet(source / 'weather_2025.parquet')
    assert demand.index.equals(context.index) and demand.shape == (8760,263)
    zone_ids = [int(n) for n in demand.columns]
    assert sorted(zone_ids) == list(range(1,264))
    model = onnx.load(raw_path, load_external_data=True)
    assert [v.name for v in model.graph.input] == ['demand_history','context_features']
    assert [v.name for v in model.graph.output] == ['forecast_log_scaled']
    assert list(model.graph.output[0].type.tensor_type.shape.dim)[1].dim_value == 6
    # Convert external tensors to one self-contained file and wrap exactly the
    # notebook's log scaling / inverse transform around its unchanged graph.
    onnx.external_data_helper.convert_model_from_external_data(model)
    model.graph.input[0].name = 'demand'
    model.graph.input[1].name = 'context'
    for node in model.graph.node:
        for i, name in enumerate(node.input):
            if name == 'context_features': node.input[i] = 'context'
    for name, value in [('serving_mu',mu),('serving_sd',sd),('serving_one',np.array(1,np.float32)),('serving_zero',np.array(0,np.float32))]:
        model.graph.initializer.append(numpy_helper.from_array(value,name))
    before = [helper.make_node('Add',['demand','serving_one'],['serving_positive']),
              helper.make_node('Log',['serving_positive'],['serving_log']),
              helper.make_node('Sub',['serving_log','serving_mu'],['serving_centered']),
              helper.make_node('Div',['serving_centered','serving_sd'],['demand_history'])]
    after = [helper.make_node('Mul',['forecast_log_scaled','serving_sd'],['serving_unscale']),
             helper.make_node('Add',['serving_unscale','serving_mu'],['serving_log_pickups']),
             helper.make_node('Exp',['serving_log_pickups'],['serving_exp']),
             helper.make_node('Sub',['serving_exp','serving_one'],['serving_counts']),
             helper.make_node('Max',['serving_counts','serving_zero'],['pickups'])]
    original_nodes = list(model.graph.node)
    del model.graph.node[:]
    model.graph.node.extend(before + original_nodes + after)
    del model.graph.output[:]
    model.graph.output.append(helper.make_tensor_value_info('pickups',TensorProto.FLOAT,[1,6,263]))
    onnx.checker.check_model(model)
    destination = ROOT / 'model/random-months'
    destination.mkdir(parents=True, exist_ok=True)
    output = destination / 'forecast.onnx'
    onnx.save_model(model, output, save_as_external_data=False)
    options = ort.SessionOptions(); options.intra_op_num_threads = 2
    raw_session = ort.InferenceSession(str(raw_path), sess_options=options, providers=['CPUExecutionProvider'])
    session = ort.InferenceSession(str(output), sess_options=options, providers=['CPUExecutionProvider'])
    # Rebuild only the model class; do not execute the notebook's training cells.
    torch.set_num_threads(2)
    checkpoint = torch.load(weights,map_location='cpu',weights_only=True)
    notebook = json.loads((ROOT/'notebooks/Spatiotemporal_Urban_Mobility_GNNs_Random_Months.ipynb').read_text())
    definitions = ast.parse(''.join(notebook['cells'][40]['source']))
    definition = next(node for node in definitions.body if isinstance(node,ast.ClassDef) and node.name=='SeasonalResidualGraph')
    scope = dict(torch=torch,nn=nn,F=F,np=np,N=263,N_CTX=14,H=6,T_IN=12,MIN_HISTORY=168,mu=mu,sd=sd,
                 ha_table=np.expm1(checkpoint['seasonal'].numpy()*sd+mu))
    exec(compile(ast.Module(body=[definition],type_ignores=[]),'supplied-model-class','exec'),scope)
    pytorch_model=scope['SeasonalResidualGraph']([checkpoint['support_0'].numpy(),checkpoint['support_1'].numpy()])
    pytorch_model.load_state_dict(checkpoint);pytorch_model.eval()
    parity = []
    checkpoint_parity = []
    for origin in prep['test_o'][[0,len(prep['test_o'])//2,-1]]:
        history = demand.iloc[origin-167:origin+1].to_numpy(np.float32)[None]
        ctx = context.iloc[origin-167:origin+1].to_numpy(np.float32)[None]
        scaled = (np.log1p(history)-mu)/sd
        raw_prediction = raw_session.run(None,{'demand_history':scaled,'context_features':ctx})[0]
        with torch.no_grad(): checkpoint_prediction=pytorch_model(torch.from_numpy(scaled),torch.from_numpy(ctx)).numpy()
        np.testing.assert_allclose(raw_prediction,checkpoint_prediction,atol=3e-5,rtol=1e-4)
        checkpoint_parity.append({'origin':str(demand.index[origin]),'maxAbsoluteScaledLogDifference':float(np.max(np.abs(raw_prediction-checkpoint_prediction)))})
        expected = np.maximum(np.expm1(raw_prediction*sd+mu),0)
        actual = session.run(None,{'demand':history,'context':ctx})[0]
        assert actual.shape == (1,6,263) and np.isfinite(actual).all() and (actual>=0).all()
        np.testing.assert_allclose(actual,expected,rtol=1e-3,atol=0.02)
        parity.append({'origin':str(demand.index[origin]),'maximumAbsolutePickupsDifference':float(np.max(np.abs(actual-expected)))})
    profile_path = sorted(source.glob('recent_typical_????-??.npz'))[-1]
    reference_month = profile_path.stem.removeprefix('recent_typical_')
    profile = np.load(profile_path,allow_pickle=False)['typ']
    assert profile.shape == (168,263) and np.isfinite(profile).all() and (profile>=0).all()
    reference = {'source':f'Last four weeks of {reference_month} NYC TLC yellow-taxi data','reference_end':str(pd.Period(reference_month).end_time.date()),'zone_ids':zone_ids,'rows':profile.tolist()}
    reference_output = destination / 'reference-profile.json'
    reference_output.write_text(json.dumps(reference,separators=(',',':'))+'\n')
    scaling = {column:{'mean':float(weather.loc[weather.index.month.isin(manifest['split_months']['train']),column].mean()),
                       'std':float(weather.loc[weather.index.month.isin(manifest['split_months']['train']),column].std())} for column in weather}
    metadata = {'format':'raw-counts-v1','model':'Residual Graph (OD + correlation)','history_hours':168,'horizons':[1,2,3,4,5,6],
                'context_columns':context.columns.tolist(),'zones':[{'id':n} for n in zone_ids],
                'notebook_sha256':json.loads((ROOT/'data/demand-source.json').read_text())['notebookSha256'],
                'onnx_sha256':digest(output),'reference_profile_sha256':digest(reference_output),'weather_scaling':scaling}
    (destination/'metadata.json').write_text(json.dumps(metadata,indent=2)+'\n')
    evidence = {'source':'User-authorized Google Drive cs668/random_months_enhanced_9_1_2_seed42 export',
                'sourceOnnxSha256':digest(raw_path),'sourceExternalWeightsSha256':digest(source/(raw_path.name+'.data')),
                'checkpointSha256':digest(weights),'checkpointMatchesSuppliedTrainingManifest':True,
                'packagedOnnxSha256':digest(output),'notebookSha256':metadata['notebook_sha256'],
                'transformation':'Unchanged trained graph with raw-count log scaling and inverse scaling; external tensor data embedded. No retraining.',
                'directOutputShape':[1,6,263],'evaluatedHorizons':[1,3,6],'dailyForecast':'24 recursive first-hour steps',
                'parity':parity,'checkpointOnnxParity':checkpoint_parity,'independentRetraining':False,'currentAccuracyEstablished':False}
    (destination/'provenance.json').write_text(json.dumps(evidence,indent=2)+'\n')
    print(json.dumps({'packaged':str(output.relative_to(ROOT)),'parity':parity},indent=2))

if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('source',type=Path)
    package(parser.parse_args().source)
