import { loadModels } from './preloadedModels';

self.onmessage = async ({ data }) => {
  try {
    const models = await loadModels(data.metadata, data.url, (progress) => self.postMessage({ progress }));
    self.postMessage({ models });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
