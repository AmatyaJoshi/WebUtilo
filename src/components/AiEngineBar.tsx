import React, { useState } from 'react';
import { Cpu, Square, Trash2 } from 'lucide-react';
import { localAiClient, useLocalAiState } from '../lib/localAiClient';
import { formatBytes } from '../tools/types';

interface AiEngineBarProps {
  modelId: string;
  modelLabel: string;
  approxSize: string;
  allowStop?: boolean;
  onStop?: () => void;
}

export const AiEngineBar: React.FC<AiEngineBarProps> = ({
  modelId,
  modelLabel,
  approxSize,
  allowStop = false,
  onStop,
}) => {
  const ai = useLocalAiState();
  const [clearing, setClearing] = useState(false);

  const isThisModelReady = ai.readyModels.includes(modelId);
  const isDownloadingThis = ai.downloadProgress?.modelId === modelId;
  const hardwareLabel =
    ai.device === 'webgpu'
      ? 'WebGPU'
      : ai.device === 'wasm'
        ? 'WASM CPU'
        : 'Checking device';

  const handleClearCache = async () => {
    setClearing(true);
    try {
      await localAiClient.clearCachedModels();
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200/90 bg-slate-50/80 px-4 py-2.5 text-xs dark:border-slate-800 dark:bg-[#0B0E18]">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
            <Cpu className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
            {modelLabel}
          </span>
          <span className="text-slate-300 dark:text-slate-600">·</span>
          <span className="font-mono text-[11px] tabular-nums">{hardwareLabel}</span>
          <span className="text-slate-300 dark:text-slate-600">·</span>
          <span className="font-mono text-[11px] tabular-nums text-emerald-700 dark:text-emerald-400">
            {isThisModelReady ? 'Cached locally' : `${approxSize} local cache`}
          </span>
          <span className="hidden text-slate-300 sm:inline dark:text-slate-600">·</span>
          <span className="hidden text-[11px] text-slate-500 sm:inline dark:text-slate-400">
            {ai.statusLabel}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {allowStop && ai.busy && (
            <button
              type="button"
              onClick={() => {
                localAiClient.cancelGeneration();
                onStop?.();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-950/50 dark:text-rose-300"
            >
              <Square className="h-3 w-3 fill-current" />
              Stop
            </button>
          )}
          <button
            type="button"
            disabled={ai.busy || clearing}
            onClick={handleClearCache}
            title="Clear cached AI model weights from browser storage"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-slate-300 hover:text-slate-900 disabled:opacity-45 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:text-white"
          >
            <Trash2 className="h-3 w-3" />
            {clearing ? 'Clearing...' : 'Clear Cache'}
          </button>
        </div>
      </div>

      {isDownloadingThis && ai.downloadProgress && (
        <div className="mt-2.5 space-y-1.5">
          <div className="flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-400">
            <span className="truncate">Caching {ai.downloadProgress.file}</span>
            <span className="shrink-0 font-semibold text-indigo-700 dark:text-indigo-300">
              {ai.downloadProgress.percent}%
              {ai.downloadProgress.total > 0
                ? ` · ${formatBytes(ai.downloadProgress.loaded)} / ${formatBytes(ai.downloadProgress.total)}`
                : ''}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-indigo-600 transition-all duration-150 dark:bg-indigo-400"
              style={{ width: `${Math.max(3, ai.downloadProgress.percent)}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
