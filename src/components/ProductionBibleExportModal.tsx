import { useState } from 'react';
import { Download, FileArchive, FileText, Loader2, Printer, X } from 'lucide-react';
import type { CinemaProject } from '../types/cinemaStudio';
import {
  buildProductionBibleHtml,
  buildProductionBibleMarkdown,
  createZipBlob,
  sourceUrlToBytes,
  type ZipFileEntry,
} from '../utils/zipBuilder';

interface ProductionBibleExportModalProps {
  isOpen: boolean;
  project: CinemaProject;
  onClose: () => void;
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function ProductionBibleExportModal({
  isOpen,
  project,
  onClose,
}: ProductionBibleExportModalProps) {
  const [isPackagingZip, setIsPackagingZip] = useState(false);

  if (!isOpen) return null;

  const safeSlug =
    (project.title || 'ahi-production')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'ahi-production';

  const handleDownloadHtml = () => {
    const html = buildProductionBibleHtml(project);
    triggerDownload(
      new Blob([html], { type: 'text/html;charset=utf-8' }),
      `${safeSlug}-production-bible.html`
    );
  };

  const handleDownloadZip = async () => {
    setIsPackagingZip(true);
    try {
      const encoder = new TextEncoder();
      const entries: ZipFileEntry[] = [
        {
          name: 'Production_Bible.md',
          data: encoder.encode(buildProductionBibleMarkdown(project)),
        },
        {
          name: 'Production_Bible_Printable.html',
          data: encoder.encode(buildProductionBibleHtml(project)),
        },
        {
          name: 'project_backup.json',
          data: encoder.encode(JSON.stringify(project, null, 2)),
        },
      ];

      for (const ch of project.characters) {
        if (ch.referenceImageUrl) {
          const fileData = await sourceUrlToBytes(ch.referenceImageUrl);
          if (fileData) {
            const charSlug = ch.name.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'character';
            entries.push({
              name: `characters/${charSlug}.${fileData.ext}`,
              data: fileData.bytes,
            });
          }
        }
      }

      for (const sc of project.scenes) {
        if (sc.frameImageUrl) {
          const fileData = await sourceUrlToBytes(sc.frameImageUrl);
          if (fileData) {
            entries.push({
              name: `frames/scene_${String(sc.sceneNumber).padStart(2, '0')}.${fileData.ext}`,
              data: fileData.bytes,
            });
          }
        }
        if (sc.voiceAudioUrl) {
          const audioData = await sourceUrlToBytes(sc.voiceAudioUrl);
          if (audioData) {
            entries.push({
              name: `audio/scene_${String(sc.sceneNumber).padStart(2, '0')}_voice.${audioData.ext}`,
              data: audioData.bytes,
            });
          }
        }
      }

      const zipBlob = createZipBlob(entries);
      triggerDownload(zipBlob, `${safeSlug}-production-bible.zip`);
    } finally {
      setIsPackagingZip(false);
    }
  };

  const framesReady = project.scenes.filter((s) => Boolean(s.frameImageUrl)).length;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#04060A]/88 backdrop-blur-lg flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Export Production Bible"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl rounded-2xl bg-[#0D111A] border border-white/10 shadow-[0_28px_80px_rgba(0,0,0,0.85)] overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-display font-semibold text-[#F8FAFC]">
              Export Production Bible
            </h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              {project.title || 'Untitled Production'} · {project.characters.length} characters ·{' '}
              {project.scenes.length} scenes · {framesReady} rendered frames
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isPackagingZip}
              onClick={() => void handleDownloadZip()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2DD4BF] hover:bg-[#34D399] disabled:opacity-50 text-[#07090E] text-xs font-bold cursor-pointer transition-colors"
            >
              {isPackagingZip ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileArchive className="w-3.5 h-3.5" />
              )}
              <span>Download Full ZIP</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadHtml}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[#F8FAFC] text-xs font-medium cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-[#2DD4BF]" />
              <span>Printable HTML</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[#F8FAFC] text-xs font-medium cursor-pointer transition-colors"
            >
              <Printer className="w-3.5 h-3.5 text-[#94A3B8]" />
              <span>Print / PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
              aria-label="Close export modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Clean Printable Preview */}
        <div className="p-6 overflow-y-auto space-y-6 bg-[#080B11] print:bg-white print:text-black">
          <div className="border-b border-white/10 pb-4 space-y-1.5">
            <div className="text-xs font-mono text-[#2DD4BF]">
              A.H.I — AI Cinema &amp; Animation Studio · Production Bible
            </div>
            <h3 className="text-2xl font-display font-bold text-[#F8FAFC]">
              {project.title || 'Untitled Production'}
            </h3>
            <div className="text-xs text-[#94A3B8]">
              {project.visualStyle} · {project.aspectRatio} · {project.scenes.length} Scenes
            </div>
            {project.logline && (
              <p className="text-sm text-[#E2E8F0] pt-1">{project.logline}</p>
            )}
          </div>

          <section className="space-y-2">
            <h4 className="text-xs font-semibold text-[#2DD4BF] uppercase tracking-wider flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5" />
              World &amp; Setting Bible — {project.worldBible.worldName || 'Story World'}
            </h4>
            <p className="text-sm text-[#E2E8F0] leading-relaxed">
              {project.worldBible.settingDescription || project.storyConcept}
            </p>
            <div className="text-xs text-[#94A3B8]">
              Atmosphere: {project.worldBible.timeAndAtmosphere} · Rules:{' '}
              {project.worldBible.consistencyRules}
            </div>
          </section>

          {project.characters.length > 0 && (
            <section className="space-y-3">
              <h4 className="text-xs font-semibold text-[#2DD4BF] uppercase tracking-wider">
                Locked Cast &amp; Character Sheets
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {project.characters.map((ch) => (
                  <div
                    key={ch.id}
                    className="rounded-xl border border-white/10 bg-[#0D111A] p-3.5 flex gap-3"
                  >
                    {ch.referenceImageUrl ? (
                      <img
                        src={ch.referenceImageUrl}
                        alt={ch.name}
                        className="w-14 h-14 rounded-lg object-cover border border-white/10 shrink-0"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center font-display font-bold text-[#2DD4BF] shrink-0">
                        {(ch.name[0] || 'C').toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0 text-xs space-y-1">
                      <div className="font-semibold text-[#F8FAFC]">
                        {ch.name}{' '}
                        <span className="font-normal text-[#94A3B8]">· {ch.role}</span>
                      </div>
                      <div className="text-[#94A3B8]">
                        <span className="text-[#CBD5E1]">Face:</span> {ch.face}
                      </div>
                      <div className="text-[#94A3B8]">
                        <span className="text-[#CBD5E1]">Hair:</span> {ch.hair}
                      </div>
                      <div className="text-[#94A3B8]">
                        <span className="text-[#CBD5E1]">Outfit:</span> {ch.outfit} ({ch.colors})
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="space-y-3">
            <h4 className="text-xs font-semibold text-[#2DD4BF] uppercase tracking-wider">
              Scene-by-Scene Script, Prompts &amp; Frames
            </h4>
            <div className="space-y-3">
              {project.scenes.map((sc) => (
                <div
                  key={sc.id}
                  className="rounded-xl border border-white/10 bg-[#0D111A] p-4 grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-4"
                >
                  {sc.frameImageUrl ? (
                    <img
                      src={sc.frameImageUrl}
                      alt={`Scene ${sc.sceneNumber}`}
                      className="w-full aspect-video rounded-lg object-cover border border-white/10"
                    />
                  ) : (
                    <div className="w-full aspect-video rounded-lg bg-[#07090E] border border-white/10 flex items-center justify-center text-xs text-[#64748B]">
                      Frame not generated
                    </div>
                  )}
                  <div className="space-y-1.5 text-xs">
                    <div className="text-[#94A3B8] font-mono tabular-nums">
                      Scene {String(sc.sceneNumber).padStart(2, '0')} · {sc.durationSeconds}s ·{' '}
                      {sc.cameraAngleMovement} · {sc.lightingMood}
                    </div>
                    <div className="text-sm font-display font-semibold text-[#F8FAFC]">
                      {sc.title}
                    </div>
                    <div className="text-[#E2E8F0]">
                      <span className="text-[#94A3B8]">Dialogue ({sc.voiceTone}):</span>{' '}
                      {sc.dialogue || '—'}
                    </div>
                    <div className="text-[#94A3B8]">
                      <span className="text-[#CBD5E1]">SFX:</span> {sc.sfxCue || '—'}
                    </div>
                    <div className="text-[#94A3B8] bg-[#07090E] border border-white/5 rounded-lg p-2.5 leading-relaxed">
                      <span className="text-[#2DD4BF] font-medium">Image Prompt: </span>
                      {sc.imagePrompt}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
