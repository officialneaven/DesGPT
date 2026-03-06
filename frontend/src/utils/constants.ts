import type { PipelineStep, BrochureConfig } from '../types';

export const API_BASE_URL = '/api';

// ================= Brochure Constants =================

export const BROCHURE_STEPS: PipelineStep[] = [
  { step: 1, label: 'Extract Content', sublabel: 'Parse file', icon: 'file', status: 'idle' },
  { step: 2, label: 'Prepare Images', sublabel: 'Upload & Save', icon: 'image', status: 'idle' },
  { step: 3, label: 'Analyze Design', sublabel: 'OpenAI Vision', icon: 'sparkles', status: 'idle' },
  { step: 4, label: 'Content Planning', sublabel: 'Page layout plan', icon: 'brain', status: 'idle' },
  { step: 5, label: 'Generate Pages', sublabel: 'Per-page HTML', icon: 'code', status: 'idle' },
  { step: 6, label: 'AI Images', sublabel: 'DALL-E Generation', icon: 'image', status: 'idle' },
  { step: 7, label: 'Assembly', sublabel: 'Merge + Review', icon: 'merge', status: 'idle' },
];

/** Skeleton template flow — fewer steps (no LLM layout generation) */
export const BROCHURE_SKELETON_STEPS: PipelineStep[] = [
  { step: 1, label: 'Extract Content', sublabel: 'Parse file', icon: 'file', status: 'idle' },
  { step: 2, label: 'Prepare Images', sublabel: 'Upload & Save', icon: 'image', status: 'idle' },
  { step: 3, label: 'Load Template', sublabel: 'Skeleton layout', icon: 'template', status: 'idle' },
  { step: 4, label: 'Fill Content', sublabel: 'LLM text fill', icon: 'brain', status: 'idle' },
  { step: 6, label: 'AI Images', sublabel: 'DALL-E Generation', icon: 'image', status: 'idle' },
  { step: 7, label: 'Assembly', sublabel: 'Fill + Post-process', icon: 'merge', status: 'idle' },
];

export const BROCHURE_EDIT_STEPS: PipelineStep[] = [
  { step: 1, label: 'Read Brochure', sublabel: 'Loading HTML', icon: 'code', status: 'idle' },
  { step: 2, label: 'Apply Edits', sublabel: 'LLM', icon: 'sparkles', status: 'idle' },
];

export const PAPER_SIZE_OPTIONS = [
  { value: 'a4-portrait' as const, label: 'A4 Portrait', desc: '210×297mm' },
  { value: 'a4-landscape' as const, label: 'A4 Landscape', desc: '297×210mm' },
  { value: 'a5' as const, label: 'A5', desc: '148×210mm' },
  { value: 'dl' as const, label: 'DL', desc: '99×210mm' },
  { value: 'bifold' as const, label: 'Bifold', desc: '279×216mm' },
  { value: 'trifold' as const, label: 'Trifold', desc: '279×216mm' },
  { value: 'custom' as const, label: 'Custom', desc: 'Enter size' },
];

export const LLM_PROVIDER_OPTIONS = [
  { value: 'openai' as const, label: 'OpenAI', desc: 'GPT-5.2 (default key configured)' },
  { value: 'anthropic' as const, label: 'Anthropic', desc: 'Claude Opus 4.6 (API key required)' },
];

export const DEFAULT_BROCHURE_CONFIG: BrochureConfig = {
  description: '',
  paper_size: 'a4-portrait',
  width_mm: null,
  height_mm: null,
  language: 'vi',
  provider: 'openai',
  api_key: '',
  model: '',
  template_id: null,
  template_style: 'Style 1',
};
