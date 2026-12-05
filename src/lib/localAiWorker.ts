import {
  AutoModel,
  AutoProcessor,
  InterruptableStoppingCriteria,
  RawImage,
  TextStreamer,
  env,
  pipeline,
} from '@huggingface/transformers';

// Always fetch quantized ONNX weights from Hugging Face Hub and cache them locally in browser Cache Storage.
env.allowLocalModels = false;
env.useBrowserCache = true;

export type ComputeDevice = 'webgpu' | 'wasm';

export interface EntitySpan {
  entity: string;
  word: string;
  score: number;
  start?: number;
  end?: number;
}

export type WorkerInboundMessage =
  | { id: string; type: 'probe' }
  | {
      id: string;
      type: 'text-generate';
      modelId: string;
      messages: { role: 'system' | 'user' | 'assistant'; content: string }[];
      maxNewTokens?: number;
      temperature?: number;
    }
  | {
      id: string;
      type: 'remove-background';
      modelId: string;
      imageUrl: string;
    }
  | {
      id: string;
      type: 'transcribe-audio';
      modelId: string;
      audio: Float32Array;
      language?: string;
    }
  | {
      id: string;
      type: 'image-caption';
      modelId: string;
      imageUrl: string;
    }
  | {
      id: string;
      type: 'analyze-sentiment';
      modelId: string;
      texts: string[];
    }
  | {
      id: string;
      type: 'extract-entities';
      modelId: string;
      text: string;
    }
  | {
      id: string;
      type: 'embed-texts';
      modelId: string;
      texts: string[];
    }
  | { id: string; type: 'abort' };

export type WorkerOutboundMessage =
  | { id: string; type: 'probe-result'; device: ComputeDevice; webgpuSupported: boolean }
  | {
      id: string;
      type: 'progress';
      modelId: string;
      file?: string;
      status?: string;
      progress?: number;
      loaded?: number;
      total?: number;
    }
  | { id: string; type: 'model-ready'; modelId: string; device: ComputeDevice }
  | { id: string; type: 'token'; text: string }
  | { id: string; type: 'text-complete'; text: string; device: ComputeDevice }
  | {
      id: string;
      type: 'mask-complete';
      mask: Uint8Array;
      width: number;
      height: number;
      device: ComputeDevice;
    }
  | {
      id: string;
      type: 'transcribe-complete';
      text: string;
      chunks: { text: string; timestamp: [number, number | null] }[];
      device: ComputeDevice;
    }
  | {
      id: string;
      type: 'caption-complete';
      caption: string;
      device: ComputeDevice;
    }
  | {
      id: string;
      type: 'sentiment-complete';
      results: { label: string; score: number }[];
      device: ComputeDevice;
    }
  | {
      id: string;
      type: 'entities-complete';
      entities: EntitySpan[];
      device: ComputeDevice;
    }
  | {
      id: string;
      type: 'embed-complete';
      embeddings: number[][];
      device: ComputeDevice;
    }
  | { id: string; type: 'aborted' }
  | { id: string; type: 'error'; message: string };

let detectedDevicePromise: Promise<{ device: ComputeDevice; webgpuSupported: boolean }> | null = null;
let activeStoppingCriteria: InterruptableStoppingCriteria | null = null;

// Cached pipelines & models inside the persistent worker
const textPipelines = new Map<string, Promise<{ pipe: any; device: ComputeDevice }>>();
const asrPipelines = new Map<string, Promise<{ pipe: any; device: ComputeDevice }>>();
const rmbgModels = new Map<string, Promise<{ model: any; processor: any; device: ComputeDevice }>>();
const genericPipelines = new Map<string, Promise<{ pipe: any; device: ComputeDevice }>>();

async function detectComputeDevice(): Promise<{ device: ComputeDevice; webgpuSupported: boolean }> {
  if (!detectedDevicePromise) {
    detectedDevicePromise = (async () => {
      try {
        const nav = self.navigator as Navigator & {
          gpu?: { requestAdapter: () => Promise<unknown | null> };
        };
        if (nav?.gpu && typeof nav.gpu.requestAdapter === 'function') {
          const adapter = await nav.gpu.requestAdapter();
          if (adapter) {
            return { device: 'webgpu', webgpuSupported: true };
          }
        }
      } catch {
        // WebGPU unavailable or blocked in browser; fall back to WASM CPU
      }
      return { device: 'wasm', webgpuSupported: false };
    })();
  }
  return detectedDevicePromise;
}

function post(msg: WorkerOutboundMessage, transfer?: Transferable[]) {
  if (transfer && transfer.length > 0) {
    (self as unknown as Worker).postMessage(msg, transfer);
  } else {
    (self as unknown as Worker).postMessage(msg);
  }
}

