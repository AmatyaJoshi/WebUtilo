import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createWorker } from 'tesseract.js';
import {
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  Mic,
  MicOff,
  ScanText,
  SlidersHorizontal,
  Square,
  Wand2,
} from 'lucide-react';
import { AiEngineBar } from '../../components/AiEngineBar';
import {
  LOCAL_AI_MODELS,
  decodeFileToMono16kPcm,
  localAiClient,
  useLocalAiState,
} from '../../lib/localAiClient';
import { loadPdfJsDocument, renderPdfPageToCanvas } from '../pdfHelper';
import { FileDropzone, formatBytes, triggerDownload, type ToolComponentProps } from '../types';

/* ============================================================================
   4. AI NEURAL BACKGROUND REMOVER (BRIA RMBG-1.4 ONNX)
   ============================================================================ */
type BackdropMode = 'transparent' | 'white' | 'obsidian' | 'soft-gray' | 'custom';

export const AiBackgroundRemoverTool: React.FC<ToolComponentProps> = () => {
  const ai = useLocalAiState();
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [imgDims, setImgDims] = useState<{ w: number; h: number } | null>(null);
  const [maskResult, setMaskResult] = useState<{ mask: Uint8Array; width: number; height: number } | null>(
    null
  );
  const [backdrop, setBackdrop] = useState<BackdropMode>('transparent');
  const [customColor, setCustomColor] = useState('#2563EB');
  const [feather, setFeather] = useState(1);
  const [splitPos, setSplitPos] = useState(50);
  const [compositeUrl, setCompositeUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const imgElementRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    return () => {
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    };
  }, [sourceUrl]);

  useEffect(() => {
    return () => {
      if (compositeUrl) URL.revokeObjectURL(compositeUrl);
    };
  }, [compositeUrl]);

  const handleFiles = (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setError(null);
    setMaskResult(null);
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    const nextUrl = URL.createObjectURL(file);
    setSourceFile(file);
    setSourceUrl(nextUrl);

    const img = new Image();
    img.onload = () => {
      imgElementRef.current = img;
      setImgDims({ w: img.naturalWidth, h: img.naturalHeight });
    };
    img.src = nextUrl;
  };

  const handleSegment = async () => {
    if (!sourceUrl || ai.busy) return;
    setError(null);
    try {
      const res = await localAiClient.removeBackground(sourceUrl);
      setMaskResult({ mask: res.mask, width: res.width, height: res.height });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Background segmentation failed.');
    }
  };

  // Re-composite whenever mask, backdrop, custom color, or feather changes
  useEffect(() => {
    const img = imgElementRef.current;
    if (!maskResult || !img) return;

    const { mask, width, height } = maskResult;
    const fgCanvas = document.createElement('canvas');
    fgCanvas.width = width;
    fgCanvas.height = height;
    const fgCtx = fgCanvas.getContext('2d');
    if (!fgCtx) return;

    fgCtx.drawImage(img, 0, 0, width, height);
    const imageData = fgCtx.getImageData(0, 0, width, height);
    const pixels = imageData.data;

    // Mask may be 1-channel or 4-channel depending on RawImage resize output; stride safely
    const stride = Math.max(1, Math.floor(mask.length / (width * height)));
    const gamma = 1 + (feather - 1) * 0.18;

    for (let i = 0, p = 0; i < width * height; i += 1, p += 4) {
      const rawAlpha = mask[i * stride] ?? 0;
      const adjusted =
        feather === 0
          ? rawAlpha > 128
            ? 255
            : 0
          : Math.max(0, Math.min(255, Math.round(Math.pow(rawAlpha / 255, gamma) * 255)));
      pixels[p + 3] = adjusted;
    }
    fgCtx.putImageData(imageData, 0, 0);

    const outCanvas = document.createElement('canvas');
    outCanvas.width = width;
    outCanvas.height = height;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) return;

    if (backdrop !== 'transparent') {
      outCtx.fillStyle =
        backdrop === 'white'
          ? '#FFFFFF'
          : backdrop === 'obsidian'
            ? '#0B0F1A'
            : backdrop === 'soft-gray'
              ? '#F1F5F9'
              : customColor;
      outCtx.fillRect(0, 0, width, height);
    }

    if (feather > 1) {
      outCtx.filter = `blur(${(feather - 1) * 0.35}px)`;
    }
    outCtx.drawImage(fgCanvas, 0, 0);
    outCtx.filter = 'none';

    outCanvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      setCompositeUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
    }, 'image/png');
  }, [maskResult, backdrop, customColor, feather]);

  const handleExport = (format: 'png' | 'webp') => {
    if (!compositeUrl || !maskResult) return;
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = maskResult.width;
      canvas.height = maskResult.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);
      canvas.toBlob(
        (blob) => {
          if (!blob) return;
          const base = sourceFile?.name.replace(/\.[^.]+$/, '') || 'cutout';
          triggerDownload(blob, `${base}-ai-nobg.${format}`);
        },
        format === 'png' ? 'image/png' : 'image/webp',
        0.94
      );
    };
    img.src = compositeUrl;
  };

  return (
    <div className="space-y-5">
      <AiEngineBar
        modelId={LOCAL_AI_MODELS.rmbg.id}
        modelLabel={LOCAL_AI_MODELS.rmbg.label}
        approxSize={LOCAL_AI_MODELS.rmbg.approxSize}
      />

      <FileDropzone
        accept="image/png,image/jpeg,image/webp"
        label="Drop a portrait, product photo, pet, or logo for neural background removal"
        hint="Runs BRIA RMBG 1.4 neural segmentation locally with clean edge matting"
        onFiles={handleFiles}
      />

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-300">
          {error}
        </div>
      )}

      {sourceUrl && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <ImageIcon className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              <span className="font-medium text-slate-900 dark:text-white">{sourceFile?.name}</span>
              {imgDims && (
                <span className="font-mono text-[11px] tabular-nums text-slate-500">
                  · {imgDims.w}×{imgDims.h}px
                </span>
              )}
              {sourceFile && (
                <span className="font-mono text-[11px] tabular-nums text-slate-500">
                  · {formatBytes(sourceFile.size)}
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={ai.busy}
              onClick={handleSegment}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-500 disabled:opacity-50"
            >
              <Wand2 className="h-3.5 w-3.5" />
              {ai.busy ? 'Removing background...' : maskResult ? 'Run Cutout Again' : 'Remove Background'}
            </button>
          </div>

          {/* Interactive Before / After Comparison Canvas */}
          <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
            <div
              className="relative flex min-h-[280px] max-h-[480px] items-center justify-center overflow-hidden select-none"
              style={{
                backgroundImage:
                  'linear-gradient(45deg, rgba(148,163,184,0.18) 25%, transparent 25%), linear-gradient(-45deg, rgba(148,163,184,0.18) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(148,163,184,0.18) 75%), linear-gradient(-45deg, transparent 75%, rgba(148,163,184,0.18) 75%)',
                backgroundSize: '20px 20px',
                backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
              }}
            >
              {compositeUrl ? (
                <div className="relative inline-block max-h-[460px]">
                  <img
                    src={compositeUrl}
                    alt="AI Cutout Result"
                    className="block max-h-[460px] w-auto object-contain"
                  />
                  <div
                    className="pointer-events-none absolute inset-0 overflow-hidden"
                    style={{ clipPath: `inset(0 ${100 - splitPos}% 0 0)` }}
                  >
                    <img
                      src={sourceUrl}
                      alt="Original Photo"
                      className="block h-full w-full object-contain"
                    />
                  </div>
                  <div
                    className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.6)]"
                    style={{ left: `${splitPos}%` }}
                  />
                </div>
              ) : (
                <img
                  src={sourceUrl}
                  alt="Uploaded preview"
                  className="max-h-[460px] w-auto object-contain"
                />
              )}
            </div>

            {compositeUrl && (
              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-[#0B0F1A]">
                <div className="flex min-w-[200px] flex-1 items-center gap-3">
                  <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Before / After
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={splitPos}
                    onChange={(e) => setSplitPos(Number(e.target.value))}
                    className="flex-1 accent-indigo-600"
                    aria-label="Before and after split slider"
                  />
                  <span className="w-9 text-right font-mono text-[11px] tabular-nums text-slate-500">
                    {splitPos}%
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleExport('png')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download PNG
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport('webp')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <Download className="h-3.5 w-3.5" />
                    WebP
                  </button>
                </div>
              </div>
            )}
          </div>

          {maskResult && (
            <div className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 dark:border-slate-800 dark:bg-[#0B0F1A]">
              <div className="space-y-2">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Replacement Backdrop
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'transparent', label: 'Transparent' },
                      { id: 'white', label: 'White' },
                      { id: 'obsidian', label: 'Obsidian' },
                      { id: 'soft-gray', label: 'Studio Gray' },
                      { id: 'custom', label: 'Custom' },
                    ] as const
                  ).map((bg) => (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() => setBackdrop(bg.id)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                        backdrop === bg.id
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/50 dark:text-indigo-200'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      {bg.label}
                    </button>
                  ))}
                  {backdrop === 'custom' && (
                    <input
                      type="color"
                      value={customColor}
                      onChange={(e) => setCustomColor(e.target.value)}
                      aria-label="Custom background color"
                      className="h-7 w-9 cursor-pointer rounded border border-slate-300 bg-transparent"
                    />
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    Edge Feathering
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-slate-500">
                    {feather === 0 ? 'Hard Cutout' : `Level ${feather}`}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={4}
                  step={1}
                  value={feather}
                  onChange={(e) => setFeather(Number(e.target.value))}
                  className="w-full accent-indigo-600"
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

/* ============================================================================
   5. AI IMAGE & SCANNED PDF OCR (TESSERACT.JS WASM LSTM)
   ============================================================================ */
const OCR_LANGUAGES = [
  { code: 'eng', label: 'English' },
  { code: 'hin', label: 'Hindi' },
  { code: 'spa', label: 'Spanish' },
  { code: 'fra', label: 'French' },
  { code: 'deu', label: 'German' },
  { code: 'ita', label: 'Italian' },
  { code: 'por', label: 'Portuguese' },
  { code: 'jpn', label: 'Japanese' },
  { code: 'chi_sim', label: 'Chinese (Simplified)' },
  { code: 'kor', label: 'Korean' },
  { code: 'ara', label: 'Arabic' },
  { code: 'rus', label: 'Russian' },
];

export const AiImageOcrTool: React.FC<ToolComponentProps> = () => {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [pdfPageCount, setPdfPageCount] = useState<number>(0);
  const [maxPages, setMaxPages] = useState<number>(5);
  const [lang, setLang] = useState('eng');
  const [running, setRunning] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [progressStage, setProgressStage] = useState('Tesseract LSTM loads on demand');
  const [extractedText, setExtractedText] = useState('');
  const [confidence, setConfidence] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const wordCount = useMemo(() => {
    const t = extractedText.trim();
    return t ? t.split(/\s+/).length : 0;
  }, [extractedText]);

  const handleFiles = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError(null);
    setExtractedText('');
    setConfidence(null);
    setFile(f);

    if (previewUrl) URL.revokeObjectURL(previewUrl);

    const isPdf = f.name.toLowerCase().endsWith('.pdf') || f.type === 'application/pdf';
    if (isPdf) {
      setPreviewUrl(null);
      try {
        const pdfDoc = await loadPdfJsDocument(f);
        setPdfPageCount(pdfDoc.numPages);
        setMaxPages(Math.min(pdfDoc.numPages, 5));
        const { canvas } = await renderPdfPageToCanvas(pdfDoc, 1, 1.2);
        canvas.toBlob((blob) => {
          if (blob) setPreviewUrl(URL.createObjectURL(blob));
        }, 'image/png');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to read PDF file.');
      }
    } else {
      setPdfPageCount(0);
      setPreviewUrl(URL.createObjectURL(f));
    }
  };

  const handleRunOcr = async () => {
    if (!file || running) return;
    setRunning(true);
    setError(null);
    setProgressPct(2);
    setProgressStage('Initializing Tesseract WASM LSTM worker...');

    let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
    try {
      worker = await createWorker(lang, 1, {
        logger: (m) => {
          if (typeof m.progress === 'number') {
            setProgressPct(Math.round(m.progress * 100));
          }
          if (m.status) {
            setProgressStage(m.status);
          }
        },
      });

      const isPdf = file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf';
      if (isPdf) {
        const pdfDoc = await loadPdfJsDocument(file);
        const total = Math.min(pdfDoc.numPages, Math.max(1, maxPages));
        const pageTexts: string[] = [];
        let confSum = 0;

        for (let p = 1; p <= total; p += 1) {
          setProgressStage(`Recognizing scanned PDF page ${p} of ${total}...`);
          const { canvas } = await renderPdfPageToCanvas(pdfDoc, p, 2.0);
          const { data } = await worker.recognize(canvas);
          pageTexts.push(`[Page ${p}]\n${data.text.trim()}`);
          confSum += data.confidence;
        }
        setExtractedText(pageTexts.join('\n\n'));
        setConfidence(Math.round(confSum / total));
      } else {
        const { data } = await worker.recognize(file);
        setExtractedText(data.text.trim());
        setConfidence(Math.round(data.confidence));
      }
      setProgressPct(100);
      setProgressStage('OCR complete (100% local)');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OCR recognition failed.');
    } finally {
      if (worker) {
        await worker.terminate().catch(() => {});
      }
      setRunning(false);
    }
  };

  const handleCopy = async () => {
    if (!extractedText) return;
    await navigator.clipboard.writeText(extractedText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = (ext: 'txt' | 'md') => {
    if (!extractedText) return;
    const base = file?.name.replace(/\.[^.]+$/, '') || 'ocr-extract';
    const blob = new Blob([extractedText], { type: 'text/plain;charset=utf-8' });
    triggerDownload(blob, `${base}-ocr.${ext}`);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-slate-200 bg-slate-50/90 px-4 py-3 text-xs dark:border-slate-800 dark:bg-[#0B0F1A]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-slate-700 dark:text-slate-300">
            <ScanText className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
            <span className="font-semibold text-slate-900 dark:text-white">
              Tesseract LSTM Neural OCR
            </span>
            <span className="text-slate-400">·</span>
            <span className="font-mono text-[11px] tabular-nums text-slate-500">WASM Worker</span>
            <span className="text-slate-400">·</span>
            <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
              $0 Cost · 0 Bytes Uploaded
            </span>
          </div>
          <span className="font-mono text-[11px] tabular-nums text-slate-500">
            {running ? `${progressPct}%` : progressStage}
          </span>
        </div>
        {running && (
          <div className="mt-2 space-y-1">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">{progressStage}</p>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-indigo-600 transition-all duration-150 dark:bg-indigo-400"
                style={{ width: `${Math.max(4, progressPct)}%` }}
              />
            </div>
          </div>
        )}
      </div>

      <FileDropzone
        accept="image/png,image/jpeg,image/webp,application/pdf,.pdf"
        label="Drop a screenshot, receipt, photo, or scanned PDF to extract editable text"
        hint="Supports JPG, PNG, WebP, and multipage scanned PDFs across 12 languages locally"
        onFiles={handleFiles}
      />

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
            Language
            <select
              value={lang}
              onChange={(e) => setLang(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              {OCR_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </label>

          {pdfPageCount > 0 && (
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
              Pages to OCR
              <input
                type="number"
                min={1}
                max={pdfPageCount}
                value={maxPages}
                onChange={(e) => setMaxPages(Math.max(1, Math.min(pdfPageCount, Number(e.target.value) || 1)))}
                className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono text-xs tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <span className="font-mono text-[11px] tabular-nums text-slate-500">
                of {pdfPageCount}
              </span>
            </label>
          )}
        </div>

        <button
          type="button"
          disabled={!file || running}
          onClick={handleRunOcr}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-500 disabled:opacity-50"
        >
          <ScanText className="h-3.5 w-3.5" />
          {running ? `Extracting (${progressPct}%)...` : 'Extract Text (OCR)'}
        </button>
      </div>

      {(previewUrl || extractedText) && (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="space-y-2">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Source Preview {pdfPageCount > 0 ? '(Page 1)' : ''}
            </span>
            <div className="flex min-h-[260px] items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#080C17]">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="OCR input preview"
                  className="max-h-[340px] w-auto rounded-lg object-contain"
                />
              ) : (
                <span className="text-xs text-slate-400">No preview available</span>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-800 dark:text-slate-200">Extracted Text</span>
                {confidence !== null && (
                  <span className="font-mono text-[11px] tabular-nums text-emerald-700 dark:text-emerald-400">
                    · {confidence}% confidence
                  </span>
                )}
                <span className="font-mono text-[11px] tabular-nums text-slate-500">
                  · {wordCount} words
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!extractedText}
                  onClick={() =>
                    setExtractedText((prev) =>
                      prev
                        .replace(/([^\n])\n([^\n])/g, '$1 $2')
                        .replace(/[ \t]{2,}/g, ' ')
                        .trim()
                    )
                  }
                  className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-indigo-400 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  Clean Breaks
                </button>
                <button
                  type="button"
                  disabled={!extractedText}
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-indigo-400 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  disabled={!extractedText}
                  onClick={() => handleDownload('txt')}
                  className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-indigo-400 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  .TXT
                </button>
                <button
                  type="button"
                  disabled={!extractedText}
                  onClick={() => handleDownload('md')}
                  className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-indigo-400 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  .MD
                </button>
              </div>
            </div>

            <textarea
              value={extractedText}
              onChange={(e) => setExtractedText(e.target.value)}
              rows={12}
              placeholder="Extracted OCR text will appear here so you can review, edit, copy, or export..."
              className="w-full rounded-xl border border-slate-200 bg-white p-3.5 text-sm leading-relaxed text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-800 dark:bg-[#0B0F1A] dark:text-slate-100"
            />
          </div>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
   6. AI AUDIO & SPEECH TRANSCRIBER (WHISPER TINY ONNX)
   ============================================================================ */
function formatTimestamp(sec: number, format: 'display' | 'srt' | 'vtt'): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const pad3 = (n: number) => String(n).padStart(3, '0');
  if (format === 'display') {
    return hrs > 0 ? `${pad2(hrs)}:${pad2(mins)}:${pad2(secs)}` : `${pad2(mins)}:${pad2(secs)}`;
  }
  const sep = format === 'srt' ? ',' : '.';
  return `${pad2(hrs)}:${pad2(mins)}:${pad2(secs)}${sep}${pad3(ms)}`;
}

export const AiAudioTranscriberTool: React.FC<ToolComponentProps> = () => {
  const ai = useLocalAiState();
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [durationSec, setDurationSec] = useState<number>(0);
  const [modelMode, setModelMode] = useState<'en' | 'multi'>('en');
  const [recording, setRecording] = useState(false);
  const [decoding, setDecoding] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [chunks, setChunks] = useState<{ text: string; timestamp: [number, number | null] }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedPartsRef = useRef<Blob[]>([]);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const activeModel = modelMode === 'en' ? LOCAL_AI_MODELS.whisperEn : LOCAL_AI_MODELS.whisperMulti;

  const setMediaSource = (file: File) => {
    setError(null);
    setTranscript('');
    setChunks([]);
    setAudioFile(file);
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(URL.createObjectURL(file));
  };

  const handleFiles = (files: File[]) => {
    const f = files[0];
    if (f) setMediaSource(f);
  };

  const handleToggleMic = async () => {
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }

    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordedPartsRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedPartsRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recordedPartsRef.current, { type: recorder.mimeType || 'audio/webm' });
        const recordedFile = new File([blob], `mic-recording-${Date.now()}.webm`, {
          type: blob.type,
        });
        setMediaSource(recordedFile);
      };

      recorder.start();
      setRecording(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? `Microphone permission denied or unavailable: ${err.message}`
          : 'Could not access microphone.'
      );
    }
  };

  const handleTranscribe = async () => {
    if (!audioFile || ai.busy || decoding) return;
    setError(null);
    setDecoding(true);

    try {
      const { pcm, durationSec: dur } = await decodeFileToMono16kPcm(audioFile);
      setDurationSec(dur);
      setDecoding(false);

      const res = await localAiClient.transcribeAudio({
        audio: pcm,
        modelId: activeModel.id,
      });
      setTranscript(res.text);
      setChunks(res.chunks);
    } catch (err) {
      setDecoding(false);
      setError(err instanceof Error ? err.message : 'Local Whisper transcription failed.');
    }
  };

  const seekTo = (sec: number) => {
    if (!audioRef.current) return;
    audioRef.current.currentTime = Math.max(0, sec);
    audioRef.current.play().catch(() => {});
  };

  const exportSubtitles = (format: 'txt' | 'srt' | 'vtt') => {
    if (!transcript && chunks.length === 0) return;
    const base = audioFile?.name.replace(/\.[^.]+$/, '') || 'transcript';

    if (format === 'txt') {
      triggerDownload(new Blob([transcript], { type: 'text/plain;charset=utf-8' }), `${base}.txt`);
      return;
    }

    const validChunks =
      chunks.length > 0
        ? chunks
        : [{ text: transcript, timestamp: [0, durationSec || 10] as [number, number] }];

    if (format === 'srt') {
      const srt = validChunks
        .map((c, idx) => {
          const start = c.timestamp[0] ?? 0;
          const end = c.timestamp[1] ?? start + 3;
          return `${idx + 1}\n${formatTimestamp(start, 'srt')} --> ${formatTimestamp(end, 'srt')}\n${c.text}\n`;
        })
        .join('\n');
      triggerDownload(new Blob([srt], { type: 'text/plain;charset=utf-8' }), `${base}.srt`);
      return;
    }

    const vtt = [
      'WEBVTT',
      '',
      ...validChunks.map((c) => {
        const start = c.timestamp[0] ?? 0;
        const end = c.timestamp[1] ?? start + 3;
        return `${formatTimestamp(start, 'vtt')} --> ${formatTimestamp(end, 'vtt')}\n${c.text}\n`;
      }),
    ].join('\n');
    triggerDownload(new Blob([vtt], { type: 'text/vtt;charset=utf-8' }), `${base}.vtt`);
  };

  const handleCopy = async () => {
    if (!transcript) return;
    await navigator.clipboard.writeText(transcript);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-5">
      <AiEngineBar
        modelId={activeModel.id}
        modelLabel={activeModel.label}
        approxSize={activeModel.approxSize}
      />

      <FileDropzone
        accept="audio/*,video/mp4,video/webm,.mp3,.wav,.m4a,.ogg,.webm,.mp4"
        label="Drop an audio or video file (MP3, WAV, M4A, OGG, WebM, MP4) or record live below"
        hint="Audio resamples locally to 16 kHz mono for Whisper Tiny transcription"
        onFiles={handleFiles}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setModelMode('en')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                modelMode === 'en'
                  ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Fast English (75 MB)
            </button>
            <button
              type="button"
              onClick={() => setModelMode('multi')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                modelMode === 'multi'
                  ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Multilingual (90 MB)
            </button>
          </div>

          <button
            type="button"
            onClick={handleToggleMic}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
              recording
                ? 'border-rose-500 bg-rose-600 text-white hover:bg-rose-500'
                : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
            }`}
          >
            {recording ? (
              <>
                <Square className="h-3 w-3 fill-current" />
                Stop Recording
              </>
            ) : (
              <>
                <Mic className="h-3.5 w-3.5" />
                Record Mic
              </>
            )}
          </button>
        </div>

        <button
          type="button"
          disabled={!audioFile || ai.busy || decoding || recording}
          onClick={handleTranscribe}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-500 disabled:opacity-50"
        >
          {recording ? <MicOff className="h-3.5 w-3.5" /> : <Wand2 className="h-3.5 w-3.5" />}
          {decoding
            ? 'Decoding audio...'
            : ai.busy
              ? 'Transcribing locally...'
              : 'Transcribe Audio'}
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-300">
          {error}
        </div>
      )}

      {audioUrl && (
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-[#0B0F1A]">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium text-slate-900 dark:text-white">{audioFile?.name}</span>
            {audioFile && (
              <span className="font-mono text-[11px] tabular-nums text-slate-500">
                {formatBytes(audioFile.size)}
                {durationSec > 0 ? ` · ${formatTimestamp(durationSec, 'display')}` : ''}
              </span>
            )}
          </div>
          <audio ref={audioRef} controls src={audioUrl} className="w-full" />
        </div>
      )}

      {(transcript || chunks.length > 0) && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Transcript &amp; Timestamped Subtitles
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={() => exportSubtitles('txt')}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Download className="h-3 w-3" />
                .TXT
              </button>
              <button
                type="button"
                onClick={() => exportSubtitles('srt')}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Download className="h-3 w-3" />
                .SRT
              </button>
              <button
                type="button"
                onClick={() => exportSubtitles('vtt')}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Download className="h-3 w-3" />
                .VTT
              </button>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-1.5">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Clickable Timestamped Segments
              </span>
              <div className="max-h-72 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-[#0B0F1A]">
                {chunks.length > 0 ? (
                  chunks.map((c, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => seekTo(c.timestamp[0] ?? 0)}
                      className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-white dark:hover:bg-slate-800/80"
                    >
                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-indigo-600 dark:text-indigo-400">
                        {formatTimestamp(c.timestamp[0] ?? 0, 'display')}
                      </span>
                      <span className="leading-relaxed text-slate-800 dark:text-slate-200">
                        {c.text}
                      </span>
                    </button>
                  ))
                ) : (
                  <p className="text-xs text-slate-500">Full transcript shown on the right.</p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Full Editable Transcript
              </span>
              <textarea
                value={transcript}
                onChange={(e) => setTranscript(e.target.value)}
                rows={11}
                className="w-full rounded-xl border border-slate-200 bg-white p-3.5 text-sm leading-relaxed text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-800 dark:bg-[#080C17] dark:text-slate-100"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
