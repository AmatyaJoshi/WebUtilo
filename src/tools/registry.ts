import React from 'react';
import type { ToolComponentProps } from './types';

function lazyExport<T extends Record<string, React.ComponentType<ToolComponentProps>>>(
  loader: () => Promise<T>,
  exportName: keyof T
): React.LazyExoticComponent<React.ComponentType<ToolComponentProps>> {
  return React.lazy(() =>
    loader().then((mod) => ({ default: mod[exportName] as React.ComponentType<ToolComponentProps> }))
  );
}

const loadImageTools = () => import('./modules/ImageTools');
const loadVideoAudioTools = () => import('./modules/VideoAudioTools');
const loadPdfTools = () => import('./modules/PdfTools');
const loadPdfConvertTools = () => import('./modules/PdfConvertTools');
const loadPdfEditTools = () => import('./modules/PdfEditTools');
const loadExtraMediaTools = () => import('./modules/ExtraMediaTools');
const loadDevTextTools = () => import('./modules/DevTextProductivityTools');
const loadAiTextTools = () => import('./modules/AiTextTools');
const loadAiMediaTools = () => import('./modules/AiMediaTools');
const loadAiIntelligenceTools = () => import('./modules/AiIntelligenceTools');

/**
 * Code-Split Lazy Tool Registry: 53 100% browser-functional utilities (including 10 local AI tools).
 * Heavy libraries (transformers.js, tesseract.js, pdf-lib, pdfjs-dist, xlsx, mammoth, jszip, qrcode)
 * are only downloaded on-demand when a user opens a tool, keeping the homepage bundle ultra-light.
 */
const TOOL_COMPONENTS: Record<string, React.LazyExoticComponent<React.ComponentType<ToolComponentProps>>> = {
  // Local AI Suite (10 tools, $0 cost, WebGPU/WASM local execution)
  'ai-pdf-summarizer': lazyExport(loadAiTextTools, 'AiPdfSummarizerTool'),
  'ai-background-remover': lazyExport(loadAiMediaTools, 'AiBackgroundRemoverTool'),
  'ai-image-ocr': lazyExport(loadAiMediaTools, 'AiImageOcrTool'),
  'ai-audio-transcriber': lazyExport(loadAiMediaTools, 'AiAudioTranscriberTool'),
  'ai-text-rewriter': lazyExport(loadAiTextTools, 'AiTextRewriterTool'),
  'ai-code-explainer': lazyExport(loadAiTextTools, 'AiCodeExplainerTool'),
  'ai-image-captioner': lazyExport(loadAiIntelligenceTools, 'AiImageCaptionerTool'),
  'ai-sentiment-analyzer': lazyExport(loadAiIntelligenceTools, 'AiSentimentEntityTool'),
  'ai-semantic-search': lazyExport(loadAiIntelligenceTools, 'AiSemanticSearchTool'),
  'ai-meeting-notes': lazyExport(loadAiIntelligenceTools, 'AiMeetingNotesTool'),

  // PDF Suite (19 tools)
  'merge-pdf': lazyExport(loadPdfTools, 'MergePdfTool'),
  'split-pdf': lazyExport(loadPdfTools, 'SplitPdfTool'),
  'rotate-pdf': lazyExport(loadPdfTools, 'RotatePdfTool'),

  'compress-pdf': lazyExport(loadPdfConvertTools, 'CompressPdfTool'),
  'pdf-to-jpg': lazyExport(loadPdfConvertTools, 'PdfToJpgTool'),
  'jpg-to-pdf': lazyExport(loadPdfConvertTools, 'JpgToPdfTool'),
  'pdf-to-word': lazyExport(loadPdfConvertTools, 'PdfToWordTool'),
  'word-to-pdf': lazyExport(loadPdfConvertTools, 'WordToPdfTool'),
  'pdf-to-excel': lazyExport(loadPdfConvertTools, 'PdfToExcelTool'),
  'excel-to-pdf': lazyExport(loadPdfConvertTools, 'ExcelToPdfTool'),
  'pdf-to-ppt': lazyExport(loadPdfConvertTools, 'PdfToPptTool'),
  'html-to-pdf': lazyExport(loadPdfConvertTools, 'HtmlToPdfTool'),

  'organize-pdf': lazyExport(loadPdfEditTools, 'OrganizePdfTool'),
  'watermark-pdf': lazyExport(loadPdfEditTools, 'WatermarkPdfTool'),
  'page-numbers-pdf': lazyExport(loadPdfEditTools, 'PageNumbersPdfTool'),
  'sign-pdf': lazyExport(loadPdfEditTools, 'SignPdfTool'),
  'redact-crop-pdf': lazyExport(loadPdfEditTools, 'RedactCropPdfTool'),
  'pdf-reader-compare': lazyExport(loadPdfEditTools, 'PdfReaderCompareTool'),
  'repair-unlock-pdf': lazyExport(loadPdfEditTools, 'RepairUnlockPdfTool'),

  // Image Suite (8 tools)
  'image-compressor': lazyExport(loadImageTools, 'ImageCompressorTool'),
  'image-resizer': lazyExport(loadImageTools, 'ImageResizerTool'),
  'jpg-to-png': lazyExport(loadImageTools, 'JpgToPngTool'),
  'png-to-jpg': lazyExport(loadImageTools, 'PngToJpgTool'),
  'webp-converter': lazyExport(loadImageTools, 'WebpConverterTool'),
  'background-remover': lazyExport(loadExtraMediaTools, 'BackgroundRemoverTool'),
  'passport-photo-maker': lazyExport(loadExtraMediaTools, 'PassportPhotoMakerTool'),
  'image-crop-rotate': lazyExport(loadExtraMediaTools, 'ImageCropRotateTool'),

  // Video Suite (5 tools)
  'video-compressor': lazyExport(loadVideoAudioTools, 'VideoCompressorTool'),
  'video-to-mp3': lazyExport(loadVideoAudioTools, 'VideoToAudioTool'),
  'video-trimmer': lazyExport(loadExtraMediaTools, 'VideoTrimmerTool'),
  'video-to-gif': lazyExport(loadExtraMediaTools, 'VideoToGifTool'),
  'audio-to-video': lazyExport(loadExtraMediaTools, 'AudioToVideoTool'),

  // Audio Suite (4 tools)
  'audio-trimmer': lazyExport(loadVideoAudioTools, 'AudioTrimmerTool'),
  'audio-volume-booster': lazyExport(loadExtraMediaTools, 'AudioVolumeBoosterTool'),
  'audio-converter': lazyExport(loadExtraMediaTools, 'AudioConverterMergerTool'),
  'text-to-speech': lazyExport(loadExtraMediaTools, 'TextToSpeechTool'),

  // Text, Developer & Productivity (7 tools)
  'word-counter': lazyExport(loadDevTextTools, 'WordCounterTool'),
  'case-converter': lazyExport(loadDevTextTools, 'CaseConverterTool'),
  'json-formatter': lazyExport(loadDevTextTools, 'JsonFormatterTool'),
  'base64-codec': lazyExport(loadDevTextTools, 'Base64CodecTool'),
  'uuid-hash-generator': lazyExport(loadDevTextTools, 'UuidHashGeneratorTool'),
  'qr-code-generator': lazyExport(loadDevTextTools, 'QrCodeGeneratorTool'),
  'password-generator': lazyExport(loadDevTextTools, 'PasswordGeneratorTool'),
};

