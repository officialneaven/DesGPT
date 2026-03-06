import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Globe,
  Cpu,
  Key,
  ChevronDown,
  Sparkles,
  Loader2,
  Send,
  FileText,
  Bot,
  User,
  Upload,
  X,
  FileImage,
  LayoutTemplate,
  Shuffle,
  Library,
  Moon,
  Sun,
} from 'lucide-react';
import MultiImageUpload from './MultiImageUpload';
import TemplateLibraryModal from './TemplateLibraryModal';
import {
  DEFAULT_BROCHURE_CONFIG,
  PAPER_SIZE_OPTIONS,
  LLM_PROVIDER_OPTIONS,
} from '../../utils/constants';
import type { BrochureConfig, SkeletonTemplate } from '../../types';
import type { ChatMessage } from '../../hooks/useBrochureGeneration';
import { fetchSkeletonTemplates } from '../../api/brochure';

interface BrochureConfigPanelProps {
  onGenerate: (images: File[], config: BrochureConfig, contentFile?: File, logoFile?: File) => void;
  onEdit: (prompt: string, config: BrochureConfig) => void;
  isRunning: boolean;
  hasResult: boolean;
  chatHistory: ChatMessage[];
}

export default function BrochureConfigPanel({
  onGenerate,
  onEdit,
  isRunning,
  hasResult,
  chatHistory,
}: BrochureConfigPanelProps) {
  const [images, setImages] = useState<File[]>([]);
  const [config, setConfig] = useState<BrochureConfig>({ ...DEFAULT_BROCHURE_CONFIG });
  const [prompt, setPrompt] = useState('');
  const [contentFile, setContentFile] = useState<File | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(true);
  const [showLLMConfig, setShowLLMConfig] = useState(false);
  const [contentDragOver, setContentDragOver] = useState(false);
  const [logoDragOver, setLogoDragOver] = useState(false);
  const [templates, setTemplates] = useState<SkeletonTemplate[]>([]);
  const [showTemplates, setShowTemplates] = useState(true);
  const [showLibrary, setShowLibrary] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  // Load skeleton templates on mount
  useEffect(() => {
    fetchSkeletonTemplates().then(setTemplates).catch(() => {});
  }, []);

  const update = <K extends keyof BrochureConfig>(key: K, value: BrochureConfig[K]) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
  };

  // Auto-scroll chat to bottom
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory]);

  // Auto-collapse settings after first generation
  useEffect(() => {
    if (hasResult) setShowSettings(false);
  }, [hasResult]);

  // Instant file pick — no API call, just store the File
  const pickContentFile = (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!ext || !['docx', 'txt', 'md'].includes(ext)) return;
    setContentFile(file);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    pickContentFile(file);
  };

  const handleLogoPick = (file: File) => {
    if (!file.type.startsWith('image/')) return;
    setLogoFile(file);
    const url = URL.createObjectURL(file);
    setLogoPreview(url);
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    handleLogoPick(file);
  };

  const clearLogo = () => {
    setLogoFile(null);
    if (logoPreview) URL.revokeObjectURL(logoPreview);
    setLogoPreview(null);
  };

  const handleContentDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setContentDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) pickContentFile(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isRunning) return;

    if (hasResult) {
      if (!prompt.trim()) return;
      onEdit(prompt.trim(), config);
      setPrompt('');
    } else {
      // Generate mode — need content file or prompt
      if (!contentFile && !prompt.trim()) return;

      // Build description from prompt (instructions only — content comes from file)
      const description = prompt.trim() || '(content from uploaded file)';
      const configWithDesc = { ...config, description };
      onGenerate(images, configWithDesc, contentFile || undefined, logoFile || undefined);
      setPrompt('');
    }
  };

  const handleGenerate = () => {
    if (isRunning) return;
    if (!contentFile && !prompt.trim()) return;

    const description = prompt.trim() || '(content from uploaded file)';
    const configWithDesc = { ...config, description };
    onGenerate(images, configWithDesc, contentFile || undefined, logoFile || undefined);
    setPrompt('');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  const canSubmit = hasResult
    ? !!(prompt.trim() && !isRunning)
    : !!((contentFile || prompt.trim()) && !isRunning);

  return (
    <div className="flex flex-col h-full gap-3">
      {/* Settings Section */}
      <div className="space-y-3">
        {/* Image Upload - always visible */}
        <MultiImageUpload images={images} onImagesChange={setImages} />

        {/* Content File Upload — instant, no API call */}
        {!hasResult && (
          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
              <FileText className="h-3 w-3 text-teal-400" />
              Content File
            </label>
            <div
              onDrop={handleContentDrop}
              onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setContentDragOver(true); }}
              onDragEnter={(e) => { e.preventDefault(); e.stopPropagation(); setContentDragOver(true); }}
              onDragLeave={() => setContentDragOver(false)}
              className={`border-2 border-dashed rounded-lg transition-all ${
                contentDragOver
                  ? 'border-teal-400 bg-teal-500/10'
                  : 'border-slate-700/60 hover:border-teal-500/30'
              }`}
            >
              {contentFile ? (
                <div className="p-2">
                  <div className="flex items-center gap-2 rounded-md bg-[#0f0f18] border border-slate-800/30 px-3 py-2">
                    <FileText className="h-4 w-4 text-teal-400 shrink-0" />
                    <span className="text-[11px] text-slate-300 truncate flex-1">{contentFile.name}</span>
                    <span className="text-[9px] text-slate-500 shrink-0">
                      {(contentFile.size / 1024).toFixed(0)} KB
                    </span>
                    <button
                      type="button"
                      aria-label="Remove file"
                      onClick={() => setContentFile(null)}
                      className="p-0.5 rounded-full hover:bg-red-500/20 text-slate-600 hover:text-red-400 transition-colors"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-600 mt-1 px-1">
                    Text will be extracted when you click Generate
                  </p>
                </div>
              ) : (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="p-4 cursor-pointer text-center hover:bg-teal-500/5 transition-all rounded-md"
                >
                  {contentDragOver ? (
                    <>
                      <Upload className="h-5 w-5 text-teal-400 mx-auto mb-1" />
                      <p className="text-xs text-teal-400 font-medium">Drop file here</p>
                    </>
                  ) : (
                    <>
                      <Upload className="h-5 w-5 text-slate-500 mx-auto mb-1" />
                      <p className="text-xs text-slate-400">Drop .docx / .txt or click to browse</p>
                      <p className="text-[10px] text-slate-600 mt-0.5">Extracted on generate — no wait</p>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Logo Upload */}
        {!hasResult && (
          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
              <FileImage className="h-3 w-3 text-teal-400" />
              Logo
              <span className="text-[10px] text-slate-600 font-normal ml-auto">optional</span>
            </label>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              onChange={handleLogoUpload}
              className="hidden"
              aria-label="Upload logo"
            />
            <div
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setLogoDragOver(false);
                const file = e.dataTransfer.files?.[0];
                if (file) handleLogoPick(file);
              }}
              onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setLogoDragOver(true); }}
              onDragEnter={(e) => { e.preventDefault(); e.stopPropagation(); setLogoDragOver(true); }}
              onDragLeave={() => setLogoDragOver(false)}
              className={`border-2 border-dashed rounded-lg transition-all ${
                logoDragOver
                  ? 'border-teal-400 bg-teal-500/10'
                  : 'border-slate-700/60 hover:border-teal-500/30'
              }`}
            >
              {logoFile && logoPreview ? (
                <div className="flex items-center gap-2 px-3 py-2">
                  <img
                    src={logoPreview}
                    alt="Logo"
                    className="h-8 w-8 rounded object-contain bg-white/5"
                  />
                  <span className="text-[11px] text-slate-300 truncate flex-1">{logoFile.name}</span>
                  <button
                    type="button"
                    aria-label="Remove logo"
                    onClick={clearLogo}
                    className="p-0.5 rounded-full hover:bg-red-500/20 text-slate-600 hover:text-red-400 transition-colors"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <div
                  onClick={() => logoInputRef.current?.click()}
                  className="p-2.5 cursor-pointer text-center hover:bg-teal-500/5 transition-all rounded-md"
                >
                  {logoDragOver ? (
                    <>
                      <Upload className="h-4 w-4 text-teal-400 mx-auto mb-0.5" />
                      <p className="text-[10px] text-teal-400 font-medium">Drop logo here</p>
                    </>
                  ) : (
                    <>
                      <Upload className="h-4 w-4 text-slate-500 mx-auto mb-0.5" />
                      <p className="text-[10px] text-slate-500">Drop logo or click to browse</p>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Template Picker */}
        {!hasResult && templates.length > 0 && (
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => setShowTemplates(!showTemplates)}
              className="flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-slate-100 transition-colors w-full"
            >
              <LayoutTemplate className="h-3 w-3 text-teal-400" />
              Template
              <ChevronDown
                className={`h-3 w-3 transition-transform ml-auto ${showTemplates ? 'rotate-0' : '-rotate-90'}`}
              />
              {config.template_id != null && (
                <span className="text-[10px] text-teal-400/70 ml-1">
                  #{config.template_id}
                </span>
              )}
            </button>

            <AnimatePresence>
              {showTemplates && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="space-y-1.5 overflow-hidden"
                >
                  {/* No template option */}
                  <button
                    type="button"
                    onClick={() => update('template_id', null)}
                    className={`w-full py-1.5 px-2.5 rounded-md text-[11px] text-left transition-all ${
                      config.template_id == null
                        ? 'bg-teal-500/15 text-teal-400 border border-teal-500/25'
                        : 'bg-[#0f0f18] text-slate-500 border border-slate-800/30 hover:text-slate-400 hover:border-slate-700/50'
                    }`}
                  >
                    <span className="font-medium">Auto (LLM)</span>
                    <span className="opacity-60 ml-1.5">— AI generates layout</span>
                  </button>

                  {/* Random + Browse Library */}
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const pick = templates[Math.floor(Math.random() * templates.length)];
                        if (pick) {
                          update('template_id', pick.id);
                          update('paper_size', 'bifold');
                        }
                      }}
                      className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-md text-[11px] font-medium bg-[#0f0f18] text-slate-400 border border-slate-800/30 hover:text-teal-400 hover:border-teal-500/25 hover:bg-teal-500/5 transition-all"
                    >
                      <Shuffle className="h-3.5 w-3.5" />
                      Random
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowLibrary(true)}
                      className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-md text-[11px] font-medium bg-[#0f0f18] text-slate-400 border border-slate-800/30 hover:text-teal-400 hover:border-teal-500/25 hover:bg-teal-500/5 transition-all"
                    >
                      <Library className="h-3.5 w-3.5" />
                      Browse Library
                    </button>
                  </div>

                  {/* Selected template badge */}
                  {config.template_id != null && (() => {
                    const sel = templates.find((t) => t.id === config.template_id);
                    return sel ? (
                      <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-md bg-teal-500/10 border border-teal-500/20">
                        {sel.theme === 'dark' ? (
                          <Moon className="h-3 w-3 text-indigo-400 shrink-0" />
                        ) : (
                          <Sun className="h-3 w-3 text-amber-400 shrink-0" />
                        )}
                        <span className="text-[11px] text-teal-300 font-medium truncate">
                          #{sel.id} — {sel.name}
                        </span>
                        <button
                          type="button"
                          aria-label="Clear template"
                          onClick={() => update('template_id', null)}
                          className="ml-auto p-0.5 rounded-full hover:bg-red-500/20 text-slate-500 hover:text-red-400 transition-colors"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ) : null;
                  })()}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Template Library Modal */}
            <TemplateLibraryModal
              open={showLibrary}
              onClose={() => setShowLibrary(false)}
              templates={templates}
              selectedId={config.template_id}
              onSelect={(t) => {
                update('template_id', t.id);
                update('paper_size', 'bifold');
              }}
            />
          </div>
        )}

        {/* Collapsible Settings */}
        <button
          type="button"
          onClick={() => setShowSettings(!showSettings)}
          className="flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors w-full"
        >
          <ChevronDown
            className={`h-3 w-3 transition-transform ${showSettings ? 'rotate-0' : '-rotate-90'}`}
          />
          Settings
        </button>

        <AnimatePresence>
          {showSettings && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="space-y-4 overflow-hidden"
            >
              {/* Language */}
              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                  <Globe className="h-3 w-3 text-teal-400" />
                  Language
                </label>
                <div className="flex gap-1.5">
                  {([['vi', 'VI'], ['en', 'EN']] as const).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => update('language', val)}
                      className={`flex-1 py-1.5 rounded-md text-xs font-medium transition-all ${
                        config.language === val
                          ? 'bg-teal-500/15 text-teal-400 border border-teal-500/25'
                          : 'bg-[#0f0f18] text-slate-500 border border-slate-800/30 hover:text-slate-400 hover:border-slate-700/50'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Paper Size — Dropdown */}
              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                  <FileText className="h-3 w-3 text-teal-400" />
                  Paper Size
                </label>
                <div className="relative">
                  <select
                    value={config.paper_size}
                    onChange={(e) => update('paper_size', e.target.value as BrochureConfig['paper_size'])}
                    aria-label="Paper size"
                    className="w-full appearance-none rounded-md bg-[#0f0f18] border border-slate-800/40 px-3 py-2 pr-8 text-xs text-slate-200 focus:border-teal-500/40 focus:outline-none cursor-pointer"
                  >
                    {PAPER_SIZE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label} — {opt.desc}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500 pointer-events-none" />
                </div>

                {/* Custom Size Inputs */}
                <AnimatePresence>
                  {config.paper_size === 'custom' && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="flex gap-2 pt-1"
                    >
                      <div className="flex-1">
                        <label className="text-[10px] text-slate-500">Width (mm)</label>
                        <input
                          type="number"
                          value={config.width_mm || ''}
                          onChange={(e) => update('width_mm', Number(e.target.value) || null)}
                          placeholder="210"
                          className="w-full rounded-md bg-[#0f0f18] border border-slate-800/40 px-2 py-1.5 text-sm text-slate-200 focus:border-teal-500/40 focus:outline-none"
                        />
                      </div>
                      <div className="flex-1">
                        <label className="text-[10px] text-slate-500">Height (mm)</label>
                        <input
                          type="number"
                          value={config.height_mm || ''}
                          onChange={(e) => update('height_mm', Number(e.target.value) || null)}
                          placeholder="297"
                          className="w-full rounded-md bg-[#0f0f18] border border-slate-800/40 px-2 py-1.5 text-sm text-slate-200 focus:border-teal-500/40 focus:outline-none"
                        />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* LLM Provider (collapsible) */}
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => setShowLLMConfig(!showLLMConfig)}
                  className="flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-300 transition-colors"
                >
                  <Cpu className="h-3 w-3" />
                  LLM Provider
                  <ChevronDown
                    className={`h-3 w-3 transition-transform ${showLLMConfig ? 'rotate-180' : ''}`}
                  />
                </button>

                <AnimatePresence>
                  {showLLMConfig && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="space-y-2"
                    >
                      <div className="grid grid-cols-1 gap-1.5">
                        {LLM_PROVIDER_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => update('provider', opt.value)}
                            className={`py-1.5 px-3 rounded-md text-xs transition-all text-left ${
                              config.provider === opt.value
                                ? 'bg-teal-500/15 text-teal-400 border border-teal-500/25'
                                : 'bg-[#0f0f18] text-slate-500 border border-slate-800/30 hover:text-slate-400 hover:border-slate-700/50'
                            }`}
                          >
                            <span className="font-medium">{opt.label}</span>
                            <span className="opacity-60 ml-2">{opt.desc}</span>
                          </button>
                        ))}
                      </div>

                      {config.provider === 'anthropic' && (
                        <div className="space-y-1.5">
                          <label className="flex items-center gap-1 text-[10px] text-slate-500">
                            <Key className="h-2.5 w-2.5" />
                            API Key
                          </label>
                          <input
                            type="password"
                            value={config.api_key}
                            onChange={(e) => update('api_key', e.target.value)}
                            placeholder="sk-ant-..."
                            className="w-full rounded-md bg-[#0f0f18] border border-slate-800/40 px-2 py-1.5 text-xs text-slate-200 focus:border-teal-500/40"
                          />
                          <label className="flex items-center gap-1 text-[10px] text-slate-500">
                            Model (optional)
                          </label>
                          <input
                            type="text"
                            value={config.model}
                            onChange={(e) => update('model', e.target.value)}
                            placeholder="claude-opus-4-6"
                            className="w-full rounded-md bg-[#0f0f18] border border-slate-800/40 px-2 py-1.5 text-xs text-slate-200 focus:border-teal-500/40"
                          />
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Chat History */}
      {chatHistory.length > 0 && (
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar space-y-2 py-2 border-t border-slate-800/20">
          {chatHistory.map((msg, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className={`flex gap-2 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {msg.role === 'assistant' && (
                <div className="h-5 w-5 rounded-full bg-teal-500/15 flex items-center justify-center shrink-0 mt-0.5">
                  <Bot className="h-3 w-3 text-teal-400" />
                </div>
              )}
              <div
                className={`max-w-[85%] rounded-lg px-3 py-2 text-xs leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-teal-500/15 text-teal-200 border border-teal-500/20'
                    : msg.content.startsWith('Error')
                      ? 'bg-red-500/10 text-red-300 border border-red-500/15'
                      : 'bg-[#0f0f18] text-slate-300 border border-slate-800/30'
                }`}
              >
                <p className="whitespace-pre-wrap">{msg.content}</p>
              </div>
              {msg.role === 'user' && (
                <div className="h-5 w-5 rounded-full bg-slate-700/40 flex items-center justify-center shrink-0 mt-0.5">
                  <User className="h-3 w-3 text-slate-400" />
                </div>
              )}
            </motion.div>
          ))}
          <div ref={chatEndRef} />
        </div>
      )}

      {/* Prompt Input */}
      <form onSubmit={handleSubmit} className="shrink-0">
        <input
          ref={fileInputRef}
          type="file"
          accept=".docx,.txt,.md"
          onChange={handleFileUpload}
          className="hidden"
          aria-label="Upload content file"
        />

        <div className="relative rounded-lg bg-[#0f0f18] border border-slate-800/40 focus-within:border-teal-500/40 focus-within:ring-1 focus-within:ring-teal-500/15 transition-all">
          <textarea
            ref={inputRef}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={handleKeyDown}
            onDrop={(e) => {
              const file = e.dataTransfer.files?.[0];
              if (file && /\.(docx|txt|md)$/i.test(file.name)) {
                e.preventDefault();
                e.stopPropagation();
                pickContentFile(file);
              }
            }}
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes('Files')) {
                e.preventDefault();
              }
            }}
            placeholder={
              hasResult
                ? 'Nhập prompt để chỉnh sửa brochure...\nVD: đổi màu header, thêm section mới...'
                : contentFile
                  ? 'Bổ sung hướng dẫn (không bắt buộc)...\nVD: tone chuyên nghiệp, thêm contact page...'
                  : 'Nhập nội dung brochure hoặc tải file ở trên...\nVD: tên sản phẩm, mô tả, tính năng...'
            }
            rows={3}
            className="w-full bg-transparent px-3 py-2.5 pr-12 text-xs text-slate-200 placeholder-slate-600 resize-none font-mono leading-relaxed focus:outline-none"
          />
          <button
            type="submit"
            disabled={!canSubmit}
            className={`absolute right-2 bottom-2 p-1.5 rounded-md transition-all ${
              canSubmit
                ? 'bg-teal-500/20 text-teal-400 hover:bg-teal-500/30'
                : 'text-slate-700 cursor-not-allowed'
            }`}
          >
            {isRunning ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </button>
        </div>
        {/* Generate button — only in generate mode */}
        {!hasResult && (
          <button
            type="button"
            disabled={!canSubmit}
            onClick={handleGenerate}
            className={`w-full mt-2 py-2 rounded-lg text-xs font-medium flex items-center justify-center gap-2 transition-all ${
              canSubmit
                ? 'bg-teal-500/20 text-teal-400 border border-teal-500/25 hover:bg-teal-500/30'
                : 'bg-slate-800/30 text-slate-600 border border-slate-800/20 cursor-not-allowed'
            }`}
          >
            {isRunning ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Generating...
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" />
                Generate Brochure
              </>
            )}
          </button>
        )}

        <div className="flex items-center justify-between mt-1.5 px-1">
          <span className="text-[10px] text-slate-600">
            {hasResult
              ? 'Edit mode · Enter to send'
              : contentFile
                ? `${contentFile.name} loaded · prompt = instructions`
                : 'Upload content file or type content below'}
          </span>
          {!hasResult && !contentFile && prompt.trim() && (
            <span className="text-[10px] text-amber-500/70">
              No content file — prompt used as content
            </span>
          )}
          {hasResult && (
            <span className="flex items-center gap-1 text-[10px] text-teal-500/60">
              <Sparkles className="h-2.5 w-2.5" />
              AI will edit your brochure
            </span>
          )}
        </div>
      </form>
    </div>
  );
}
