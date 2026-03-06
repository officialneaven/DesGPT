import { API_BASE_URL } from '../utils/constants';
import type { SSEEvent, BrochureConfig, BrochureListItem, BrochureSession, SkeletonTemplate } from '../types';
import apiClient from './client';

export function buildBrochureFormData(
  images: File[],
  config: BrochureConfig,
  contentFile?: File,
  logoFile?: File
): FormData {
  const formData = new FormData();
  images.forEach((img) => formData.append('images', img));
  formData.append('description', config.description);
  formData.append('paper_size', config.paper_size);
  formData.append('language', config.language);
  formData.append('provider', config.provider);

  if (contentFile) {
    formData.append('content_file', contentFile);
  }
  if (logoFile) {
    formData.append('logo', logoFile);
  }

  if (config.paper_size === 'custom' && config.width_mm && config.height_mm) {
    formData.append('width_mm', String(config.width_mm));
    formData.append('height_mm', String(config.height_mm));
  }

  if (config.api_key) {
    formData.append('api_key', config.api_key);
  }
  if (config.model) {
    formData.append('model', config.model);
  }
  if (config.template_id != null) {
    formData.append('template_id', String(config.template_id));
    formData.append('template_style', config.template_style);
  }

  return formData;
}

export function startBrochureStream(
  formData: FormData,
  onEvent: (event: SSEEvent) => void,
  onError: (error: string) => void,
  onComplete: () => void
): AbortController {
  const controller = new AbortController();

  fetch(`${API_BASE_URL}/brochure/generate`, {
    method: 'POST',
    body: formData,
    signal: controller.signal,
  })
    .then(async (response) => {
      if (!response.ok) {
        const text = await response.text();
        onError(`HTTP ${response.status}: ${text}`);
        return;
      }

      const reader = response.body?.getReader();
      if (!reader) {
        onError('No response body');
        return;
      }

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed.startsWith('data: ')) {
            try {
              const data = JSON.parse(trimmed.slice(6)) as SSEEvent;
              onEvent(data);

              if (data.status === 'done' || (data.step === 0 && data.status === 'error')) {
                onComplete();
              }
            } catch {
              // skip malformed JSON
            }
          }
        }
      }

      onComplete();
    })
    .catch((err) => {
      if (err.name !== 'AbortError') {
        onError(err.message || 'Stream connection failed');
      }
    });

  return controller;
}

export interface BrochureEditParams {
  brochureId: string;
  prompt: string;
  provider: string;
  apiKey?: string;
  model?: string;
  language: string;
}

export function buildBrochureEditFormData(params: BrochureEditParams): FormData {
  const formData = new FormData();
  formData.append('prompt', params.prompt);
  formData.append('provider', params.provider);
  formData.append('language', params.language);
  if (params.apiKey) formData.append('api_key', params.apiKey);
  if (params.model) formData.append('model', params.model);
  return formData;
}

export function startBrochureEditStream(
  brochureId: string,
  formData: FormData,
  onEvent: (event: SSEEvent) => void,
  onError: (error: string) => void,
  onComplete: () => void
): AbortController {
  const controller = new AbortController();

  fetch(`${API_BASE_URL}/brochure/edit/${brochureId}`, {
    method: 'POST',
    body: formData,
    signal: controller.signal,
  })
    .then(async (response) => {
      if (!response.ok) {
        const text = await response.text();
        onError(`HTTP ${response.status}: ${text}`);
        return;
      }

      const reader = response.body?.getReader();
      if (!reader) {
        onError('No response body');
        return;
      }

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed.startsWith('data: ')) {
            try {
              const data = JSON.parse(trimmed.slice(6)) as SSEEvent;
              onEvent(data);

              if (data.status === 'done' || (data.step === 0 && data.status === 'error')) {
                onComplete();
              }
            } catch {
              // skip malformed JSON
            }
          }
        }
      }

      onComplete();
    })
    .catch((err) => {
      if (err.name !== 'AbortError') {
        onError(err.message || 'Stream connection failed');
      }
    });

  return controller;
}

export function getBrochurePreviewUrl(brochureId: string): string {
  return `${API_BASE_URL}/brochure/view/${brochureId}`;
}

export function getBrochurePdfUrl(brochureId: string): string {
  return `${API_BASE_URL}/brochure/pdf/${brochureId}`;
}

