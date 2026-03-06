import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Download,
  FileDown,
  Link2,
  Check,
  Loader2,
  Trash2,
  RotateCcw,
  Pencil,
} from 'lucide-react';
import { exportBrochurePdf, deleteBrochure } from '../../api/brochure';

interface BrochureActionsProps {
  brochureId: string | null;
  previewUrl: string | null;
  paperSize: string;
  onReset: () => void;
  layout?: 'horizontal' | 'vertical';
}

export default function BrochureActions({
  brochureId,
  previewUrl,
  paperSize,
  onReset,
  layout = 'vertical',
}: BrochureActionsProps) {
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);
  const [exporting, setExporting] = useState(false);

  if (!brochureId || !previewUrl) return null;

  const shareUrl = `${window.location.origin}/api${previewUrl}`;

  const copyLink = async () => {
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const downloadPdf = async () => {
    setExporting(true);
    try {
      const blob = await exportBrochurePdf(brochureId, paperSize);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `brochure_${brochureId}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('PDF export failed:', err);
    } finally {
      setExporting(false);
    }
  };

  const downloadHtml = () => {
    const a = document.createElement('a');
    a.href = shareUrl;
    a.download = `brochure_${brochureId}.html`;
    a.click();
  };

  const handleDelete = async () => {
    try {
      await deleteBrochure(brochureId);
      onReset();
    } catch (err) {
      console.error('Delete failed:', err);
    }
  };

  // Horizontal layout for top bar
  if (layout === 'horizontal') {
    return (
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={copyLink}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-500/10 border border-teal-500/20 text-xs text-teal-400 hover:bg-teal-500/20 transition-all"
        >
          {copied ? <Check className="h-3 w-3" /> : <Link2 className="h-3 w-3" />}
          {copied ? 'Copied' : 'Share'}
        </button>

        <button
          type="button"
          onClick={downloadPdf}
          disabled={exporting}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-400 hover:bg-emerald-500/20 transition-all disabled:opacity-50"
        >
          {exporting ? <Loader2 className="h-3 w-3 animate-spin" /> : <FileDown className="h-3 w-3" />}
          PDF
        </button>

        <button
          type="button"
          onClick={downloadHtml}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-700/30 border border-slate-700/30 text-xs text-slate-400 hover:bg-slate-700/50 transition-all"
        >
          <Download className="h-3 w-3" />
          HTML
        </button>

        <button
          type="button"
          onClick={() => navigate(`/builder?brochure=${brochureId}`)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-500/10 border border-violet-500/20 text-xs text-violet-400 hover:bg-violet-500/20 transition-all"
        >
          <Pencil className="h-3 w-3" />
          Edit
        </button>

        <div className="w-px h-4 bg-slate-700/50 mx-1" />

        <button
          type="button"
          onClick={onReset}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-slate-500 hover:text-slate-300 hover:bg-slate-700/30 transition-all"
        >
          <RotateCcw className="h-3 w-3" />
          New
        </button>

        <button
          type="button"
          onClick={handleDelete}
          title="Delete brochure"
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-red-400/50 hover:text-red-400 hover:bg-red-500/10 transition-all"
        >
          <Trash2 className="h-3 w-3" />
        </button>
      </div>
    );
  }

  // Vertical layout (fallback)
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-slate-300">Share Link</label>
        <div className="flex gap-2">
          <input
            readOnly
            value={shareUrl}
            title="Share URL"
            className="flex-1 rounded-lg bg-slate-800/50 border border-slate-700/60 px-2 py-1.5 text-xs text-slate-300 truncate"
          />
          <button
            type="button"
            onClick={copyLink}
            className="px-3 py-1.5 rounded-lg bg-slate-700/50 border border-slate-700/40 text-xs text-slate-300 hover:bg-slate-600/50 transition-all flex items-center gap-1"
          >
            {copied ? <Check className="h-3 w-3 text-green-400" /> : <Link2 className="h-3 w-3" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={downloadPdf}
          disabled={exporting}
          className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600/20 border border-emerald-500/30 text-xs text-emerald-400 hover:bg-emerald-600/30 transition-all disabled:opacity-50"
        >
          {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileDown className="h-3.5 w-3.5" />}
          Export PDF
        </button>

        <button
          type="button"
          onClick={downloadHtml}
          className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-700/30 border border-slate-700/40 text-xs text-slate-400 hover:bg-slate-700/50 transition-all"
        >
          <Download className="h-3.5 w-3.5" />
          Download HTML
        </button>
      </div>

      <button
        type="button"
        onClick={() => navigate(`/builder?brochure=${brochureId}`)}
        className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-violet-600/20 border border-violet-500/30 text-xs text-violet-400 hover:bg-violet-600/30 transition-all"
      >
        <Pencil className="h-3.5 w-3.5" />
        Edit in Builder
      </button>

      <button
        type="button"
        onClick={handleDelete}
        className="flex items-center gap-1.5 text-xs text-red-400/60 hover:text-red-400 transition-colors"
      >
        <Trash2 className="h-3 w-3" />
        Delete brochure
      </button>
    </div>
  );
}
