"""Small fixtures test implementation behavior; they are never research results."""
import ast
import contextlib
import io
import json
from pathlib import Path
import tempfile
import unittest
import numpy as np
import pandas as pd
import scipy.sparse.csgraph
import torch
import torch.nn as nn
import torch.nn.functional as F

ROOT = Path(__file__).resolve().parents[2]
NOTEBOOK = json.loads((ROOT / 'notebooks/Spatiotemporal_Urban_Mobility_GNNs_Forward_Holiday_Validation.ipynb').read_text())
source = lambda i: ''.join(NOTEBOOK['cells'][i].get('source', []))


def definitions(index, scope, names):
    code = '\n'.join(line[:len(line)-len(line.lstrip())]+'pass'
                     if line.lstrip().startswith(('!', '%')) else line
                     for line in source(index).splitlines())
    nodes = [n for n in ast.parse(code).body if getattr(n, 'name', None) in names]
    exec(compile(ast.Module(body=nodes, type_ignores=[]), f'cell_{index}', 'exec'), scope)


class NotebookChecks(unittest.TestCase):
    def test_syntax_and_outputs(self):
        for i, cell in enumerate(NOTEBOOK['cells']):
            if cell['cell_type'] == 'code':
                code = '\n'.join(line[:len(line)-len(line.lstrip())]+'pass'
                                 if line.lstrip().startswith(('!', '%')) else line
                                 for line in source(i).splitlines())
                compile(code, f'cell_{i}', 'exec')
                if i >= 18:
                    self.assertEqual(cell['outputs'], [])

    def test_calendar_split_and_prediction_order(self):
        scope = {'np': np, 'pd': pd}
        code = source(18)
        with contextlib.redirect_stdout(io.StringIO()):
            exec(code[code.index('# Declare the forward'):code.index('# Save this run')], scope)
        idx = pd.date_range('2025-01-01', '2026-01-01', freq='h', inclusive='left')
        scope.update(idx=idx, T=len(idx))
        code = source(36)
        exec(code[code.index('hour_split ='):code.index('split_info =')], scope)
        self.assertEqual([len(v) for v in scope['month_groups'].values()], [8, 2, 2])
        self.assertGreater(len(scope['train_o']), 5000)
        for label, key in [('train', 'train_o'), ('val', 'val_o'), ('test', 'test_o')]:
            positions = scope[key][:, None] + np.arange(-167, 25)
            self.assertTrue((scope['hour_split'][positions] == label).all())
        pred = {label: {h: scope[key][:, None] for h in scope['EVAL_H']}
                for label, key in [('train', 'train_o'), ('val', 'val_o'), ('test', 'test_o')]}
        for values in scope['combine_predictions'](pred).values():
            np.testing.assert_array_equal(values[:, 0], scope['full_o'])

    def test_graph_validation_rejects_bad_nodes_weights_and_diagonals(self):
        scope = {'np': np, 'connected_components': scipy.sparse.csgraph.connected_components}
        definitions(34, scope, {'check_graph'})
        a = np.array([[0., 1, 0], [1, 0, 0], [0, 0, 0]])
        report = scope['check_graph']('fixture', a, [1, 2, 3])
        self.assertEqual(report['isolated_zones'], '3')
        for bad in [a + np.eye(3), -a, np.full((3, 3), np.nan), np.triu(a)]:
            with self.assertRaises(ValueError):
                scope['check_graph']('fixture', bad, [1, 2, 3])
        with self.assertRaises(ValueError):
            scope['check_graph']('fixture', a, [1, 1, 3])

    def test_all_neural_families_forward_backward_and_training(self):
        torch.set_num_threads(2); torch.manual_seed(3)
        ticks = pd.date_range('2025-01-01', periods=400, freq='h')
        counts = ((np.arange(400)[:, None] + np.arange(4)[None, :]) % 15).astype('float32')
        cols = ['hour_sin', 'hour_cos', 'dow_sin', 'dow_cos', 'is_weekend', 'is_holiday',
                'pre_holiday', 'post_holiday', 'dst_flag', 'temperature_2m', 'precipitation',
                'snowfall', 'wind_speed_10m', 'is_raining']
        context = pd.DataFrame(0., index=ticks, columns=cols)
        context['hour_sin'] = np.sin(2*np.pi*ticks.hour/24)
        context['hour_cos'] = np.cos(2*np.pi*ticks.hour/24)
        context['dow_sin'] = np.sin(2*np.pi*ticks.dayofweek/7)
        context['dow_cos'] = np.cos(2*np.pi*ticks.dayofweek/7)
        mu = np.log1p(counts[:220]).mean(0); sd = np.log1p(counts[:220]).std(0)
        mask = np.arange(400) < 220
        with tempfile.TemporaryDirectory() as folder:
            scope = dict(np=np, pd=pd, torch=torch, nn=nn, F=F, T_IN=12, H=24, EVAL_H=[1,3,6,12,24],
                         MIN_HISTORY=168, N=4, mu=mu, sd=sd, counts=counts, train_mask=mask,
                         L_scaled=(np.log1p(counts)-mu)/sd, context=context,
                         eval_exclude=np.zeros_like(counts, dtype=bool), train_o=np.arange(167,179),
                         val_o=np.arange(250,254), SAVE=folder+'/', ha_table=np.full((168,4),7.,dtype='float32'))
            setup = source(39).split('# ---------- Shared reporting utilities')[0]
            with contextlib.redirect_stdout(io.StringIO()):
                exec(setup, scope)
            definitions(39, scope, {'NodeGRU'})
            definitions(40, scope, {'sym_norm','row_norm','GraphConv','GCNGRU','DiffusionConv',
                                     'GraphWaveNet','SeasonalResidualGraph'})
            a = np.array([[0,1,0,0],[1,0,1,0],[0,1,0,0],[0,0,0,0]],dtype='float32')
            normalized = scope['sym_norm'](a)
            self.assertEqual(normalized[3,3], 1)
            np.testing.assert_allclose(scope['row_norm'](a).sum(1)[:3], 1)
            constructors = {
                'gru': lambda: scope['NodeGRU'](4,14,hidden=8,layers=1),
                'gcn': lambda: scope['GCNGRU'](4,14,normalized,hidden=8,layers=1),
                'gwn': lambda: scope['GraphWaveNet'](4,14,[],res_ch=4,dil_ch=4,skip_ch=8,end_ch=8,blocks=1,layers=2),
                'residual_control': lambda: scope['SeasonalResidualGraph']([],hidden=8,layers=1),
                'residual_graph': lambda: scope['SeasonalResidualGraph']([scope['row_norm'](a)],hidden=8,layers=1),
            }
            for label, construct in constructors.items():
                model = construct()
                xd,xc,_,_ = scope['get_batch'](torch.tensor([250,251]),model)
                out = model(xd,xc)
                self.assertEqual(tuple(out.shape),(2,24,4));self.assertTrue(torch.isfinite(out).all())
                out.square().mean().backward()
                self.assertTrue(any(p.grad is not None and p.grad.abs().sum()>0 for p in model.parameters()))
                with contextlib.redirect_stdout(io.StringIO()):
                    model, history = scope['train_model'](model,label,epochs=2,min_epochs=1,patience=1,batch_size=4)
                    scope['record_efficiency'](model,label,history,.1,None)
                prediction = scope['predict_counts'](model,scope['val_o'])
                self.assertEqual(set(prediction),{1,3,6,12,24})
                self.assertTrue(all(np.isfinite(p).all() and (p>=0).all() for p in prediction.values()))
                measured = scope['eval_loss'](model,torch.tensor(scope['val_o']))
                actual = float(np.mean([np.abs(prediction[h]-counts[scope['val_o']+h]).mean() for h in [1,3,6,12,24]]))
                self.assertAlmostEqual(measured,actual,places=4)
            cost = pd.read_csv(Path(folder,'neural_efficiency.csv'))
            self.assertEqual(len(cost),5);self.assertTrue((cost.cpu_median_ms>0).all())

    def test_statistical_comparison_does_not_join_distant_months(self):
        import scipy.stats
        ticks = np.r_[np.arange(60), 1000 + np.arange(60)]
        scope = {'np':np, 'stats':scipy.stats, 'test_o':ticks}
        definitions(41,scope,{'dm_test'})
        a = (2 + .2 + np.sin(np.arange(120)/3))[:,None]
        b = np.full((120,1),2.)
        first = scope['dm_test'](a,b)
        scope['test_o'] = np.r_[np.arange(60), 9000 + np.arange(60)]
        second = scope['dm_test'](a,b)
        np.testing.assert_allclose(first,second)

    def test_held_out_mutation_does_not_change_fitted_gap_profile(self):
        ticks = pd.date_range('2025-01-01','2026-01-01',freq='h',inclusive='left')
        fit = ticks.month <= 8
        scope = {'np':np,'pd':pd,'how':ticks.dayofweek*24+ticks.hour,'fit_rows':fit}
        definitions(32,scope,{'training_hour_of_week'})
        frame = pd.DataFrame({'value':np.arange(len(ticks),dtype=float)},index=ticks)
        first = scope['training_hour_of_week'](frame)
        frame.loc[~fit] = 1e12
        pd.testing.assert_frame_equal(first,scope['training_hour_of_week'](frame))

    def test_weather_gaps_never_use_later_observations(self):
        scope={'np':np,'pd':pd}
        definitions(30,scope,{'align_weather'})
        ticks=pd.date_range('2025-01-01',periods=8,freq='h')
        frame=pd.DataFrame({'time':ticks,'temperature':[1.,np.nan,3.,4.,5.,6.,7.,8.]})
        first=scope['align_weather'](frame,ticks)
        self.assertEqual(first.iloc[1,0],1)
        frame.loc[2:,'temperature']=1000
        second=scope['align_weather'](frame,ticks)
        pd.testing.assert_frame_equal(first.iloc[:2],second.iloc[:2])
        frame.loc[0,'temperature']=np.nan
        with self.assertRaises(ValueError):scope['align_weather'](frame,ticks)

    def test_graph_messages_follow_receiver_sender_order(self):
        scope = {'np':np,'torch':torch,'nn':nn,'F':F}
        definitions(40,scope,{'GraphConv','DiffusionConv'})
        adjacency = np.array([[0,.25],[1,0]],dtype='float32')
        values = torch.tensor([[[2.],[8.]]])
        graph = scope['GraphConv'](1,1,adjacency,K=1)
        diffusion = scope['DiffusionConv'](1,1,1,order=1,dropout=0)
        with torch.no_grad():
            graph.lin.weight.copy_(torch.tensor([[0.,1.]]));graph.lin.bias.zero_()
            diffusion.mlp.weight.zero_();diffusion.mlp.weight[0,1,0,0]=1;diffusion.mlp.bias.zero_()
        torch.testing.assert_close(graph(values),torch.tensor([[[2.],[2.]]]))
        out = diffusion(values.permute(0,2,1).unsqueeze(-1),[torch.from_numpy(adjacency)])
        torch.testing.assert_close(out,torch.tensor([[[[2.],[2.]]]]))

    def test_lightgbm_features_use_past_demand_and_origin_weather(self):
        counts = ((np.arange(400)[:,None]+np.arange(3)[None,:])%17).astype('float32')
        log = np.log1p(counts)
        scope = dict(np=np,pd=pd,N=3,L=log,counts=counts,zone_mean=log[:150].mean(0),
                     CAL=np.zeros((400,9)),WX=np.zeros((400,5)),
                     cal_cols=['h1','h2','d1','d2','weekend','hol','pre','post','dst'],
                     wx_cols=['temperature','precipitation','snow','wind','rain'],
                     W_adj=np.eye(3),W_od=np.eye(3))
        scope['cs']=np.vstack([np.zeros((1,3)),np.cumsum(log,axis=0)])
        definitions(38,scope,{'roll','make_features'})
        origins=np.arange(200,205)
        first,_=scope['make_features'](origins,24,True)
        scope['L'][205:]=1000
        scope['WX'][205:]=1000
        scope['cs']=np.vstack([np.zeros((1,3)),np.cumsum(scope['L'],axis=0)])
        second,_=scope['make_features'](origins,24,True)
        pd.testing.assert_frame_equal(first,second)


if __name__ == '__main__':
    unittest.main()