export async function extractTextFromFile(
  file: File,
  language: string = 'vi'
): Promise<{
  text: string;
  summary: string | null;
  was_summarized: boolean;
  filename: string;
  length: number;
}> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('language', language);
  const res = await apiClient.post<{
    text: string;
    summary: string | null;
    was_summarized: boolean;
    filename: string;
    length: number;
  }>('/brochure/extract-text', formData);
  return res.data;
}

export interface DesignColor {
  hex: string;
  name: string;
  usage: string;
}

export interface DesignAnalysis {
  colors: {
    dominant: DesignColor;
    secondary: DesignColor;
    accent: DesignColor;
    text_primary: DesignColor;
    text_secondary: DesignColor;
    additional: DesignColor[];
  };
  theme: string;
  mood: string;
  typography: {
    heading_style: string;
    body_style: string;
    hierarchy_levels: number;
  };
  layout: {
    style: string;
    columns: number;
    negative_space: string;
  };
  decorative: string[];
  summary: string;
}

export async function analyzeDesignImages(
  images: File[]
): Promise<{ analysis: DesignAnalysis | null; raw: string }> {
  const formData = new FormData();
  images.forEach((img) => formData.append('images', img));
  const res = await apiClient.post<{ analysis: DesignAnalysis | null; raw: string }>(
    '/brochure/analyze-design',
    formData
  );
  return res.data;
}

export async function fetchBrochureList(): Promise<BrochureListItem[]> {
  const res = await apiClient.get<{ brochures: BrochureListItem[] }>('/brochure/list');
  return res.data.brochures;
}

export async function deleteBrochure(brochureId: string): Promise<void> {
  await apiClient.delete(`/brochure/${brochureId}`);
}

export async function fetchBrochureSession(sessionId: string): Promise<BrochureSession> {
  const res = await apiClient.get<BrochureSession>(`/brochure/session/${sessionId}`);
  return res.data;
}

export async function fetchSkeletonTemplates(
  style: string = 'Style 1'
): Promise<SkeletonTemplate[]> {
  const res = await apiClient.get<{ templates: SkeletonTemplate[]; style: string }>(
    '/brochure/templates',
    { params: { style } }
  );
  return res.data.templates;
}

export function getTemplatePreviewUrl(style: string, templateId: number): string {
  return `${API_BASE_URL}/brochure/template-preview/${encodeURIComponent(style)}/${templateId}`;
}

// ==================== BUILDER EDITING ====================

export interface BrochureContent {
  html: string;
  brochure_id: string;
  paper_size: string;
  width_mm: number;
  height_mm: number;
  canvas_json: string | null;
  images: string[];
}

export async function fetchBrochureContent(brochureId: string): Promise<BrochureContent> {
  const res = await apiClient.get<BrochureContent>(`/brochure/html-content/${brochureId}`);
  return res.data;
}

export async function generateBrochureAiImage(
  brochureId: string,
  prompt: string,
  slot: number,
  size: string = '1024x1024',
): Promise<{ image_url: string; old_version: string | null; slot: number }> {
  const res = await apiClient.post(`/brochure/ai-image/${brochureId}`, { prompt, slot, size });
  return res.data;
}

export async function undoBrochureAiImage(
  brochureId: string,
  slot: number,
): Promise<{ image_url: string; restored_from: string; slot: number }> {
  const res = await apiClient.post(`/brochure/ai-image-undo/${brochureId}`, { slot });
  return res.data;
}

export async function saveBrochureCanvas(
  brochureId: string,
  canvasJson: string,
  html: string,
): Promise<{ ok: boolean }> {
  const res = await apiClient.post(`/brochure/save-canvas/${brochureId}`, { canvas_json: canvasJson, html });
  return res.data;
}

export function getBrochureAssetUrl(brochureId: string, path: string): string {
  return `${API_BASE_URL}/brochure/assets/${brochureId}/${path}`;
}

export function getBrochureScreenshotUrl(brochureId: string, pageNum: number): string {
  return `${API_BASE_URL}/brochure/screenshot/${brochureId}/${pageNum}`;
}

export async function exportBrochurePdf(
  brochureId: string,
  paperSize?: string,
  widthMm?: number,
  heightMm?: number
): Promise<Blob> {
  const formData = new FormData();
  if (paperSize) formData.append('paper_size', paperSize);
  if (widthMm) formData.append('width_mm', String(widthMm));
  if (heightMm) formData.append('height_mm', String(heightMm));

  const res = await apiClient.post(`/brochure/pdf/${brochureId}`, formData, {
    responseType: 'blob',
  });
  return res.data;
}
