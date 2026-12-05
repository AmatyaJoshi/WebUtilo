import { useEffect, useState } from 'react';
import type {
  ComputeDevice,
  EntitySpan,
  WorkerInboundMessage,
  WorkerOutboundMessage,
} from './localAiWorker';

export type { EntitySpan };

export const LOCAL_AI_MODELS = {
  text: {
    id: 'onnx-community/Qwen2.5-0.5B-Instruct',
    label: 'Qwen2.5 0.5B Instruct',
    approxSize: '350 MB',
  },
  rmbg: {
    id: 'briaai/RMBG-1.4',
    label: 'BRIA RMBG 1.4',
    approxSize: '175 MB',
  },
  whisperEn: {
    id: 'onnx-community/whisper-tiny.en',
    label: 'Whisper Tiny English',
    approxSize: '75 MB',
  },
  whisperMulti: {
    id: 'onnx-community/whisper-tiny',
    label: 'Whisper Tiny Multilingual',
    approxSize: '90 MB',
  },
  caption: {
    id: 'Xenova/vit-gpt2-image-captioning',
    label: 'ViT GPT2 Vision',
    approxSize: '160 MB',
  },
  sentiment: {
    id: 'Xenova/distilbert-base-uncased-finetuned-sst-2-english',
    label: 'DistilBERT Sentiment',
    approxSize: '67 MB',
  },
  ner: {
    id: 'Xenova/bert-base-NER',
    label: 'BERT Entity Extractor',
    approxSize: '108 MB',
  },
  embeddings: {
    id: 'Xenova/all-MiniLM-L6-v2',
    label: 'MiniLM L6 Embeddings',
    approxSize: '23 MB',
  },
} as const;

export interface ModelProgressSnapshot {
  modelId: string;
  file: string;
  percent: number;
  loaded: number;
  total: number;
}

export interface LocalAiEngineState {
  device: ComputeDevice | 'detecting';
  webgpuSupported: boolean;
  readyModels: string[];
  busy: boolean;
  activeModelId: string | null;
  statusLabel: string;
  downloadProgress: ModelProgressSnapshot | null;
  lastError: string | null;
}

interface PendingJob {
  resolve: (value: any) => void;
  reject: (reason: Error) => void;
  onToken?: (token: string) => void;
}

class LocalAiClientManager {
  private worker: Worker | null = null;
  private listeners = new Set<(state: LocalAiEngineState) => void>();
  private pending = new Map<string, PendingJob>();
  private fileProgress = new Map<string, { loaded: number; total: number }>();
  private seq = 0;

  private state: LocalAiEngineState = {
    device: 'detecting',
    webgpuSupported: false,
    readyModels: [],
    busy: false,
    activeModelId: null,
    statusLabel: 'Model loads on first run',
    downloadProgress: null,
    lastError: null,
  };

  private emit() {
    const snapshot = { ...this.state, readyModels: [...this.state.readyModels] };
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }

  private setState(patch: Partial<LocalAiEngineState>) {
    this.state = { ...this.state, ...patch };
    this.emit();
  }

  getState(): LocalAiEngineState {
    return this.state;
  }

  subscribe(listener: (state: LocalAiEngineState) => void): () => void {
    this.listeners.add(listener);
    listener(this.state);
    this.ensureWorker();
    return () => {
      this.listeners.delete(listener);
    };
  }

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const worker = new Worker(new URL('./localAiWorker.ts', import.meta.url), {
      type: 'module',
    });

