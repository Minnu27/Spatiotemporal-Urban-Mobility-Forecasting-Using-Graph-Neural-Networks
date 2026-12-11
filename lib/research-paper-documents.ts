import paper from '@/data/research-paper.json';
import research from '@/data/research.json';
import type {Document} from './types';

// Keep paper sections separate so retrieval can select a small, relevant excerpt.
export function paperDocuments():Document[] {
  const source={kind:'research',url:paper.source.path};
  return [
    {...source,id:'paper-overview',title:paper.title,
      text:JSON.stringify({authors:paper.authors,affiliation:paper.affiliation,advisor:paper.advisor,abstract:paper.abstract,objectives:paper.objectives,source:paper.source})},
    {...source,id:'paper-methods',title:'Research paper: data, features, graph construction and exploratory analysis',
      text:JSON.stringify({dataset:research.dataset,graphs:research.graphs,meanEdgeMiles:paper.graphDistancesMiles,contiguityJaccard:paper.contiguityJaccard,features:research.experiment.contextFeatures,target:'Observed hourly pickups, not unmet demand.',mask:'Common valid zone-target mask excludes imputed gap/DST targets.'})},
    {...source,id:'paper-residual-architecture',title:'Research paper: four-token attention seasonal residual architecture and system design',
      text:JSON.stringify({tokens:paper.tokens,attentionHeads:4,decoder:'Residual connection, layer normalization, mean pooling, MLP correction plus seasonal reference and zone/lead bias in standardized log-count space, then inverse transform.',historyHours:168,reportedHorizons:[1,3,6,12,24],qualification:'Original paper architecture; the later forward experiment uses its own recurrent residual implementation. The application has a separate serving input regime.'})},
    {...source,id:'paper-computational-cost',title:'Research paper Table III: neural parameter counts and logged training durations',
      text:JSON.stringify({rows:paper.neuralCosts,neuralScope:'Summed logged GPU epoch seconds, excluding unlogged overhead.',lightgbmCpuSeconds:{base:178,spatial:196.6},lightgbmScope:'Five fits including recorded pipeline overhead; maximum 500 trees and 63 leaves.',qualification:'Unlike scopes and devices do not establish a speed ranking. Original paper inference latency, peak memory and repeated timings unmeasured.'})},
    {...source,id:'paper-related-work',title:'Research paper: literature review, contribution and future work',
      text:JSON.stringify({relatedWork:paper.relatedWork,futureWork:paper.futureWork,referenceCount:paper.references.length,contribution:'Empirical comparison on NYC Yellow Taxi data, not exact reproductions of the cited systems or an invention of graph/residual forecasting.'})}
  ];
}
