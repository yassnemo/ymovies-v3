import { Tokenizer } from '@huggingface/tokenizers';
import { env, InferenceSession, Tensor } from 'onnxruntime-web/wasm';
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { mixRevision } from './movie-mix.ts';

// Keep the model and the film index in the same embedding space. Only fixed
// model files cross the network. The search text never becomes part of a URL.
const base =
  'https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/' + mixRevision + '/';
async function asset(path: string, hash: string) {
  const response = await fetch(base + path, {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    cache: 'force-cache',
    integrity: 'sha256-' + hash,
    signal: AbortSignal.timeout(90000)
  });
  if (!response.ok) throw new Error('Model file unavailable');
  return response;
}

async function initialize() {
  env.wasm.numThreads = 1;
  env.wasm.wasmPaths = { wasm: new URL(wasm, self.location.href).href };
  const [config, vocabulary, bytes] = await Promise.all([
    asset(
      'tokenizer_config.json',
      'kmHn15tEyBlcHK2itFPlWwCuuB6QemZkl0tNd3YXKrM='
    ).then((r) => r.json()),
    asset(
      'tokenizer.json',
      '2g55kzue1ReYo64niT08X6SiARJs73VYYpbfm00sYqA='
    ).then((r) => r.json()),
    asset(
      'onnx/model_quantized.onnx',
      'r9tvGg5FtxXQu5sRdy8DLDmbq9I7/DH+0cFwr8hIvbE='
    ).then((r) => r.arrayBuffer())
  ]);
  const tokenizer = new Tokenizer(vocabulary, config);
  const session = await InferenceSession.create(new Uint8Array(bytes), {
    executionProviders: ['wasm']
  });
  return { tokenizer, session };
}

let model: ReturnType<typeof initialize> | undefined;
self.onmessage = async ({ data }: { data: { id: number; text: string } }) => {
  try {
    const { tokenizer, session } = await (model ??= initialize());
    const { ids } = tokenizer.encode(data.text, { add_special_tokens: true });
    // Long episode and catalog descriptions can exceed MiniLM's input window.
    if (ids.length > 256) ids.splice(255, ids.length - 256);
    // One unpadded sentence. All tokens participate in mean pooling.
    const input = (values: number[]) =>
      new Tensor('int64', BigInt64Array.from(values, BigInt), [1, ids.length]);
    const output = await session.run({
      input_ids: input(ids),
      attention_mask: input(ids.map(() => 1)),
      token_type_ids: input(ids.map(() => 0))
    });
    const tokens = output[session.outputNames[0]].data as Float32Array;
    if (tokens.length !== ids.length * 384)
      throw new Error('Unexpected model dimensions');
    const vector = new Float32Array(384);
    for (let i = 0; i < tokens.length; i++)
      vector[i % 384] += tokens[i] / ids.length;
    self.postMessage({ id: data.id, vector });
  } catch {
    self.postMessage({ id: data.id, error: true });
  }
};