    worker.addEventListener('message', (event: MessageEvent<WorkerOutboundMessage>) => {
      const msg = event.data;
      if (!msg) return;

      if (msg.type === 'probe-result') {
        this.setState({
          device: msg.device,
          webgpuSupported: msg.webgpuSupported,
        });
        return;
      }

      if (msg.type === 'progress') {
        if (msg.status === 'progress' || typeof msg.progress === 'number') {
          const fileKey = msg.file || msg.modelId;
          if (typeof msg.loaded === 'number' && typeof msg.total === 'number' && msg.total > 0) {
            this.fileProgress.set(fileKey, { loaded: msg.loaded, total: msg.total });
          }
          let totalLoaded = 0;
          let totalSize = 0;
          for (const entry of this.fileProgress.values()) {
            totalLoaded += entry.loaded;
            totalSize += entry.total;
          }
          const percent =
            totalSize > 0
              ? Math.min(99, Math.round((totalLoaded / totalSize) * 100))
              : Math.min(99, Math.round(msg.progress ?? 0));

          this.setState({
            activeModelId: msg.modelId,
            statusLabel: `Caching local model (${percent}%)`,
            downloadProgress: {
              modelId: msg.modelId,
              file: msg.file ? msg.file.split('/').pop() || msg.file : 'weights',
              percent,
              loaded: totalLoaded,
              total: totalSize,
            },
          });
        } else if (msg.status === 'initiate') {
          this.setState({
            activeModelId: msg.modelId,
            statusLabel: 'Preparing local AI model...',
          });
        }
        return;
      }

      if (msg.type === 'model-ready') {
        this.fileProgress.clear();
        const readyModels = this.state.readyModels.includes(msg.modelId)
          ? this.state.readyModels
          : [...this.state.readyModels, msg.modelId];
        this.setState({
          device: msg.device,
          readyModels,
          downloadProgress: null,
          statusLabel: `Running locally on ${msg.device === 'webgpu' ? 'WebGPU' : 'WASM CPU'}`,
        });
        return;
      }

      const job = this.pending.get(msg.id);
      if (!job) return;

      if (msg.type === 'token') {
        job.onToken?.(msg.text);
        return;
      }

      if (msg.type === 'text-complete') {
        this.pending.delete(msg.id);
        this.setState({
          busy: false,
          device: msg.device,
          downloadProgress: null,
          statusLabel: `Ready (${msg.device === 'webgpu' ? 'WebGPU' : 'WASM CPU'})`,
        });
        job.resolve({ text: msg.text, device: msg.device });
        return;
      }

      if (msg.type === 'mask-complete') {
        this.pending.delete(msg.id);
        this.setState({
          busy: false,
          device: msg.device,
          downloadProgress: null,
          statusLabel: `Ready (${msg.device === 'webgpu' ? 'WebGPU' : 'WASM CPU'})`,
        });
        job.resolve({
          mask: msg.mask,
          width: msg.width,
          height: msg.height,
          device: msg.device,
        });
        return;
      }

      if (msg.type === 'transcribe-complete') {
        this.pending.delete(msg.id);
        this.setState({
          busy: false,
          device: msg.device,
          downloadProgress: null,
          statusLabel: `Ready (${msg.device === 'webgpu' ? 'WebGPU' : 'WASM CPU'})`,
        });
        job.resolve({
          text: msg.text,
          chunks: msg.chunks,
          device: msg.device,
        });
        return;
      }

      if (msg.type === 'caption-complete') {
        this.pending.delete(msg.id);
        this.setState({
          busy: false,
          device: msg.device,
          downloadProgress: null,
          statusLabel: `Ready (${msg.device === 'webgpu' ? 'WebGPU' : 'WASM CPU'})`,
        });
        job.resolve({ caption: msg.caption, device: msg.device });
        return;
      }

      if (msg.type === 'sentiment-complete') {
        this.pending.delete(msg.id);
        this.setState({
          busy: false,
          device: msg.device,
          downloadProgress: null,
          statusLabel: `Ready (${msg.device === 'webgpu' ? 'WebGPU' : 'WASM CPU'})`,
        });
        job.resolve({ results: msg.results, device: msg.device });
        return;
      }

      if (msg.type === 'entities-complete') {
        this.pending.delete(msg.id);
        this.setState({
          busy: false,
          device: msg.device,
          downloadProgress: null,
          statusLabel: `Ready (${msg.device === 'webgpu' ? 'WebGPU' : 'WASM CPU'})`,
        });
        job.resolve({ entities: msg.entities, device: msg.device });
        return;
      }

      if (msg.type === 'embed-complete') {
        this.pending.delete(msg.id);
        this.setState({
          busy: false,
          device: msg.device,
          downloadProgress: null,
          statusLabel: `Ready (${msg.device === 'webgpu' ? 'WebGPU' : 'WASM CPU'})`,
        });
        job.resolve({ embeddings: msg.embeddings, device: msg.device });
        return;
      }

      if (msg.type === 'error' || msg.type === 'aborted') {
        this.pending.delete(msg.id);
        const errorMsg = msg.type === 'error' ? msg.message : 'Generation stopped.';
        this.setState({
          busy: false,
          downloadProgress: null,
          lastError: msg.type === 'error' ? errorMsg : null,
          statusLabel: msg.type === 'error' ? 'Ready to retry' : 'Stopped',
        });
        job.reject(new Error(errorMsg));
      }
    });