function makeProgressCallback(id: string, modelId: string) {
  return (info: any) => {
    if (!info) return;
    post({
      id,
      type: 'progress',
      modelId,
      file: typeof info.file === 'string' ? info.file : undefined,
      status: typeof info.status === 'string' ? info.status : undefined,
      progress: typeof info.progress === 'number' ? info.progress : undefined,
      loaded: typeof info.loaded === 'number' ? info.loaded : undefined,
      total: typeof info.total === 'number' ? info.total : undefined,
    });
  };
}

async function getTextPipeline(id: string, modelId: string): Promise<{ pipe: any; device: ComputeDevice }> {
  const existing = textPipelines.get(modelId);
  if (existing) return existing;

  const loader = (async () => {
    const { device } = await detectComputeDevice();
    const progress_callback = makeProgressCallback(id, modelId);

    if (device === 'webgpu') {
      try {
        const pipe = await pipeline('text-generation', modelId, {
          dtype: 'q4f16',
          device: 'webgpu',
          progress_callback,
        });
        post({ id, type: 'model-ready', modelId, device: 'webgpu' });
        return { pipe, device: 'webgpu' as ComputeDevice };
      } catch {
        // Retry cleanly on WASM CPU if WebGPU shader compilation or VRAM fails
      }
    }

    const pipe = await pipeline('text-generation', modelId, {
      dtype: 'q4',
      device: 'wasm',
      progress_callback,
    });
    post({ id, type: 'model-ready', modelId, device: 'wasm' });
    return { pipe, device: 'wasm' as ComputeDevice };
  })();

  textPipelines.set(modelId, loader);
  try {
    return await loader;
  } catch (err) {
    textPipelines.delete(modelId);
    throw err;
  }
}

async function getRmbgModel(
  id: string,
  modelId: string
): Promise<{ model: any; processor: any; device: ComputeDevice }> {
  const existing = rmbgModels.get(modelId);
  if (existing) return existing;

  const loader = (async () => {
    const { device } = await detectComputeDevice();
    const progress_callback = makeProgressCallback(id, modelId);
    const processor = await AutoProcessor.from_pretrained(modelId, {
      config: {
        do_normalize: true,
        do_pad: false,
        do_rescale: true,
        do_resize: true,
        image_mean: [0.5, 0.5, 0.5],
        feature_extractor_type: 'ImageFeatureExtractor',
        image_std: [1, 1, 1],
        resample: 2,
        rescale_factor: 0.00392156862745098,
        size: { width: 1024, height: 1024 },
      },
      progress_callback,
    });

    if (device === 'webgpu') {
      try {
        const model = await AutoModel.from_pretrained(modelId, {
          device: 'webgpu',
          config: { model_type: 'custom' } as any,
          progress_callback,
        });
        post({ id, type: 'model-ready', modelId, device: 'webgpu' });
        return { model, processor, device: 'webgpu' as ComputeDevice };
      } catch {
        // Fall back to WASM
      }
    }

    const model = await AutoModel.from_pretrained(modelId, {
      device: 'wasm',
      config: { model_type: 'custom' } as any,
      progress_callback,
    });
    post({ id, type: 'model-ready', modelId, device: 'wasm' });
    return { model, processor, device: 'wasm' as ComputeDevice };
  })();

  rmbgModels.set(modelId, loader);
  try {
    return await loader;
  } catch (err) {
    rmbgModels.delete(modelId);
    throw err;
  }
}

async function getAsrPipeline(id: string, modelId: string): Promise<{ pipe: any; device: ComputeDevice }> {
  const existing = asrPipelines.get(modelId);
  if (existing) return existing;

  const loader = (async () => {
    const { device } = await detectComputeDevice();
    const progress_callback = makeProgressCallback(id, modelId);

    if (device === 'webgpu') {
      try {
        const pipe = await pipeline('automatic-speech-recognition', modelId, {
          dtype: {
            encoder_model: 'fp32',
            decoder_model_merged: 'q4',
          },
          device: 'webgpu',
          progress_callback,
        });
        post({ id, type: 'model-ready', modelId, device: 'webgpu' });
        return { pipe, device: 'webgpu' as ComputeDevice };
      } catch {
        // Fall back to WASM
      }
    }

    const pipe = await pipeline('automatic-speech-recognition', modelId, {
      dtype: 'q8',
      device: 'wasm',
      progress_callback,
    });
    post({ id, type: 'model-ready', modelId, device: 'wasm' });
    return { pipe, device: 'wasm' as ComputeDevice };
  })();

  asrPipelines.set(modelId, loader);
  try {
    return await loader;
  } catch (err) {
    asrPipelines.delete(modelId);
    throw err;
  }
}