export interface ToolModuleDescriptor {
  id: string;
  label: string;
  load: () => Promise<unknown>;
}

/**
 * Ordered from lightest to heaviest so core text/dev/image/PDF logic warms first
 * during browser idle cycles without competing with initial homepage rendering.
 */
export const TOOL_MODULE_LOADERS: readonly ToolModuleDescriptor[] = [
  { id: 'dev-text', label: 'Text & Dev Tools', load: loadDevTextTools },
  { id: 'image', label: 'Image Tools', load: loadImageTools },
  { id: 'pdf-core', label: 'Core PDF Tools', load: loadPdfTools },
  { id: 'video-audio', label: 'Video & Audio Tools', load: loadVideoAudioTools },
  { id: 'extra-media', label: 'Media & Photo Tools', load: loadExtraMediaTools },
  { id: 'pdf-convert', label: 'PDF Conversion Tools', load: loadPdfConvertTools },
  { id: 'pdf-edit', label: 'PDF Editor Tools', load: loadPdfEditTools },
];

export function getToolComponent(
  slug: string
): React.LazyExoticComponent<React.ComponentType<ToolComponentProps>> | undefined {
  return TOOL_COMPONENTS[slug];
}

export async function warmAllToolModules(
  onProgress?: (loaded: number, total: number) => void
): Promise<{ loaded: number; total: number }> {
  const total = TOOL_MODULE_LOADERS.length;
  let loaded = 0;

  for (const descriptor of TOOL_MODULE_LOADERS) {
    try {
      await descriptor.load();
      loaded += 1;
      onProgress?.(loaded, total);
    } catch {
      // Skip individual failures gracefully (e.g., if user goes offline mid-warm)
    }
  }

  return { loaded, total };
}
