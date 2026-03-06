// ================= Brochure Types =================

export type BrochurePaperSize =
  | 'a4-portrait'
  | 'a4-landscape'
  | 'a5'
  | 'dl'
  | 'bifold'
  | 'trifold'
  | 'custom';

export type BrochureLLMProvider = 'openai' | 'anthropic';

export interface BrochureConfig {
  description: string;
  paper_size: BrochurePaperSize;
  width_mm: number | null;
  height_mm: number | null;
  language: 'en' | 'vi';
  provider: BrochureLLMProvider;
  api_key: string;
  model: string;
  template_id: number | null;
  template_style: string;
}

export type TemplateCategory = 'bifold' | 'trifold' | 'catalogue' | 'flyer';

export interface SkeletonTemplate {
  id: number;
  filename: string;
  name: string;
  theme: string;
  layout: string;
  style: string;
  source: string;
  category?: TemplateCategory;
}

export interface BrochureResult {
  brochure_id: string;
  preview_url: string;
  paper_size: string;
}

export interface BrochureListItem {
  brochure_id: string;
  created_at: string;
  has_pdf: boolean;
  image_count: number;
  status?: string;
  provider?: string | null;
  total_pages?: number | null;
}

export interface BrochureSession {
  id: string;
  status: string;
  created_at: string;
  updated_at: string;
  completed_at?: string | null;
  description?: string | null;
  paper_size: string;
  width_mm?: number | null;
  height_mm?: number | null;
  language: string;
  provider: string;
  model?: string | null;
  image_count: number;
  design_analysis?: Record<string, unknown> | null;
  page_plan?: Record<string, unknown> | null;
  total_pages?: number | null;
  generation_duration_ms?: number | null;
  error_message?: string | null;
  current_phase?: string | null;
}

// ================= UI Types =================

export type NodeStatus = 'idle' | 'pending' | 'running' | 'completed' | 'error' | 'skipped';

export interface PipelineStep {
  step: number;
  label: string;
  sublabel: string;
  icon: string;
  status: NodeStatus;
  data?: Record<string, unknown> | null;
  startedAt?: number;
  completedAt?: number;
}

export interface SSEEvent {
  step: number;
  status: string;
  label: string;
  data: Record<string, unknown> | null;
}

export interface UploadedFile {
  file: File;
  preview?: string;
}