async function getGenericPipeline(
  id: string,
  task: 'image-to-text' | 'text-classification' | 'token-classification' | 'feature-extraction',
  modelId: string
): Promise<{ pipe: any; device: ComputeDevice }> {
  const key = `${task}::${modelId}`;
  const existing = genericPipelines.get(key);
  if (existing) return existing;

  const loader = (async () => {
    const { device } = await detectComputeDevice();
    const progress_callback = makeProgressCallback(id, modelId);

    if (device === 'webgpu') {
      try {
        const pipe = await pipeline(task as any, modelId, {
          dtype: 'q8',
          device: 'webgpu',
          progress_callback,
        });
        post({ id, type: 'model-ready', modelId, device: 'webgpu' });
        return { pipe, device: 'webgpu' as ComputeDevice };
      } catch {
        // Fall back to WASM cleanly
      }
    }

    const pipe = await pipeline(task as any, modelId, {
      dtype: 'q8',
      device: 'wasm',
      progress_callback,
    });
    post({ id, type: 'model-ready', modelId, device: 'wasm' });
    return { pipe, device: 'wasm' as ComputeDevice };
  })();

  genericPipelines.set(key, loader);
  try {
    return await loader;
  } catch (err) {
    genericPipelines.delete(key);
    throw err;
  }
}

