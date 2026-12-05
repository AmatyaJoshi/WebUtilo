import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Check,
  ClipboardList,
  Copy,
  Download,
  Eye,
  FileSearch,
  Sparkles,
  Tag,
} from 'lucide-react';
import { AiEngineBar } from '../../components/AiEngineBar';
import {
  LOCAL_AI_MODELS,
  cosineSimilarity,
  localAiClient,
  useLocalAiState,
  type EntitySpan,
} from '../../lib/localAiClient';
import { extractStructuredPdfText, loadPdfJsDocument } from '../pdfHelper';
import { FileDropzone, formatBytes, triggerDownload, type ToolComponentProps } from '../types';

/* ============================================================================
   7. AI IMAGE CAPTION & ALT TEXT GENERATOR (ViT GPT2)
   ============================================================================ */
function buildSeoKeywords(caption: string): string[] {
  const stop = new Set([
    'a', 'an', 'the', 'of', 'in', 'on', 'at', 'to', 'with', 'and', 'or', 'is', 'are', 'for', 'by', 'from', 'that', 'this', 'its', 'it', 'near', 'next', 'front',
  ]);
  const words = caption
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !stop.has(w));
  return Array.from(new Set(words)).slice(0, 8);
}

export const AiImageCaptionerTool: React.FC<ToolComponentProps> = () => {
  const ai = useLocalAiState();
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [rawCaption, setRawCaption] = useState('');
  const [altText, setAltText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const keywords = useMemo(() => buildSeoKeywords(altText || rawCaption), [altText, rawCaption]);

  const handleFiles = (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError(null);
    setRawCaption('');
    setAltText('');
    setFile(f);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(f));
  };

  const handleAnalyze = async () => {
    if (!previewUrl || ai.busy) return;
    setError(null);
    try {
      const res = await localAiClient.captionImage(previewUrl);
      const formatted = res.caption
        ? res.caption.charAt(0).toUpperCase() + res.caption.slice(1).replace(/\.?$/, '.')
        : '';
      setRawCaption(formatted);
      setAltText(formatted);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image captioning failed.');
    }
  };

  const handleCopy = async (key: string, text: string) => {
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const htmlSnippet = altText
    ? `<img src="${file?.name || 'image.jpg'}" alt="${altText.replace(/"/g, '&quot;')}" loading="lazy" />`
    : '';

  return (
    <div className="space-y-5">
      <AiEngineBar
        modelId={LOCAL_AI_MODELS.caption.id}
        modelLabel={LOCAL_AI_MODELS.caption.label}
        approxSize={LOCAL_AI_MODELS.caption.approxSize}
      />

      <FileDropzone
        accept="image/png,image/jpeg,image/webp"
        label="Drop a photo, product shot, or illustration to generate captions and SEO alt text"
        hint="Runs ViT GPT2 vision analysis locally in your browser with zero uploads"
        onFiles={handleFiles}
      />

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-300">
          {error}
        </div>
      )}

      {previewUrl && (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="truncate font-semibold text-slate-900 dark:text-white">
                {file?.name}
              </span>
              {file && (
                <span className="font-mono text-[11px] tabular-nums text-slate-500">
                  {formatBytes(file.size)}
                </span>
              )}
            </div>
            <div className="flex min-h-[240px] items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#080C17]">
              <img
                src={previewUrl}
                alt="Preview for AI captioning"
                className="max-h-[340px] w-auto rounded-lg object-contain"
              />
            </div>
            <button
              type="button"
              disabled={ai.busy}
              onClick={handleAnalyze}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-500 disabled:opacity-50"
            >
              <Eye className="h-3.5 w-3.5" />
              {ai.busy ? 'Analyzing image...' : rawCaption ? 'Regenerate Caption' : 'Generate Caption & Alt Text'}
            </button>
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="ai-alt-text" className="font-semibold text-slate-800 dark:text-slate-200">
                  Accessible Alt Text &amp; Caption
                </label>
                <button
                  type="button"
                  disabled={!altText}
                  onClick={() => handleCopy('alt', altText)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-indigo-400 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  {copiedKey === 'alt' ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                  {copiedKey === 'alt' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <textarea
                id="ai-alt-text"
                rows={4}
                value={altText}
                onChange={(e) => setAltText(e.target.value)}
                placeholder="Generated scene description and WCAG alt text will appear here..."
                className="w-full rounded-xl border border-slate-200 bg-white p-3.5 text-sm leading-relaxed text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-800 dark:bg-[#0B0F1A] dark:text-slate-100"
              />
            </div>

            {htmlSnippet && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">HTML Tag</span>
                  <button
                    type="button"
                    onClick={() => handleCopy('html', htmlSnippet)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    {copiedKey === 'html' ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                    {copiedKey === 'html' ? 'Copied' : 'Copy HTML'}
                  </button>
                </div>
                <pre className="overflow-x-auto rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] text-slate-800 dark:border-slate-800 dark:bg-[#080C17] dark:text-slate-300">
                  {htmlSnippet}
                </pre>
              </div>
            )}

            {keywords.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                    <Tag className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                    Suggested Keywords
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy('tags', keywords.join(', '))}
                    className="text-[11px] font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    {copiedKey === 'tags' ? 'Copied' : 'Copy list'}
                  </button>
                </div>
                <p className="font-mono text-xs text-slate-600 dark:text-slate-300">
                  {keywords.join(' · ')}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
   8. AI SENTIMENT & NAMED ENTITY ANALYZER (DistilBERT + BERT NER)
   ============================================================================ */
const SAMPLE_ANALYSIS_TEXT =
  'Quarterly adoption accelerated strongly across London and San Francisco after Elena Vance led the WebUtilo enterprise rollout for Northstar Systems. Customers praised the instant local speed, though a few teams requested bulk export presets before Q4.';

const ENTITY_LABELS: Record<string, { label: string; color: string }> = {
  PER: { label: 'Person', color: 'text-indigo-700 dark:text-indigo-300' },
  ORG: { label: 'Organization', color: 'text-emerald-700 dark:text-emerald-300' },
  LOC: { label: 'Location', color: 'text-sky-700 dark:text-sky-300' },
  MISC: { label: 'Topic', color: 'text-amber-700 dark:text-amber-300' },
};

export const AiSentimentEntityTool: React.FC<ToolComponentProps> = () => {
  const ai = useLocalAiState();
  const [text, setText] = useState(SAMPLE_ANALYSIS_TEXT);
  const [mode, setMode] = useState<'sentiment' | 'entities'>('sentiment');
  const [overall, setOverall] = useState<{ label: string; score: number } | null>(null);
  const [sentences, setSentences] = useState<{ text: string; label: string; score: number }[]>([]);
  const [entities, setEntities] = useState<EntitySpan[]>([]);
  const [error, setError] = useState<string | null>(null);

  const activeModel = mode === 'sentiment' ? LOCAL_AI_MODELS.sentiment : LOCAL_AI_MODELS.ner;

  const handleAnalyze = async () => {
    const clean = text.trim();
    if (!clean || ai.busy) return;
    setError(null);

    try {
      if (mode === 'sentiment') {
        const parts = clean
          .split(/(?<=[.!?])\s+/)
          .map((s) => s.trim())
          .filter((s) => s.length > 3)
          .slice(0, 12);
        const batch = [clean, ...parts];
        const res = await localAiClient.analyzeSentiment(batch);
        setOverall(res.results[0] || null);
        setSentences(
          parts.map((sentence, idx) => ({
            text: sentence,
            label: res.results[idx + 1]?.label || 'NEUTRAL',
            score: res.results[idx + 1]?.score ?? 0,
          }))
        );
      } else {
        const res = await localAiClient.extractEntities(clean);
        setEntities(res.entities);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Local text analysis failed.');
    }
  };

  return (
    <div className="space-y-5">
      <AiEngineBar
        modelId={activeModel.id}
        modelLabel={activeModel.label}
        approxSize={activeModel.approxSize}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setMode('sentiment')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              mode === 'sentiment'
                ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-800 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            Sentiment Scoring
          </button>
          <button
            type="button"
            onClick={() => setMode('entities')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              mode === 'entities'
                ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-800 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            Named Entities (NER)
          </button>
        </div>

        <button
          type="button"
          disabled={!text.trim() || ai.busy}
          onClick={handleAnalyze}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-500 disabled:opacity-50"
        >
          <Activity className="h-3.5 w-3.5" />
          {ai.busy ? 'Analyzing...' : mode === 'sentiment' ? 'Analyze Sentiment' : 'Extract Entities'}
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="ai-sent-input" className="font-semibold text-slate-800 dark:text-slate-200">
              Source Text
            </label>
            <button
              type="button"
              onClick={() => setText('')}
              className="text-[11px] text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            >
              Clear
            </button>
          </div>
          <textarea
            id="ai-sent-input"
            rows={10}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste customer feedback, press releases, support tickets, or executive memos..."
            className="w-full rounded-xl border border-slate-200 bg-white p-3.5 text-sm leading-relaxed text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-800 dark:bg-[#080C17] dark:text-slate-100"
          />
        </div>

        <div className="space-y-3">
          <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
            {mode === 'sentiment' ? 'Polarity & Confidence Breakdown' : 'Extracted People, Orgs & Places'}
          </span>

          {mode === 'sentiment' ? (
            <div className="min-h-[244px] space-y-4 rounded-xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-[#0B0F1A]">
              {overall ? (
                <>
                  <div className="space-y-1.5 border-b border-slate-200 pb-3.5 dark:border-slate-800">
                    <div className="flex items-baseline justify-between">
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Overall Document Tone
                      </span>
                      <span
                        className={`font-mono text-sm font-bold tabular-nums ${
                          overall.label === 'POSITIVE'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {overall.label} · {Math.round(overall.score * 100)}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <div
                        className={`h-full rounded-full ${
                          overall.label === 'POSITIVE' ? 'bg-emerald-500' : 'bg-rose-500'
                        }`}
                        style={{ width: `${Math.round(overall.score * 100)}%` }}
                      />
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {sentences.map((item, idx) => (
                      <div key={idx} className="space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            Sentence {idx + 1}
                          </span>
                          <span
                            className={`font-mono text-[11px] font-semibold tabular-nums ${
                              item.label === 'POSITIVE'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {item.label} · {Math.round(item.score * 100)}%
                          </span>
                        </div>
                        <p className="leading-relaxed text-slate-700 dark:text-slate-300">
                          {item.text}
                        </p>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-xs text-slate-400 dark:text-slate-500">
                  Run Sentiment Scoring to inspect document polarity and sentence confidence locally.
                </p>
              )}
            </div>
          ) : (
            <div className="min-h-[244px] space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-[#0B0F1A]">
              {entities.length > 0 ? (
                <div className="divide-y divide-slate-200/80 dark:divide-slate-800">
                  {entities.map((ent, idx) => {
                    const meta = ENTITY_LABELS[ent.entity] || {
                      label: ent.entity,
                      color: 'text-slate-700 dark:text-slate-300',
                    };
                    return (
                      <div key={idx} className="flex items-center justify-between gap-3 py-2 text-xs">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {ent.word}
                        </span>
                        <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
                          <span className={`font-semibold ${meta.color}`}>{meta.label}</span>
                          <span className="text-slate-400">{Math.round(ent.score * 100)}%</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-400 dark:text-slate-500">
                  Run Named Entities to extract people, organizations, and locations locally with BERT NER.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   9. AI SEMANTIC DOCUMENT SEARCH & SIMILARITY (MiniLM L6 v2 Embeddings)
   ============================================================================ */
const SAMPLE_CORPUS = `All PDF, image, audio, and video processing on WebUtilo executes strictly inside local browser memory with zero bytes uploaded to cloud storage.

Annual enterprise security audits verify that customer contracts and source code never traverse external inference APIs when using local WebGPU models.

WebUtilo supports instant export of Whisper audio transcripts into SRT and WebVTT subtitle tracks with clickable timestamp playback.

Passport photo sheets render at 300 DPI for US 2x2 inch, UK and EU 35x45 mm, and Canadian 50x70 mm specifications on standard 4x6 photo paper.`;

export const AiSemanticSearchTool: React.FC<ToolComponentProps> = () => {
  const ai = useLocalAiState();
  const [corpus, setCorpus] = useState(SAMPLE_CORPUS);
  const [query, setQuery] = useState('How are subtitles exported from voice recordings?');
  const [ranked, setRanked] = useState<{ text: string; score: number; index: number }[]>([]);
  const [extracting, setExtracting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const paragraphs = useMemo(
    () =>
      corpus
        .split(/\n{2,}/)
        .map((p) => p.replace(/\s+/g, ' ').trim())
        .filter((p) => p.length > 15)
        .slice(0, 40),
    [corpus]
  );

  const handleFiles = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError(null);
    setExtracting(true);
    try {
      if (f.name.toLowerCase().endsWith('.pdf') || f.type === 'application/pdf') {
        const pdfDoc = await loadPdfJsDocument(f);
        const pages = await extractStructuredPdfText(pdfDoc);
        const text = pages.map((p) => p.lines.join(' ')).join('\n\n');
        setCorpus(text);
      } else {
        setCorpus(await f.text());
      }
      setRanked([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read file.');
    } finally {
      setExtracting(false);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim() || paragraphs.length === 0 || ai.busy) return;
    setError(null);
    try {
      const res = await localAiClient.embedTexts([query.trim(), ...paragraphs]);
      const queryVec = res.embeddings[0];
      const scored = paragraphs
        .map((text, idx) => ({
          text,
          index: idx + 1,
          score: cosineSimilarity(queryVec, res.embeddings[idx + 1] || []),
        }))
        .sort((a, b) => b.score - a.score);
      setRanked(scored);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Semantic search failed.');
    }
  };

  return (
    <div className="space-y-5">
      <AiEngineBar
        modelId={LOCAL_AI_MODELS.embeddings.id}
        modelLabel={LOCAL_AI_MODELS.embeddings.label}
        approxSize={LOCAL_AI_MODELS.embeddings.approxSize}
      />

      <FileDropzone
        accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown"
        label="Drop a PDF, TXT, or Markdown file to index paragraphs, or paste passages below"
        hint="Computes 384 dimensional vector embeddings locally with MiniLM L6 (23 MB)"
        onFiles={handleFiles}
      />

      {extracting && (
        <p className="text-xs font-medium text-indigo-600 dark:text-indigo-300">
          Extracting passages locally...
        </p>
      )}

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-300">
          {error}
        </div>
      )}

      <form onSubmit={handleSearch} className="flex flex-col gap-2.5 sm:flex-row">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ask a natural language question to rank matching passages..."
          className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-800 dark:bg-[#080C17] dark:text-white"
        />
        <button
          type="submit"
          disabled={!query.trim() || paragraphs.length === 0 || ai.busy}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-500 disabled:opacity-50"
        >
          <FileSearch className="h-3.5 w-3.5" />
          {ai.busy ? 'Ranking...' : `Search ${paragraphs.length} Passages`}
        </button>
      </form>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="ai-corpus-input" className="font-semibold text-slate-800 dark:text-slate-200">
              Document Passages (blank line separated)
            </label>
            <span className="font-mono text-[11px] tabular-nums text-slate-500">
              {paragraphs.length} chunks
            </span>
          </div>
          <textarea
            id="ai-corpus-input"
            rows={11}
            value={corpus}
            onChange={(e) => setCorpus(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white p-3.5 text-xs leading-relaxed text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-800 dark:bg-[#080C17] dark:text-slate-100"
          />
        </div>

        <div className="space-y-2">
          <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
            Ranked Semantic Matches
          </span>
          <div className="max-h-[292px] space-y-2.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-[#0B0F1A]">
            {ranked.length > 0 ? (
              ranked.map((item, idx) => {
                const pct = Math.max(0, Math.min(100, Math.round(item.score * 100)));
                return (
                  <div
                    key={item.index}
                    className="rounded-lg border border-slate-200/90 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900/70"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Rank #{idx + 1} · Passage {item.index}
                      </span>
                      <span className="font-mono text-[11px] font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                        {pct}% match
                      </span>
                    </div>
                    <p className="mt-1.5 leading-relaxed text-slate-800 dark:text-slate-200">
                      {item.text}
                    </p>
                  </div>
                );
              })
            ) : (
              <p className="text-xs text-slate-400 dark:text-slate-500">
                Matches rank by meaning rather than exact keywords using local vector cosine similarity.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   10. AI MEETING NOTES & ACTION ITEMS EXTRACTOR (Shared Qwen2.5 0.5B)
   ============================================================================ */
type NotesFormat = 'minutes' | 'actions' | 'followup';

const SAMPLE_MEETING_NOTES = `Alex: Let's review the enterprise onboarding release for Tuesday.
Priya: Security signoff for local WebGPU inference is done. Docs still need an updated offline cache note by Monday 3 PM.
Marcus: I will finalize the Dodo Payments webhook test suite and share the staging link with QA tomorrow morning.
Alex: Great. Decision confirmed: we ship all ten local AI tools behind the AI Tools tab with zero server uploads.`;

export const AiMeetingNotesTool: React.FC<ToolComponentProps> = () => {
  const ai = useLocalAiState();
  const [transcript, setTranscript] = useState(SAMPLE_MEETING_NOTES);
  const [format, setFormat] = useState<NotesFormat>('minutes');
  const [output, setOutput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleFiles = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError(null);
    const raw = await f.text();
    // Strip SRT/VTT numeric indices and timestamp lines cleanly
    const cleaned = raw
      .replace(/^WEBVTT\s*/i, '')
      .replace(/^\d+\s*$/gm, '')
      .replace(/^\d{2}:\d{2}:\d{2}[.,]\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}[.,]\d{3}.*$/gm, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    setTranscript(cleaned);
  };

  const handleGenerate = async () => {
    if (!transcript.trim() || ai.busy) return;
    setError(null);
    setOutput('');

    const prompts: Record<NotesFormat, string> = {
      minutes:
        'Produce clean executive meeting minutes with three headings: Summary, Decisions Made, and Action Items (Owner and Deliverable). Be factual and concise.',
      actions:
        'Extract a clean checklist of every action item, owner, and deadline mentioned in these notes. Return only the structured checklist.',
      followup:
        'Draft a concise, executive follow up email recapping decisions and next steps from these meeting notes. Keep tone clear and professional.',
    };

    let acc = '';
    try {
      await localAiClient.generateText({
        messages: [
          {
            role: 'system',
            content:
              'You are an executive operations assistant running locally. Stay strictly grounded in the provided notes and never invent names or dates.',
          },
          {
            role: 'user',
            content: `${prompts[format]}\n\nMeeting Notes:\n${transcript.slice(0, 5800)}`,
          },
        ],
        maxNewTokens: 480,
        temperature: 0.2,
        onToken: (tok) => {
          acc += tok;
          setOutput(acc);
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Meeting summary failed.');
    }
  };

  const handleCopy = async () => {
    if (!output) return;
    await navigator.clipboard.writeText(output);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    if (!output) return;
    triggerDownload(
      new Blob([`# Meeting Notes\n\n${output}\n`], { type: 'text/markdown;charset=utf-8' }),
      'meeting-notes.md'
    );
  };

  return (
    <div className="space-y-5">
      <AiEngineBar
        modelId={LOCAL_AI_MODELS.text.id}
        modelLabel={LOCAL_AI_MODELS.text.label}
        approxSize={LOCAL_AI_MODELS.text.approxSize}
        allowStop
      />

      <FileDropzone
        accept=".txt,.md,.srt,.vtt,text/plain,text/markdown,text/vtt"
        label="Drop a transcript (.TXT, .MD, .SRT, .VTT) or paste raw meeting notes below"
        hint="Shares the cached Qwen2.5 0.5B model for private local meeting recaps"
        onFiles={handleFiles}
      />

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900">
          {(
            [
              { id: 'minutes', label: 'Executive Minutes' },
              { id: 'actions', label: 'Action Checklist' },
              { id: 'followup', label: 'Follow Up Email' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFormat(item.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                format === item.id
                  ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={!transcript.trim() || ai.busy}
          onClick={handleGenerate}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-500 disabled:opacity-50"
        >
          <ClipboardList className="h-3.5 w-3.5" />
          {ai.busy ? 'Extracting...' : 'Generate Notes'}
        </button>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-2">
          <label htmlFor="ai-meeting-input" className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
            Transcript or Rough Notes
          </label>
          <textarea
            id="ai-meeting-input"
            rows={11}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder="Paste call notes, Whisper transcripts, or drop an SRT/VTT file above..."
            className="w-full rounded-xl border border-slate-200 bg-white p-3.5 text-sm leading-relaxed text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-800 dark:bg-[#080C17] dark:text-slate-100"
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
              <Sparkles className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              Structured Output
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!output}
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-indigo-400 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                disabled={!output}
                onClick={handleDownload}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-indigo-400 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Download className="h-3 w-3" />
                .MD
              </button>
            </div>
          </div>
          <div className="min-h-[268px] whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-sm leading-relaxed text-slate-800 dark:border-slate-800 dark:bg-[#0B0F1A] dark:text-slate-200">
            {output || (
              <span className="text-slate-400 dark:text-slate-500">
                Decisions, action items, and follow up emails stream locally here with zero uploads.
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
