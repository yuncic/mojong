import { env, pipeline, TextStreamer } from '/transformers.min.js';

env.allowLocalModels = true;
env.allowRemoteModels = false;
env.localModelPath = location.origin + '/models/';
env.useBrowserCache = false;
env.backends.onnx.wasm.wasmPaths = location.origin + '/';
env.backends.onnx.wasm.numThreads = 1;
let generate;
self.onmessage = async ({ data: { id, prompt, model } }) => {
  try {
    if (model) {
      generate = await pipeline('text-generation', model, { device: 'wasm', dtype: 'q4' });
      self.postMessage({ type: 'ready' });
      return;
    }
    const streamer = new TextStreamer(generate.tokenizer, {
      skip_prompt: true,
      skip_special_tokens: true,
      callback_function: (text) => self.postMessage({ type: 'delta', id, text }),
    });
    await generate([{ role: 'user', content: prompt }], {
      max_new_tokens: 16,
      do_sample: false,
      streamer,
    });
    self.postMessage({ type: 'done', id });
  } catch (error) {
    console.error(error);
    self.postMessage({ type: 'failed', id });
  }
};
