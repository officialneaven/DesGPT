import { useState, useRef, useEffect } from 'react';
import { motion } from 'framer-motion';
import type { LayerInfo } from './builder.types';
import { useBuilderStore } from './builderStore';

/**
 * Figma-style colored thumbnail icon for each layer type.
 * Returns a small colored square/shape that matches Figma's layer panel icons.
 */
function LayerTypeIcon({ type, isSelected }: { type: LayerInfo['type']; isSelected: boolean }) {
  const size = 16;

  switch (type) {
    case 'rect':
    case 'frame':
      // Blue/purple filled rectangle — Figma uses this for frames/rectangles
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" className="shrink-0">
          <rect x="2" y="2" width="12" height="12" rx="2" fill={isSelected ? '#2dd4bf' : '#7b61ff'} />
        </svg>
      );
    case 'ellipse':
      // Green circle for ellipses
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" className="shrink-0">
          <circle cx="8" cy="8" r="6" fill={isSelected ? '#2dd4bf' : '#1bc47d'} />
        </svg>
      );
    case 'text':
      // Gray "T" text icon
      return (
        <div className="shrink-0 flex items-center justify-center w-4 h-4">
          <span
            className={`text-[11px] font-bold leading-none ${
              isSelected ? 'text-teal-400' : 'text-slate-400'
            }`}
          >
            T
          </span>
        </div>
      );
    case 'image':
      // Yellow/amber diamond for images (Figma uses yellow for images)
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" className="shrink-0">
          <rect x="2" y="2" width="12" height="12" rx="1.5" fill={isSelected ? '#2dd4bf' : '#f5a623'} />
          <circle cx="6" cy="6" r="1.5" fill="rgba(255,255,255,0.7)" />
          <path d="M3 12l3-4 2 2 2-3 3 5z" fill="rgba(255,255,255,0.5)" />
        </svg>
      );
    case 'polygon':
      // Orange pentagon for polygons
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" className="shrink-0">
          <polygon points="8,1 15,6 13,14 3,14 1,6" fill={isSelected ? '#2dd4bf' : '#f97316'} />
        </svg>
      );
    case 'group':
      // Purple frame group icon
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" className="shrink-0">
          <rect x="1" y="1" width="6" height="6" rx="1" fill={isSelected ? '#2dd4bf' : '#7b61ff'} opacity="0.7" />
          <rect x="9" y="1" width="6" height="6" rx="1" fill={isSelected ? '#2dd4bf' : '#7b61ff'} opacity="0.5" />
          <rect x="1" y="9" width="6" height="6" rx="1" fill={isSelected ? '#2dd4bf' : '#7b61ff'} opacity="0.5" />
          <rect x="9" y="9" width="6" height="6" rx="1" fill={isSelected ? '#2dd4bf' : '#7b61ff'} opacity="0.7" />
        </svg>
      );
    case 'line':
      // Cyan diagonal line
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" className="shrink-0">
          <line x1="3" y1="13" x2="13" y2="3" stroke={isSelected ? '#2dd4bf' : '#56ccf2'} strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'path':
      // Magenta curved path / pen tool
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" className="shrink-0">
          <path d="M3 12 Q8 2 13 8" stroke={isSelected ? '#2dd4bf' : '#e056a0'} strokeWidth="2" fill="none" strokeLinecap="round" />
        </svg>
      );
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" className="shrink-0">
          <rect x="2" y="2" width="12" height="12" rx="2" fill={isSelected ? '#2dd4bf' : '#666'} />
        </svg>
      );
  }
}