    worker.addEventListener('error', (err) => {
      const errorMsg = err.message || 'Local AI worker encountered an unexpected error.';
      for (const [, job] of this.pending) {
        job.reject(new Error(errorMsg));
      }
      this.pending.clear();
      this.setState({
        busy: false,
        downloadProgress: null,
        lastError: errorMsg,
        statusLabel: 'Worker reset. Ready to retry.',
      });
      this.worker = null;
    });

    this.worker = worker;
    const probeMsg: WorkerInboundMessage = { id: 'probe-init', type: 'probe' };
    worker.postMessage(probeMsg);
    return worker;
  }

  private nextId(prefix: string) {
    this.seq += 1;
    return `${prefix}-${this.seq}`;
  }

  cancelGeneration() {
    if (!this.worker) return;
    this.worker.postMessage({ id: 'abort', type: 'abort' } satisfies WorkerInboundMessage);
  }

  async generateText(params: {
    messages: { role: 'system' | 'user' | 'assistant'; content: string }[];
    maxNewTokens?: number;
    temperature?: number;
    onToken?: (token: string) => void;
  }): Promise<{ text: string; device: ComputeDevice }> {
    const worker = this.ensureWorker();
    const id = this.nextId('txt');
    const modelId = LOCAL_AI_MODELS.text.id;
    const isCached = this.state.readyModels.includes(modelId);

    this.setState({
      busy: true,
      activeModelId: modelId,
      lastError: null,
      statusLabel: isCached ? 'Generating locally...' : 'Loading Qwen2.5 0.5B model...',
    });

    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, onToken: params.onToken });
      const msg: WorkerInboundMessage = {
        id,
        type: 'text-generate',
        modelId,
        messages: params.messages,
        maxNewTokens: params.maxNewTokens ?? 480,
        temperature: params.temperature ?? 0.25,
      };
      worker.postMessage(msg);
    });
  }

  async removeBackground(imageUrl: string): Promise<{
    mask: Uint8Array;
    width: number;
    height: number;
    device: ComputeDevice;
  }> {
    const worker = this.ensureWorker();
    const id = this.nextId('rmbg');
    const modelId = LOCAL_AI_MODELS.rmbg.id;
    const isCached = this.state.readyModels.includes(modelId);

    this.setState({
      busy: true,
      activeModelId: modelId,
      lastError: null,
      statusLabel: isCached ? 'Segmenting subject...' : 'Loading RMBG 1.4 model...',
    });

    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      const msg: WorkerInboundMessage = {
        id,
        type: 'remove-background',
        modelId,
        imageUrl,
      };
      worker.postMessage(msg);
    });
  }

  async transcribeAudio(params: {
    audio: Float32Array;
    modelId: string;
    language?: string;
  }): Promise<{
    text: string;
    chunks: { text: string; timestamp: [number, number | null] }[];
    device: ComputeDevice;
  }> {
    const worker = this.ensureWorker();
    const id = this.nextId('asr');
    const isCached = this.state.readyModels.includes(params.modelId);

    this.setState({
      busy: true,
      activeModelId: params.modelId,
      lastError: null,
      statusLabel: isCached ? 'Transcribing locally...' : 'Loading Whisper Tiny model...',
    });

    const pcmCopy = new Float32Array(params.audio);
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      const msg: WorkerInboundMessage = {
        id,
        type: 'transcribe-audio',
        modelId: params.modelId,
        audio: pcmCopy,
        language: params.language,
      };
      worker.postMessage(msg, [pcmCopy.buffer]);
    });
  }

  async captionImage(imageUrl: string): Promise<{ caption: string; device: ComputeDevice }> {
    const worker = this.ensureWorker();
    const id = this.nextId('cap');
    const modelId = LOCAL_AI_MODELS.caption.id;
    const isCached = this.state.readyModels.includes(modelId);

    this.setState({
      busy: true,
      activeModelId: modelId,
      lastError: null,
      statusLabel: isCached ? 'Analyzing image...' : 'Loading ViT GPT2 vision model...',
    });

    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      const msg: WorkerInboundMessage = {
        id,
        type: 'image-caption',
        modelId,
        imageUrl,
      };
      worker.postMessage(msg);
    });
  }

  async analyzeSentiment(texts: string[]): Promise<{
    results: { label: string; score: number }[];
    device: ComputeDevice;
  }> {
    const worker = this.ensureWorker();
    const id = this.nextId('sent');
    const modelId = LOCAL_AI_MODELS.sentiment.id;
    const isCached = this.state.readyModels.includes(modelId);

    this.setState({
      busy: true,
      activeModelId: modelId,
      lastError: null,
      statusLabel: isCached ? 'Scoring sentiment...' : 'Loading DistilBERT sentiment model...',
    });

    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      const msg: WorkerInboundMessage = {
        id,
        type: 'analyze-sentiment',
        modelId,
        texts,
      };
      worker.postMessage(msg);
    });
  }

  async extractEntities(text: string): Promise<{
    entities: EntitySpan[];
    device: ComputeDevice;
  }> {
    const worker = this.ensureWorker();
    const id = this.nextId('ner');
    const modelId = LOCAL_AI_MODELS.ner.id;
    const isCached = this.state.readyModels.includes(modelId);

    this.setState({
      busy: true,
      activeModelId: modelId,
      lastError: null,
      statusLabel: isCached ? 'Extracting entities...' : 'Loading BERT entity model...',
    });

    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      const msg: WorkerInboundMessage = {
        id,
        type: 'extract-entities',
        modelId,
        text,
      };
      worker.postMessage(msg);
    });
  }

  async embedTexts(texts: string[]): Promise<{
    embeddings: number[][];
    device: ComputeDevice;
  }> {
    const worker = this.ensureWorker();
    const id = this.nextId('emb');
    const modelId = LOCAL_AI_MODELS.embeddings.id;
    const isCached = this.state.readyModels.includes(modelId);

    this.setState({
      busy: true,
      activeModelId: modelId,
      lastError: null,
      statusLabel: isCached ? 'Computing embeddings...' : 'Loading MiniLM embedding model...',
    });

    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      const msg: WorkerInboundMessage = {
        id,
        type: 'embed-texts',
        modelId,
        texts,
      };
      worker.postMessage(msg);
    });
  }

  async clearCachedModels(): Promise<number> {
    let deleted = 0;
    if (typeof caches !== 'undefined') {
      const names = await caches.keys();
      for (const name of names) {
        if (name.includes('transformers') || name.includes('huggingface')) {
          const ok = await caches.delete(name);
          if (ok) deleted += 1;
        }
      }
    }
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.fileProgress.clear();
    this.setState({
      readyModels: [],
      busy: false,
      activeModelId: null,
      downloadProgress: null,
      lastError: null,
      statusLabel: 'Model cache cleared',
    });
    this.ensureWorker();
    return deleted;
  }
}

export const localAiClient = new LocalAiClientManager();

export function useLocalAiState(): LocalAiEngineState {
  const [state, setState] = useState<LocalAiEngineState>(() => localAiClient.getState());

  useEffect(() => {
    return localAiClient.subscribe(setState);
  }, []);

  return state;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < len; i += 1) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom > 0 ? dot / denom : 0;
}

/**
 * Decodes any browser supported audio or video file (MP3, WAV, M4A, OGG, WebM, MP4)
 * into a 16 kHz mono Float32Array PCM buffer required by Whisper ONNX models.
 */
export async function decodeFileToMono16kPcm(file: Blob): Promise<{
  pcm: Float32Array;
  durationSec: number;
}> {
  const arrayBuffer = await file.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const targetRate = 16000;
    const frameCount = Math.max(1, Math.ceil(decoded.duration * targetRate));
    const offline = new OfflineAudioContext(1, frameCount, targetRate);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start(0);
    const rendered = await offline.startRendering();
    return {
      pcm: new Float32Array(rendered.getChannelData(0)),
      durationSec: decoded.duration,
    };
  } finally {
    await ctx.close().catch(() => {});
  }
}