self.addEventListener('message', async (event: MessageEvent<WorkerInboundMessage>) => {
  const msg = event.data;
  if (!msg) return;

  if (msg.type === 'abort') {
    if (activeStoppingCriteria) {
      activeStoppingCriteria.interrupt();
    }
    return;
  }

  if (msg.type === 'probe') {
    const info = await detectComputeDevice();
    post({
      id: msg.id,
      type: 'probe-result',
      device: info.device,
      webgpuSupported: info.webgpuSupported,
    });
    return;
  }

  if (msg.type === 'text-generate') {
    const criteria = new InterruptableStoppingCriteria();
    activeStoppingCriteria = criteria;
    try {
      const { pipe, device } = await getTextPipeline(msg.id, msg.modelId);
      let fullText = '';

      const streamer = new TextStreamer(pipe.tokenizer, {
        skip_prompt: true,
        skip_special_tokens: true,
        callback_function: (token: string) => {
          fullText += token;
          post({ id: msg.id, type: 'token', text: token });
        },
      });

      const output = await pipe(msg.messages, {
        max_new_tokens: msg.maxNewTokens ?? 512,
        do_sample: (msg.temperature ?? 0.3) > 0,
        temperature: msg.temperature ?? 0.3,
        top_p: 0.9,
        repetition_penalty: 1.08,
        streamer,
        stopping_criteria: [criteria],
      });

      if (criteria.interrupted) {
        post({ id: msg.id, type: 'text-complete', text: fullText.trim(), device });
        return;
      }

      if (!fullText && Array.isArray(output) && output[0]?.generated_text) {
        const gen = output[0].generated_text;
        if (Array.isArray(gen)) {
          const last = gen[gen.length - 1];
          fullText = typeof last?.content === 'string' ? last.content : '';
        } else if (typeof gen === 'string') {
          fullText = gen;
        }
      }

      post({ id: msg.id, type: 'text-complete', text: fullText.trim(), device });
    } catch (err) {
      post({
        id: msg.id,
        type: 'error',
        message: err instanceof Error ? err.message : 'Local AI text generation failed.',
      });
    } finally {
      if (activeStoppingCriteria === criteria) {
        activeStoppingCriteria = null;
      }
    }
    return;
  }

  if (msg.type === 'remove-background') {
    try {
      const { model, processor, device } = await getRmbgModel(msg.id, msg.modelId);
      const image = await RawImage.fromURL(msg.imageUrl);
      const { pixel_values } = await processor(image);
      const { output } = await model({ input: pixel_values });
      const maskTensor = output[0].mul(255).to('uint8');
      const maskImage = await RawImage.fromTensor(maskTensor).resize(image.width, image.height);
      const maskData = new Uint8Array(maskImage.data);

      post(
        {
          id: msg.id,
          type: 'mask-complete',
          mask: maskData,
          width: image.width,
          height: image.height,
          device,
        },
        [maskData.buffer]
      );
    } catch (err) {
      post({
        id: msg.id,
        type: 'error',
        message: err instanceof Error ? err.message : 'Neural background removal failed.',
      });
    }
    return;
  }

  if (msg.type === 'transcribe-audio') {
    try {
      const { pipe, device } = await getAsrPipeline(msg.id, msg.modelId);
      const options: Record<string, unknown> = {
        chunk_length_s: 30,
        stride_length_s: 5,
        return_timestamps: true,
      };
      if (msg.language && msg.language !== 'auto' && !msg.modelId.endsWith('.en')) {
        options.language = msg.language;
        options.task = 'transcribe';
      }

      const result = await pipe(msg.audio, options);
      const rawChunks = Array.isArray(result?.chunks) ? result.chunks : [];
      const chunks = rawChunks.map((c: any) => ({
        text: String(c?.text || '').trim(),
        timestamp: Array.isArray(c?.timestamp)
          ? ([Number(c.timestamp[0] ?? 0), c.timestamp[1] == null ? null : Number(c.timestamp[1])] as [
              number,
              number | null,
            ])
          : ([0, null] as [number, number | null]),
      }));

      post({
        id: msg.id,
        type: 'transcribe-complete',
        text: String(result?.text || '').trim(),
        chunks,
        device,
      });
    } catch (err) {
      post({
        id: msg.id,
        type: 'error',
        message: err instanceof Error ? err.message : 'Local Whisper transcription failed.',
      });
    }
    return;
  }

  if (msg.type === 'image-caption') {
    try {
      const { pipe, device } = await getGenericPipeline(msg.id, 'image-to-text', msg.modelId);
      const out = await pipe(msg.imageUrl, { max_new_tokens: 48 });
      const first = Array.isArray(out) ? out[0] : out;
      const caption = String(first?.generated_text || '').trim();
      post({
        id: msg.id,
        type: 'caption-complete',
        caption,
        device,
      });
    } catch (err) {
      post({
        id: msg.id,
        type: 'error',
        message: err instanceof Error ? err.message : 'Local image captioning failed.',
      });
    }
    return;
  }

  if (msg.type === 'analyze-sentiment') {
    try {
      const { pipe, device } = await getGenericPipeline(msg.id, 'text-classification', msg.modelId);
      const results: { label: string; score: number }[] = [];
      for (const text of msg.texts) {
        const out = await pipe(text.slice(0, 1200));
        const top = Array.isArray(out) ? out[0] : out;
        results.push({
          label: String(top?.label || 'NEUTRAL'),
          score: Number(top?.score ?? 0),
        });
      }
      post({
        id: msg.id,
        type: 'sentiment-complete',
        results,
        device,
      });
    } catch (err) {
      post({
        id: msg.id,
        type: 'error',
        message: err instanceof Error ? err.message : 'Local sentiment analysis failed.',
      });
    }
    return;
  }

  if (msg.type === 'extract-entities') {
    try {
      const { pipe, device } = await getGenericPipeline(msg.id, 'token-classification', msg.modelId);
      const raw = await pipe(msg.text.slice(0, 2000), { ignore_labels: ['O'] });
      const merged: EntitySpan[] = [];

      if (Array.isArray(raw)) {
        for (const item of raw) {
          const rawTag = String(item?.entity || item?.entity_group || '');
          if (!rawTag || rawTag === 'O') continue;
          const cleanTag = rawTag.replace(/^[BI]-/, '');
          const word = String(item?.word || '');
          const score = Number(item?.score ?? 0);
          const isSubword = word.startsWith('##');
          const isContinuation = rawTag.startsWith('I-') || isSubword;
          const prev = merged[merged.length - 1];

          if (prev && isContinuation && prev.entity === cleanTag) {
            prev.word = isSubword ? `${prev.word}${word.slice(2)}` : `${prev.word} ${word}`;
            prev.score = Math.min(prev.score, score);
            if (typeof item?.end === 'number') prev.end = item.end;
          } else {
            merged.push({
              entity: cleanTag,
              word: isSubword ? word.slice(2) : word,
              score,
              start: typeof item?.start === 'number' ? item.start : undefined,
              end: typeof item?.end === 'number' ? item.end : undefined,
            });
          }
        }
      }

      post({
        id: msg.id,
        type: 'entities-complete',
        entities: merged,
        device,
      });
    } catch (err) {
      post({
        id: msg.id,
        type: 'error',
        message: err instanceof Error ? err.message : 'Local named entity extraction failed.',
      });
    }
    return;
  }

  if (msg.type === 'embed-texts') {
    try {
      const { pipe, device } = await getGenericPipeline(msg.id, 'feature-extraction', msg.modelId);
      const embeddings: number[][] = [];
      for (const text of msg.texts) {
        const tensor = await pipe(text.slice(0, 1500), { pooling: 'mean', normalize: true });
        embeddings.push(Array.from(tensor.data as Float32Array));
      }
      post({
        id: msg.id,
        type: 'embed-complete',
        embeddings,
        device,
      });
    } catch (err) {
      post({
        id: msg.id,
        type: 'error',
        message: err instanceof Error ? err.message : 'Local semantic embedding failed.',
      });
    }
  }
});