/** Lock icon (padlock) */
function LockIcon({ locked }: { locked: boolean }) {
  if (locked) {
    return (
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
        <rect x="3" y="6" width="8" height="6" rx="1" stroke="currentColor" strokeWidth="1.2" />
        <path d="M5 6V4.5a2 2 0 014 0V6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
      <rect x="3" y="6" width="8" height="6" rx="1" stroke="currentColor" strokeWidth="1.2" />
      <path d="M5 6V4.5a2 2 0 014 0" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

/** Eye icon (visibility) */
function EyeIcon({ visible }: { visible: boolean }) {
  if (visible) {
    return (
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
        <path d="M1 7s2.5-4 6-4 6 4 6 4-2.5 4-6 4-6-4-6-4z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
        <circle cx="7" cy="7" r="1.5" stroke="currentColor" strokeWidth="1.2" />
      </svg>
    );
  }
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
      <path d="M1 7s2.5-4 6-4 6 4 6 4-2.5 4-6 4-6-4-6-4z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
      <circle cx="7" cy="7" r="1.5" stroke="currentColor" strokeWidth="1.2" />
      <line x1="2" y1="12" x2="12" y2="2" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

interface Props {
  layer: LayerInfo;
  index: number;
  depth: number;
  onDragStart: (index: number) => void;
  onDragOver: (index: number) => void;
  onDragEnd: () => void;
}

export default function LayerItem({ layer, index, depth, onDragStart, onDragOver, onDragEnd }: Props) {
  const selectedIds = useBuilderStore((s) => s.selectedIds);
  const canvas = useBuilderStore((s) => s.canvas);
  const renameLayer = useBuilderStore((s) => s.renameLayer);
  const toggleVisibility = useBuilderStore((s) => s.toggleVisibility);
  const toggleLock = useBuilderStore((s) => s.toggleLock);

  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(layer.name);
  const [isHovered, setIsHovered] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const isSelected = selectedIds.includes(layer.id);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const handleSelect = () => {
    if (!canvas) return;
    const obj = canvas.getObjects().find((o: any) => o.id === layer.id);
    if (!obj) return;
    canvas.discardActiveObject();
    canvas.setActiveObject(obj);
    canvas.requestRenderAll();
  };

  const commitRename = () => {
    setIsEditing(false);
    if (editName.trim() && editName !== layer.name) {
      renameLayer(layer.id, editName.trim());
    } else {
      setEditName(layer.name);
    }
  };

  // Indentation for nested groups: 16px per depth level
  const indent = depth * 16;

  return (
    <motion.div
      layout
      draggable
      onDragStart={() => onDragStart(index)}
      onDragOver={(e) => {
        e.preventDefault();
        onDragOver(index);
      }}
      onDragEnd={onDragEnd}
      onClick={handleSelect}
      onDoubleClick={() => setIsEditing(true)}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`flex items-center h-8 cursor-pointer transition-colors ${
        isSelected
          ? 'bg-teal-500/15'
          : isHovered
            ? 'bg-slate-700/50'
            : 'bg-transparent'
      } ${layer.locked ? 'opacity-60' : ''}`}
      style={{ paddingLeft: 8 + indent }}
    >
      {/* Expand arrow placeholder for groups (future nesting) */}
      <div className="w-3 shrink-0 flex items-center justify-center">
        {layer.type === 'group' && (
          <svg width="8" height="8" viewBox="0 0 8 8" fill="none" className="text-slate-400">
            <path d="M2 1l4 3-4 3z" fill="currentColor" />
          </svg>
        )}
      </div>

      {/* Layer type colored icon */}
      <div className="mx-1.5 shrink-0">
        <LayerTypeIcon type={layer.type} isSelected={isSelected} />
      </div>

      {/* Layer name */}
      {isEditing ? (
        <input
          ref={inputRef}
          type="text"
          value={editName}
          title="Layer name"
          placeholder="Layer name"
          onChange={(e) => setEditName(e.target.value)}
          onBlur={commitRename}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitRename();
            if (e.key === 'Escape') { setEditName(layer.name); setIsEditing(false); }
          }}
          onClick={(e) => e.stopPropagation()}
          className="flex-1 bg-slate-900 border border-teal-500/50 rounded px-1 py-0 text-[13px] text-white focus:outline-none min-w-0 h-5"
        />
      ) : (
        <span
          className={`flex-1 text-[13px] truncate leading-none ${
            isSelected ? 'text-white' : 'text-slate-300'
          }`}
        >
          {layer.name}
        </span>
      )}

      {/* Right side: Lock + Eye icons on hover (or always if toggled off) */}
      <div className="flex items-center gap-0 shrink-0 pr-2">
        {/* Lock */}
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); toggleLock(layer.id); }}
          className={`w-6 h-6 flex items-center justify-center rounded transition-all ${
            layer.locked
              ? 'text-slate-400 opacity-100'
              : isHovered
                ? 'text-slate-500 opacity-100 hover:text-slate-300'
                : 'opacity-0'
          }`}
          title={layer.locked ? 'Unlock layer' : 'Lock layer'}
        >
          <LockIcon locked={layer.locked} />
        </button>

        {/* Eye / Visibility */}
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); toggleVisibility(layer.id); }}
          className={`w-6 h-6 flex items-center justify-center rounded transition-all ${
            !layer.visible
              ? 'text-red-400/80 opacity-100'
              : isHovered
                ? 'text-slate-500 opacity-100 hover:text-slate-300'
                : 'opacity-0'
          }`}
          title={layer.visible ? 'Hide layer' : 'Show layer'}
        >
          <EyeIcon visible={layer.visible} />
        </button>
      </div>
    </motion.div>
  );
}
