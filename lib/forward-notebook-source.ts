import source from '@/data/forward-notebook-source.json';

const repository='https://github.com/Minnu27/Spatiotemporal-Urban-Mobility-Forecasting-Using-Graph-Neural-Networks';
export const forwardNotebookLinks={
  notebook:`${repository}/blob/${source.sourceCommit}/${source.readable.path}`,
  colab:`https://colab.research.google.com/github/Minnu27/Spatiotemporal-Urban-Mobility-Forecasting-Using-Graph-Neural-Networks/blob/${source.sourceCommit}/${source.readable.path}`,
  archive:`${repository}/raw/${source.sourceCommit}/${source.archive.path}`
};
export {source as forwardNotebookSource};
