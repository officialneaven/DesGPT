import { Download, Plus } from 'lucide-react';
import { useBuilderStore } from './builderStore';
import TransformSection from './TransformSection';
import AppearanceSection from './AppearanceSection';
import TextSection from './TextSection';
import ImageSection from './ImageSection';
import ShadowSection from './ShadowSection';
import FiltersSection from './FiltersSection';
import AlignmentToolbar from './AlignmentToolbar';
import PaperSizeSelector from './PaperSizeSelector';
import SnapSettings from './SnapSettings';
import ShapePresets from './ShapePresets';
import CollapsibleSection from './CollapsibleSection';

export default function PropertiesPanel() {
  const selectedIds = useBuilderStore((s) => s.selectedIds);
  const canvas = useBuilderStore((s) => s.canvas);
  const setExportModalOpen = useBuilderStore((s) => s.setExportModalOpen);

  const getObjectTypeName = () => {
    if (!canvas || selectedIds.length === 0) return '';
    if (selectedIds.length > 1) return 'Mixed';
    const obj = canvas.getActiveObject();
    if (!obj) return '';
    const t = (obj.type || '').toLowerCase();
    if (t === 'rect') return 'Rectangle';
    if (t === 'ellipse') return 'Ellipse';
    if (t === 'polygon') return 'Polygon';
    if (t.includes('text')) return 'Text';
    if (t === 'image') return 'Image';
    if (t === 'line') return 'Line';
    if (t === 'path') return 'Path';
    if (t === 'group' || t === 'activeselection') return 'Group';
    return 'Object';
  };

  const typeName = getObjectTypeName();

  return (
    <div className="w-[280px] shrink-0 bg-[#0d0d14] border-l border-slate-700/50 flex flex-col h-full overflow-hidden text-slate-300">
      {/* Header */}
      <div className="px-3 py-2.5 border-b border-slate-700/50 flex items-center justify-between min-h-10">
        {selectedIds.length > 0 ? (
          <span className="text-[11px] font-semibold text-slate-300">{typeName}</span>
        ) : (
          <span className="text-[11px] font-semibold text-slate-300">Design</span>
        )}
      </div>

      <div className="flex-1 overflow-y-auto scrollbar-thin">
        {selectedIds.length === 0 ? (
          <>
            <CollapsibleSection title="Paper Size">
              <div className="px-3 pb-2.5">
                <PaperSizeSelector />
              </div>
            </CollapsibleSection>
            <div className="h-px bg-slate-700/50" />

            <CollapsibleSection title="Snap & Grid">
              <div className="px-3 pb-2.5">
                <SnapSettings />
              </div>
            </CollapsibleSection>
            <div className="h-px bg-slate-700/50" />

            <CollapsibleSection title="Quick Shapes">
              <div className="px-3 pb-2.5">
                <ShapePresets />
              </div>
            </CollapsibleSection>
            <div className="h-px bg-slate-700/50" />

            <div className="text-[11px] text-slate-500 text-center pt-6">
              Select an element to edit properties
            </div>
          </>
        ) : (
          <>
            {/* Position + Layout */}
            <TransformSection />
            <div className="h-px bg-slate-700/50" />

            {/* Alignment */}
            <CollapsibleSection title="Alignment">
              <div className="px-3 pb-2.5">
                <AlignmentToolbar />
              </div>
            </CollapsibleSection>
            <div className="h-px bg-slate-700/50" />

            {/* Fill + Stroke + Opacity */}
            <AppearanceSection />
            <div className="h-px bg-slate-700/50" />

            {/* Effects (Shadow, Blend) */}
            <CollapsibleSection title="Effects" defaultOpen={false}>
              <div className="px-3 pb-2.5">
                <ShadowSection />
              </div>
            </CollapsibleSection>
            <div className="h-px bg-slate-700/50" />

            {/* Text properties */}
            <TextSection />
            <div className="h-px bg-slate-700/50" />

            {/* Image properties */}
            <CollapsibleSection title="Image">
              <div className="px-3 pb-2.5">
                <ImageSection />
              </div>
            </CollapsibleSection>
            <div className="h-px bg-slate-700/50" />

            {/* Filters */}
            <CollapsibleSection title="Filters" defaultOpen={false}>
              <div className="px-3 pb-2.5">
                <FiltersSection />
              </div>
            </CollapsibleSection>
            <div className="h-px bg-slate-700/50" />

            {/* Export */}
            <CollapsibleSection title="Export" defaultOpen={false}>
              <div className="px-3 pb-2.5 space-y-2">
                <button
                  type="button"
                  onClick={() => setExportModalOpen(true)}
                  className="w-full flex items-center justify-center gap-2 h-8 rounded bg-slate-800/50 border border-slate-700/50 text-slate-300 hover:bg-teal-500/15 hover:border-teal-500/30 hover:text-teal-400 transition-colors text-xs"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export
                </button>
              </div>
            </CollapsibleSection>
          </>
        )}
      </div>
    </div>
  );
}
