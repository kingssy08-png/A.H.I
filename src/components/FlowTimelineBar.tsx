import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Download,
  Film,
  Loader2,
  Minus,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { FlowShot } from '../types/flowStudio';
import { CAMERA_PRESETS } from '../utils/directorPromptExpander';

interface FlowTimelineBarProps {
  timeline: FlowShot[];
  activeShotId: string;
  exportScope: 'shot' | 'sequence';
  onChangeExportScope: (scope: 'shot' | 'sequence') => void;
  onSelectShot: (shotId: string) => void;
  onAddShot: () => void;
  onDuplicateShot: (shotId: string) => void;
  onDeleteShot: (shotId: string) => void;
  onMoveShot: (shotId: string, direction: 'left' | 'right') => void;
  onAdjustHoldDuration: (shotId: string, delta: number) => void;
  onRenderAndDownload: () => void;
  onCancelRender: () => void;
  isRendering: boolean;
  renderProgress: number;
  renderStatusText: string;
  downloadArtifact: { url: string; filename: string; sizeMb: string } | null;
  onCopyVeoPrompt: () => void;
  copiedVeo: boolean;
}

export function FlowTimelineBar({
  timeline,
  activeShotId,
  exportScope,
  onChangeExportScope,
  onSelectShot,
  onAddShot,
  onDuplicateShot,
  onDeleteShot,
  onMoveShot,
  onAdjustHoldDuration,
  onRenderAndDownload,
  onCancelRender,
  isRendering,
  renderProgress,
  renderStatusText,
  downloadArtifact,
  onCopyVeoPrompt,
  copiedVeo,
}: FlowTimelineBarProps) {
  const totalSeconds = timeline.reduce(
    (sum, s) => sum + Math.max(2, s.holdDuration || s.duration || 6),
    0
  );

  return (
    <section
      aria-label="Scenebuilder Multi-Shot Timeline"
      className="bg-[#0C1018] border border-white/10 rounded-2xl p-4 space-y-4"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <h2 className="text-sm font-semibold text-slate-100">Scenebuilder Timeline</h2>
          <span className="text-slate-600">·</span>
          <span className="text-slate-400 font-mono tabular-nums">
            {timeline.length} {timeline.length === 1 ? 'shot' : 'shots'} · {totalSeconds}s total
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onAddShot}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#07090E] border border-cyan-400/45 hover:border-cyan-400 text-cyan-300 text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Add Shot to Scene</span>
          </button>

          <button
            type="button"
            onClick={onCopyVeoPrompt}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#07090E] border border-white/15 hover:border-white/30 text-slate-200 text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap"
          >
            {copiedVeo ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-cyan-300" />
            )}
            <span>{copiedVeo ? 'Copied Veo 3.1 Prompt' : 'Copy Veo 3.1 Prompt'}</span>
          </button>
        </div>
      </div>

      {/* Horizontal Scenebuilder Shot Cards */}
      <div className="flex items-stretch gap-3 overflow-x-auto pb-2 snap-x">
        {timeline.map((shot, idx) => {
          const isActive = shot.id === activeShotId;
          const presetLabel =
            CAMERA_PRESETS.find((p) => p.id === shot.cameraPreset)?.label || 'Dolly In';
          const hold = Math.max(2, shot.holdDuration || shot.duration || 6);

          return (
            <div
              key={shot.id}
              className={`snap-start min-w-[235px] max-w-[255px] shrink-0 rounded-xl border p-3 flex flex-col justify-between gap-2.5 transition-colors ${
                isActive
                  ? 'bg-[#111927] border-cyan-400/70'
                  : 'bg-[#07090E] border-white/10 hover:border-white/25'
              }`}
            >
              {/* Clickable Card Body */}
              <button
                type="button"
                onClick={() => onSelectShot(shot.id)}
                className="text-left space-y-2 cursor-pointer w-full"
              >
                <div className="relative h-24 w-full rounded-lg overflow-hidden bg-[#05070B] border border-white/10 flex items-center justify-center">
                  {shot.thumbnailDataUrl ? (
                    <img
                      src={shot.thumbnailDataUrl}
                      alt={shot.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Film className="w-6 h-6 text-slate-600" />
                  )}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-2 py-1 flex items-center justify-between text-[11px] font-mono tabular-nums">
                    <span className="text-cyan-300 font-semibold">
                      #{String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="text-slate-200">{hold}s</span>
                  </div>
                </div>

                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-slate-100 truncate">
                    {shot.title}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {presetLabel} · {shot.aspectRatio}
                  </div>
                  {shot.renderedVideoKey && (
                    <div className="text-[11px] text-emerald-400 font-medium">
                      Saved in device vault
                    </div>
                  )}
                </div>
              </button>

              {/* Shot Controls: Hold Duration Stepper + Reorder + Duplicate + Delete */}
              <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-1">
                <div className="inline-flex items-center gap-1 bg-[#0C1018] border border-white/10 rounded-lg px-1 py-0.5">
                  <button
                    type="button"
                    aria-label="Decrease shot hold duration"
                    onClick={() => onAdjustHoldDuration(shot.id, -1)}
                    className="w-7 h-7 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="text-[11px] font-mono tabular-nums text-slate-200 px-1">
                    {hold}s
                  </span>
                  <button
                    type="button"
                    aria-label="Increase shot hold duration"
                    onClick={() => onAdjustHoldDuration(shot.id, 1)}
                    className="w-7 h-7 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>

                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onMoveShot(shot.id, 'left')}
                    aria-label="Move shot earlier"
                    title="Move Left"
                    className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/5 disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === timeline.length - 1}
                    onClick={() => onMoveShot(shot.id, 'right')}
                    aria-label="Move shot later"
                    title="Move Right"
                    className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/5 disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicateShot(shot.id)}
                    aria-label="Duplicate shot"
                    title="Duplicate Shot"
                    className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-white/5 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={timeline.length <= 1}
                    onClick={() => onDeleteShot(shot.id)}
                    aria-label="Delete shot"
                    title="Delete Shot"
                    className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-red-400 hover:bg-white/5 disabled:opacity-30 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Export Bar */}
      <div className="pt-3 border-t border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-400">Export Scope:</span>
          <div className="inline-flex p-0.5 rounded-lg bg-[#07090E] border border-white/10">
            <button
              type="button"
              disabled={isRendering}
              onClick={() => onChangeExportScope('shot')}
              className={`min-h-[38px] px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
                exportScope === 'shot'
                  ? 'bg-cyan-400 text-[#07090E] font-semibold'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              Active Shot
            </button>
            <button
              type="button"
              disabled={isRendering}
              onClick={() => onChangeExportScope('sequence')}
              className={`min-h-[38px] px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
                exportScope === 'sequence'
                  ? 'bg-cyan-400 text-[#07090E] font-semibold'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              Full Sequence ({timeline.length} shots · {totalSeconds}s)
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isRendering ? (
            <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
              <div className="flex-1 md:w-64 space-y-1">
                <div className="flex items-center justify-between text-[11px] text-slate-300">
                  <span className="truncate flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400 shrink-0" />
                    {renderStatusText}
                  </span>
                  <span className="font-mono tabular-nums text-cyan-300 ml-2">
                    {renderProgress}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#07090E] overflow-hidden border border-white/10">
                  <div
                    className="h-full bg-cyan-400 transition-all duration-150"
                    style={{ width: `${renderProgress}%` }}
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={onCancelRender}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-950/60 border border-red-500/40 hover:bg-red-900/60 text-red-200 text-xs font-semibold cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span>Cancel</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onRenderAndDownload}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-[#07090E] text-xs font-bold cursor-pointer transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>Render &amp; Download Video</span>
            </button>
          )}

          {downloadArtifact && !isRendering && (
            <a
              href={downloadArtifact.url}
              download={downloadArtifact.filename}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#07090E] border border-emerald-400/50 hover:border-emerald-300 text-emerald-300 text-xs font-semibold whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>
                Save {downloadArtifact.filename} ({downloadArtifact.sizeMb} MB)
              </span>
            </a>
          )}
        </div>
      </div>
    </section>
  );
}
