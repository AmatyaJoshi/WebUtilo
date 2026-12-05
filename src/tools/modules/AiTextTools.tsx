import React, { useMemo, useState } from 'react';
import mammoth from 'mammoth';
import {
  ArrowLeftRight,
  Check,
  Code2,
  Copy,
  Download,
  FileText,
  Languages,
  MessageSquare,
  Send,
  Wand2,
} from 'lucide-react';
import { AiEngineBar } from '../../components/AiEngineBar';
import { LOCAL_AI_MODELS, localAiClient, useLocalAiState } from '../../lib/localAiClient';
import { extractStructuredPdfText, loadPdfJsDocument } from '../pdfHelper';
import { FileDropzone, formatBytes, triggerDownload, type ToolComponentProps } from '../types';

function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

function splitIntoChunks(text: string, maxChars = 4800): string[] {
  const clean = text.replace(/\r\n/g, '\n').trim();
  if (clean.length <= maxChars) return [clean];
  const chunks: string[] = [];
  let cursor = 0;
  while (cursor < clean.length && chunks.length < 4) {
    let end = Math.min(clean.length, cursor + maxChars);
    if (end < clean.length) {
      const newlineBreak = clean.lastIndexOf('\n', end);
      const periodBreak = clean.lastIndexOf('. ', end);
      const cut = Math.max(newlineBreak, periodBreak);
      if (cut > cursor + maxChars * 0.6) end = cut + 1;
    }
    chunks.push(clean.slice(cursor, end).trim());
    cursor = end;
  }
  return chunks.filter(Boolean);
}

/* ============================================================================
   1. AI PDF & DOCUMENT SUMMARIZER
   ============================================================================ */
type SummaryMode = 'tldr' | 'bullets' | 'detailed';

export const AiPdfSummarizerTool: React.FC<ToolComponentProps> = () => {
  const ai = useLocalAiState();
  const [sourceText, setSourceText] = useState('');
  const [docMeta, setDocMeta] = useState<{ name: string; pages?: number; size?: number } | null>(null);
  const [mode, setMode] = useState<SummaryMode>('bullets');
  const [summary, setSummary] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Grounded follow-up Q&A state
  const [question, setQuestion] = useState('');
  const [qaHistory, setQaHistory] = useState<{ q: string; a: string }[]>([]);
  const [streamingAnswer, setStreamingAnswer] = useState('');

  const wordCount = useMemo(() => countWords(sourceText), [sourceText]);

  const handleFiles = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setError(null);
    setExtracting(true);
    setSummary('');
    setQaHistory([]);

    try {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.pdf') || file.type === 'application/pdf') {
        const pdfDoc = await loadPdfJsDocument(file);
        const pages = await extractStructuredPdfText(pdfDoc);
        const text = pages
          .map((p) => `[Page ${p.pageNumber}]\n${p.lines.join('\n')}`)
          .join('\n\n')
          .trim();
        if (!text) {
          setError(
            'This PDF appears to be a scanned image without selectable text. Run it through AI Image OCR first, then paste the text here.'
          );
          return;
        }
        setSourceText(text);
        setDocMeta({ name: file.name, pages: pdfDoc.numPages, size: file.size });
      } else if (lower.endsWith('.docx')) {
        const arrayBuffer = await file.arrayBuffer();
        const result = await mammoth.extractRawText({ arrayBuffer });
        setSourceText(result.value.trim());
        setDocMeta({ name: file.name, size: file.size });
      } else {
        const text = await file.text();
        setSourceText(text.trim());
        setDocMeta({ name: file.name, size: file.size });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not extract text from the selected file.');
    } finally {
      setExtracting(false);
    }
  };

  const handleSummarize = async () => {
    if (!sourceText.trim()) return;
    setError(null);
    setSummary('');

    const modeInstructions: Record<SummaryMode, string> = {
      tldr: 'Write a crisp 2-3 sentence TL;DR executive summary capturing the core conclusion.',
      bullets: 'Summarize into 5 to 7 concise, factual bullet points highlighting key takeaways, dates, numbers, and decisions.',
      detailed: 'Write a structured detailed brief with a short overview paragraph followed by key themes and action items.',
    };

    try {
      const chunks = splitIntoChunks(sourceText, 4800);
      if (chunks.length === 1) {
        let acc = '';
        await localAiClient.generateText({
          messages: [
            {
              role: 'system',
              content:
                'You are a precise, factual document analyst running locally. Stay strictly grounded in the provided document and never invent details.',
            },
            {
              role: 'user',
              content: `${modeInstructions[mode]}\n\nDocument:\n${chunks[0]}`,
            },
          ],
          maxNewTokens: mode === 'tldr' ? 180 : mode === 'bullets' ? 360 : 520,
          temperature: 0.2,
          onToken: (tok) => {
            acc += tok;
            setSummary(acc);
          },
        });
      } else {
        const partialNotes: string[] = [];
        for (let i = 0; i < chunks.length; i += 1) {
          setSummary(`Analyzing section ${i + 1} of ${chunks.length} locally...`);
          const part = await localAiClient.generateText({
            messages: [
              {
                role: 'system',
                content: 'Extract the essential facts and key points from this document excerpt concisely.',
              },
              {
                role: 'user',
                content: `Excerpt ${i + 1}/${chunks.length}:\n${chunks[i]}`,
              },
            ],
            maxNewTokens: 200,
            temperature: 0.2,
          });
          partialNotes.push(`Section ${i + 1}: ${part.text}`);
        }

        let finalAcc = '';
        setSummary('');
        await localAiClient.generateText({
          messages: [
            {
              role: 'system',
              content:
                'Combine the section notes into one clean, unified summary without repeating points.',
            },
            {
              role: 'user',
              content: `${modeInstructions[mode]}\n\nSection Notes:\n${partialNotes.join('\n\n')}`,
            },
          ],
          maxNewTokens: mode === 'tldr' ? 200 : mode === 'bullets' ? 380 : 540,
          temperature: 0.2,
          onToken: (tok) => {
            finalAcc += tok;
            setSummary(finalAcc);
          },
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Summarization failed.');
    }
  };

  const handleAskQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if (!q || !sourceText.trim() || ai.busy) return;
    setError(null);
    setQuestion('');
    setStreamingAnswer('');

    const excerpt = sourceText.slice(0, 6200);
    let acc = '';
    try {
      const res = await localAiClient.generateText({
        messages: [
          {
            role: 'system',
            content:
              'Answer the user question using ONLY the provided document context. If the answer is not stated in the document, say so clearly.',
          },
          {
            role: 'user',
            content: `Document:\n${excerpt}\n\nQuestion: ${q}`,
          },
        ],
        maxNewTokens: 320,
        temperature: 0.15,
        onToken: (tok) => {
          acc += tok;
          setStreamingAnswer(acc);
        },
      });
      setQaHistory((prev) => [...prev, { q, a: res.text || acc }]);
      setStreamingAnswer('');
    } catch (err) {
      setStreamingAnswer('');
      setError(err instanceof Error ? err.message : 'Could not answer follow up question.');
    }
  };

  const handleCopy = async () => {
    if (!summary) return;
    await navigator.clipboard.writeText(summary);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadMd = () => {
    if (!summary) return;
    const baseName = docMeta?.name?.replace(/\.[^.]+$/, '') || 'document';
    const blob = new Blob([`# Summary: ${docMeta?.name || 'Document'}\n\n${summary}\n`], {
      type: 'text/markdown;charset=utf-8',
    });
    triggerDownload(blob, `${baseName}-ai-summary.md`);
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
        accept=".pdf,.docx,.txt,.md,application/pdf,text/plain,text/markdown"
        label="Drop a PDF, Word (.docx), Markdown, or TXT file, or paste text below"
        hint="Extracted locally via PDF.js and Mammoth with zero uploads"
        onFiles={handleFiles}
      />

      {docMeta && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-wrap items-center gap-2 font-medium text-slate-800 dark:text-slate-200">
            <FileText className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>{docMeta.name}</span>
            {docMeta.pages ? (
              <span className="font-mono text-[11px] tabular-nums text-slate-500">
                · {docMeta.pages} pages
              </span>
            ) : null}
            {docMeta.size ? (
              <span className="font-mono text-[11px] tabular-nums text-slate-500">
                · {formatBytes(docMeta.size)}
              </span>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => {
              setDocMeta(null);
              setSourceText('');
              setSummary('');
              setQaHistory([]);
            }}
            className="text-[11px] font-medium text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400"
          >
            Clear document
          </button>
        </div>
      )}

      {extracting && (
        <p className="text-xs font-medium text-indigo-600 dark:text-indigo-300">
          Extracting document text locally...
        </p>
      )}

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="ai-doc-input"
              className="text-xs font-semibold text-slate-800 dark:text-slate-200"
            >
              Document Text
            </label>
            <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
              {wordCount.toLocaleString()} words · {sourceText.length.toLocaleString()} chars
            </span>
          </div>
          <textarea
            id="ai-doc-input"
            value={sourceText}
            onChange={(e) => setSourceText(e.target.value)}
            rows={11}
            placeholder="Paste any contract, report, research paper, or drop a file above to run AI PDF & Document Summarizer..."
            className="w-full rounded-xl border border-slate-200 bg-white p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-800 dark:bg-[#080C17] dark:text-slate-100"
          />

          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-800 dark:bg-slate-900">
              {(
                [
                  { id: 'tldr', label: 'TL;DR' },
                  { id: 'bullets', label: 'Key Bullets' },
                  { id: 'detailed', label: 'Detailed Brief' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMode(opt.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    mode === opt.id
                      ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-800 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={!sourceText.trim() || ai.busy || extracting}
              onClick={handleSummarize}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Wand2 className="h-3.5 w-3.5" />
              {ai.busy ? 'Summarizing locally...' : 'Summarize Document'}
            </button>
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              AI Summary Output
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!summary}
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-indigo-400 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                disabled={!summary}
                onClick={handleDownloadMd}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-indigo-400 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Download className="h-3 w-3" />
                .MD
              </button>
            </div>
          </div>

          <div className="min-h-[268px] whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm leading-relaxed text-slate-800 dark:border-slate-800 dark:bg-[#0B0F1A] dark:text-slate-200">
            {summary || (
              <span className="text-slate-400 dark:text-slate-500">
                Your local summary streams here live. First run caches Qwen2.5 0.5B in browser storage for instant offline reuse.
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Grounded Follow Up Document Q&A */}
      {sourceText.trim().length > 40 && (
        <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
              <MessageSquare className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              Ask About This Document
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                'List key risks',
                'Extract dates and deadlines',
                'Main action items',
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={ai.busy}
                  onClick={() => setQuestion(preset)}
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-indigo-400 hover:text-slate-950 disabled:opacity-45 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:text-white"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {(qaHistory.length > 0 || streamingAnswer) && (
            <div className="space-y-2.5">
              {qaHistory.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900/60"
                >
                  <p className="font-semibold text-slate-900 dark:text-white">Q: {item.q}</p>
                  <p className="mt-1.5 whitespace-pre-wrap leading-relaxed text-slate-700 dark:text-slate-300">
                    {item.a}
                  </p>
                </div>
              ))}
              {streamingAnswer && (
                <div className="rounded-lg border border-indigo-200 bg-indigo-50/50 p-3 text-xs text-slate-800 dark:border-indigo-500/30 dark:bg-indigo-950/20 dark:text-slate-200">
                  <p className="whitespace-pre-wrap leading-relaxed">{streamingAnswer}</p>
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleAskQuestion} className="flex gap-2">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask anything grounded in this document (e.g. payment terms or deadlines)"
              className="flex-1 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-800 dark:bg-[#080C17] dark:text-white"
            />
            <button
              type="submit"
              disabled={!question.trim() || ai.busy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-45 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              <Send className="h-3.5 w-3.5" />
              Ask
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
   2. AI TEXT REWRITER, PROOFREADER & TRANSLATOR
   ============================================================================ */
type RewriteMode = 'proofread' | 'concise' | 'professional' | 'casual' | 'expand' | 'translate';

const TARGET_LANGUAGES = [
  'Spanish',
  'French',
  'German',
  'Hindi',
  'Japanese',
  'Portuguese',
  'Italian',
  'Arabic',
  'Mandarin Chinese',
  'Korean',
  'Dutch',
  'English',
];

export const AiTextRewriterTool: React.FC<ToolComponentProps> = () => {
  const ai = useLocalAiState();
  const [inputText, setInputText] = useState('');
  const [outputText, setOutputText] = useState('');
  const [mode, setMode] = useState<RewriteMode>('proofread');
  const [targetLang, setTargetLang] = useState('Spanish');
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const inWords = useMemo(() => countWords(inputText), [inputText]);
  const outWords = useMemo(() => countWords(outputText), [outputText]);
  const wordDelta = outWords - inWords;

  const handleRun = async () => {
    if (!inputText.trim() || ai.busy) return;
    setError(null);
    setOutputText('');

    const prompts: Record<RewriteMode, string> = {
      proofread:
        'Proofread and fix grammar, spelling, punctuation, and awkward phrasing while preserving the author’s meaning and tone. Return only the corrected text.',
      concise:
        'Rewrite this text to be significantly clearer, tighter, and more concise without dropping core facts. Return only the rewritten text.',
      professional:
        'Rewrite this text in a polished, confident, executive professional tone suitable for client communication. Return only the rewritten text.',
      casual:
        'Rewrite this text in a natural, friendly, conversational tone that reads effortlessly. Return only the rewritten text.',
      expand:
        'Expand this text with richer clarity, smooth transitions, and structured supporting detail without adding fabricated statistics. Return only the expanded text.',
      translate: `Translate the following text accurately and naturally into ${targetLang}. Preserve formatting and paragraph breaks. Return only the ${targetLang} translation.`,
    };

    let acc = '';
    try {
      await localAiClient.generateText({
        messages: [
          {
            role: 'system',
            content:
              'You are a precise writing editor and translator running locally. Output only the transformed text with no preamble or commentary.',
          },
          {
            role: 'user',
            content: `${prompts[mode]}\n\nText:\n${inputText.trim()}`,
          },
        ],
        maxNewTokens: Math.min(768, Math.max(256, inWords * 2 + 160)),
        temperature: mode === 'proofread' || mode === 'translate' ? 0.15 : 0.35,
        onToken: (tok) => {
          acc += tok;
          setOutputText(acc);
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Local rewrite failed.');
    }
  };

  const handleCopy = async () => {
    if (!outputText) return;
    await navigator.clipboard.writeText(outputText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-5">
      <AiEngineBar
        modelId={LOCAL_AI_MODELS.text.id}
        modelLabel={LOCAL_AI_MODELS.text.label}
        approxSize={LOCAL_AI_MODELS.text.approxSize}
        allowStop
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900">
          {(
            [
              { id: 'proofread', label: 'Proofread' },
              { id: 'concise', label: 'Concise' },
              { id: 'professional', label: 'Professional' },
              { id: 'casual', label: 'Casual' },
              { id: 'expand', label: 'Expand' },
              { id: 'translate', label: 'Translate' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setMode(item.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === item.id
                  ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {mode === 'translate' && (
          <div className="flex items-center gap-2">
            <Languages className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
            <select
              aria-label="Target language"
              value={targetLang}
              onChange={(e) => setTargetLang(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              {TARGET_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="ai-rewrite-input" className="font-semibold text-slate-800 dark:text-slate-200">
              Original Text
            </label>
            <span className="font-mono text-[11px] tabular-nums text-slate-500">
              {inWords} words · {inputText.length} chars
            </span>
          </div>
          <textarea
            id="ai-rewrite-input"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            rows={10}
            placeholder="Paste an email, paragraph, product description, or draft to proofread, rewrite, or translate privately in your browser..."
            className="w-full rounded-xl border border-slate-200 bg-white p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-800 dark:bg-[#080C17] dark:text-slate-100"
          />
          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() =>
                setInputText(
                  'Hi team, i wanted to quickly follow up on the Q3 launch timeline because we still needs to finalize the onboarding copy and verify the mobile checkout performance before friday.'
                )
              }
              className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            >
              Load sample text
            </button>
            <button
              type="button"
              disabled={!inputText.trim() || ai.busy}
              onClick={handleRun}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-500 disabled:opacity-50"
            >
              <Wand2 className="h-3.5 w-3.5" />
              {ai.busy
                ? 'Writing locally...'
                : mode === 'translate'
                  ? `Translate to ${targetLang}`
                  : `Apply ${mode.charAt(0).toUpperCase() + mode.slice(1)}`}
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-800 dark:text-slate-200">AI Output</span>
            <span className="font-mono text-[11px] tabular-nums text-slate-500">
              {outWords} words
              {outputText && inWords > 0
                ? ` (${wordDelta >= 0 ? '+' : ''}${wordDelta})`
                : ''}
            </span>
          </div>
          <div className="min-h-[244px] whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 text-sm leading-relaxed text-slate-900 dark:border-slate-800 dark:bg-[#0B0F1A] dark:text-slate-100">
            {outputText || (
              <span className="text-slate-400 dark:text-slate-500">
                Rewritten or translated text streams directly here without sending your draft to any cloud API.
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={!outputText || ai.busy}
              onClick={() => {
                setInputText(outputText);
                setOutputText('');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-indigo-400 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              Use Output as Input
            </button>
            <button
              type="button"
              disabled={!outputText}
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-indigo-400 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy Result'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   3. AI CODE & JSON EXPLAINER
   ============================================================================ */
type CodeAction = 'explain' | 'bugs' | 'schema' | 'types';

const SAMPLE_SNIPPET = `{
  "service": "webutilo-edge",
  "version": 2,
  "localInference": true,
  "models": [
    { "id": "qwen2.5-0.5b", "quantization": "q4", "cached": true },
    { "id": "whisper-tiny.en", "quantization": "q8", "cached": false }
  ],
  "limits": { "maxFileMb": 250, "serverUploadBytes": 0 }
}`;

export const AiCodeExplainerTool: React.FC<ToolComponentProps> = () => {
  const ai = useLocalAiState();
  const [code, setCode] = useState(SAMPLE_SNIPPET);
  const [action, setAction] = useState<CodeAction>('explain');
  const [output, setOutput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const jsonCheck = useMemo(() => {
    const trimmed = code.trim();
    if (!trimmed) return { kind: 'empty' as const, message: '' };
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        const topKeys =
          parsed && typeof parsed === 'object' && !Array.isArray(parsed)
            ? Object.keys(parsed).length
            : Array.isArray(parsed)
              ? parsed.length
              : 1;
        return {
          kind: 'valid-json' as const,
          message: Array.isArray(parsed)
            ? `Valid JSON array (${topKeys} items)`
            : `Valid JSON object (${topKeys} root keys)`,
        };
      } catch (e) {
        return {
          kind: 'invalid-json' as const,
          message: e instanceof Error ? `JSON syntax error: ${e.message}` : 'Invalid JSON syntax',
        };
      }
    }
    return {
      kind: 'code' as const,
      message: `${trimmed.split(/\r?\n/).length} lines detected`,
    };
  }, [code]);

  const handleAnalyze = async () => {
    if (!code.trim() || ai.busy) return;
    setError(null);
    setOutput('');

    const instructions: Record<CodeAction, string> = {
      explain:
        'Explain what this code or JSON does step by step in plain engineering English. Highlight inputs, logic flow, and key fields.',
      bugs:
        'Audit this snippet for potential bugs, edge cases, security issues, null/undefined pitfalls, or schema mistakes. Be concrete and concise.',
      schema:
        'Summarize the exact JSON / data structure, field types, nested objects, and required vs optional properties.',
      types:
        'Generate clean, idiomatic TypeScript interfaces or type definitions representing this code or JSON payload.',
    };

    let acc = '';
    try {
      await localAiClient.generateText({
        messages: [
          {
            role: 'system',
            content:
              'You are a senior software engineer running locally inside the user’s browser. Provide clear, accurate technical explanations without fluff.',
          },
          {
            role: 'user',
            content: `${instructions[action]}\n\nSnippet:\n\`\`\`\n${code.slice(0, 5500)}\n\`\`\``,
          },
        ],
        maxNewTokens: 540,
        temperature: 0.2,
        onToken: (tok) => {
          acc += tok;
          setOutput(acc);
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Local code analysis failed.');
    }
  };

  const handleCopy = async () => {
    if (!output) return;
    await navigator.clipboard.writeText(output);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-5">
      <AiEngineBar
        modelId={LOCAL_AI_MODELS.text.id}
        modelLabel={LOCAL_AI_MODELS.text.label}
        approxSize={LOCAL_AI_MODELS.text.approxSize}
        allowStop
      />

      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900">
          {(
            [
              { id: 'explain', label: 'Explain Step by Step' },
              { id: 'bugs', label: 'Find Potential Bugs' },
              { id: 'schema', label: 'Summarize Schema' },
              { id: 'types', label: 'Generate TS Types' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setAction(item.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                action === item.id
                  ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          {jsonCheck.kind === 'valid-json' && (
            <button
              type="button"
              onClick={() => {
                try {
                  setCode(JSON.stringify(JSON.parse(code), null, 2));
                } catch {
                  // Ignore invalid JSON
                }
              }}
              className="text-[11px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              Format JSON
            </button>
          )}
          {jsonCheck.message && (
            <span
              className={`font-mono text-[11px] font-medium ${
                jsonCheck.kind === 'valid-json'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : jsonCheck.kind === 'invalid-json'
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {jsonCheck.message}
            </span>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="ai-code-input" className="font-semibold text-slate-800 dark:text-slate-200">
              Code or JSON Input (never leaves your device)
            </label>
            <button
              type="button"
              onClick={() => setCode('')}
              className="text-[11px] text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            >
              Clear
            </button>
          </div>
          <textarea
            id="ai-code-input"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            rows={13}
            spellCheck={false}
            placeholder="Paste TypeScript, JavaScript, Python, SQL, or an internal JSON payload..."
            className="w-full rounded-xl border border-slate-200 bg-white p-3.5 font-mono text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-800 dark:bg-[#080C17] dark:text-slate-100"
          />
          <div className="flex justify-end pt-1">
            <button
              type="button"
              disabled={!code.trim() || ai.busy}
              onClick={handleAnalyze}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-500 disabled:opacity-50"
            >
              <Code2 className="h-3.5 w-3.5" />
              {ai.busy ? 'Analyzing locally...' : 'Analyze Snippet'}
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-800 dark:text-slate-200">AI Engineering Output</span>
            <button
              type="button"
              disabled={!output}
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-indigo-400 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <div className="min-h-[296px] whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50/80 p-4 font-mono text-xs leading-relaxed text-slate-800 dark:border-slate-800 dark:bg-[#0B0F1A] dark:text-slate-200">
            {output || (
              <span className="font-sans text-slate-400 dark:text-slate-500">
                Safe for proprietary source code and internal API responses. Qwen2.5 0.5B analyzes your snippet locally in WebGPU or WASM with zero outbound API calls.
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
