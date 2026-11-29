import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Check,
  Copy,
  ImagePlus,
  Lock,
  Mic,
  Plus,
  RefreshCw,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { FlowPreviewStage } from '../components/FlowPreviewStage';
import { PinLockGate, VaultAndPinModal } from '../components/FlowSecurityModals';
import { FlowTimelineBar } from '../components/FlowTimelineBar';
import type {
  ClipDuration,
  ClipFps,
  ExpandedPromptBlocks,
  FlowAspectRatio,
  FlowProject,
  FlowShot,
  GenerationMode,
  IngredientItem,
  IngredientTag,
  PinSecurityState,
} from '../types/flowStudio';
import {
  buildDirectorPromptBlocks,
  buildVeoCompanionPackage,
  CAMERA_PRESETS,
  TEXT_ATMOSPHERES,
} from '../utils/directorPromptExpander';
import {
  clearAllPrivateVaultData,
  createDefaultProject,
  createDefaultShot,
  deleteFlowProjectById,
  deleteRenderedShotVideo,
  disableLocalPinLock,
  exportFlowProjectJson,
  loadActiveProjectId,
  loadAllFlowProjects,
  loadPinSecurityState,
  parseFlowProjectJson,
  saveFlowProject,
  saveRenderedShotVideo,
  setLocalPinLock,
  verifyLocalPin,
} from '../utils/flowIndexedDb';
import {
  captureShotThumbnail,
  renderShotsToVideoBlob,
} from '../utils/localCinemaEngine';

function readImageFileAsIngredient(file: File): Promise<{
  dataUrl: string;
  width: number;
  height: number;
}> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        reject(new Error(`Empty file ${file.name}`));
        return;
      }
      const img = new Image();
      img.onload = () => {
        resolve({
          dataUrl,
          width: img.naturalWidth || 1280,
          height: img.naturalHeight || 720,
        });
      };
      img.onerror = () => resolve({ dataUrl, width: 1280, height: 720 });
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

interface FlowStudioViewProps {
  embedded?: boolean;
}

export function FlowStudioView({ embedded = false }: FlowStudioViewProps) {
  const [projects, setProjects] = useState<FlowProject[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string>('');
  const [ready, setReady] = useState(false);

  const [pinState, setPinState] = useState<PinSecurityState>({
    enabled: false,
    salt: '',
    hash: '',
  });
  const [isUnlocked, setIsUnlocked] = useState(true);
  const [vaultModalOpen, setVaultModalOpen] = useState(false);

  const [dragOverIngredients, setDragOverIngredients] = useState(false);
  const [dragOverStartFrame, setDragOverStartFrame] = useState(false);
  const [dragOverEndFrame, setDragOverEndFrame] = useState(false);

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [showExpandedEditor, setShowExpandedEditor] = useState(false);
  const [copiedVeo, setCopiedVeo] = useState(false);
  const [notice, setNotice] = useState<{ type: 'info' | 'error'; text: string } | null>(null);

  const [exportScope, setExportScope] = useState<'shot' | 'sequence'>('sequence');
  const [isRendering, setIsRendering] = useState(false);
  const [renderProgress, setRenderProgress] = useState(0);
  const [renderStatusText, setRenderStatusText] = useState('');
  const [downloadArtifact, setDownloadArtifact] = useState<{
    url: string;
    filename: string;
    sizeMb: string;
  } | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const downloadUrlRef = useRef<string | null>(null);

  // Hydrate private projects and optional local PIN from IndexedDB
  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      loadAllFlowProjects(),
      loadActiveProjectId(),
      loadPinSecurityState(),
    ]).then(async ([loadedProjects, storedActiveId, pinCfg]) => {
      if (cancelled) return;
      let list = loadedProjects;
      if (list.length === 0) {
        const starter = createDefaultProject('Desert Courtyard Film');
        await saveFlowProject(starter);
        list = [starter];
      }
      const initialActive =
        storedActiveId && list.some((p) => p.id === storedActiveId)
          ? storedActiveId
          : list[0].id;
      setProjects(list);
      setActiveProjectId(initialActive);
      setPinState(pinCfg);
      setIsUnlocked(!pinCfg.enabled);
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Load Web Speech API voices
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const syncVoices = () => {
      try {
        setVoices(window.speechSynthesis.getVoices());
      } catch {
        // ignore
      }
    };
    syncVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', syncVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', syncVoices);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (downloadUrlRef.current) URL.revokeObjectURL(downloadUrlRef.current);
    };
  }, []);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? projects[0] ?? null,
    [projects, activeProjectId]
  );

  const activeShot = useMemo(() => {
    if (!activeProject) return null;
    return (
      activeProject.timeline.find((s) => s.id === activeProject.activeShotId) ??
      activeProject.timeline[0] ??
      null
    );
  }, [activeProject]);

  const updateProject = useCallback(
    (updater: (prev: FlowProject) => FlowProject) => {
      setProjects((prevList) =>
        prevList.map((proj) => {
          if (proj.id !== activeProjectId) return proj;
          const updated = updater(proj);
          void saveFlowProject(updated);
          return updated;
        })
      );
    },
    [activeProjectId]
  );

  const updateActiveShot = useCallback(
    (updater: (prev: FlowShot) => FlowShot) => {
      updateProject((proj) => ({
        ...proj,
        timeline: proj.timeline.map((s) =>
          s.id === proj.activeShotId ? { ...updater(s), updatedAt: Date.now() } : s
        ),
      }));
    },
    [updateProject]
  );

  // Keep shot thumbnail fresh when key visuals change
  useEffect(() => {
    if (!activeProject || !activeShot) return;
    const timer = window.setTimeout(() => {
      void captureShotThumbnail(activeShot, activeProject.ingredients).then((thumb) => {
        if (!thumb || thumb === activeShot.thumbnailDataUrl) return;
        updateProject((proj) => ({
          ...proj,
          timeline: proj.timeline.map((s) =>
            s.id === activeShot.id ? { ...s, thumbnailDataUrl: thumb } : s
          ),
        }));
      });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [
    activeShot?.id,
    activeShot?.mode,
    activeShot?.cameraPreset,
    activeShot?.atmosphere,
    activeShot?.aspectRatio,
    activeShot?.startFrameUrl,
    activeShot?.endFrameUrl,
    activeShot?.activeIngredientIds.join(','),
    activeProject?.ingredients.length,
  ]);

  const handleUploadIngredients = async (files: FileList | File[]) => {
    const imageFiles = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length === 0) return;

    try {
      const added: IngredientItem[] = [];
      for (const file of imageFiles) {
        const loaded = await readImageFileAsIngredient(file);
        added.push({
          id: `ing-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: file.name.replace(/\.[^.]+$/, '') || 'Ingredient',
          dataUrl: loaded.dataUrl,
          tag: 'Character',
          active: true,
          width: loaded.width,
          height: loaded.height,
          createdAt: Date.now(),
        });
      }

      updateProject((proj) => {
        const nextIngredients = [...proj.ingredients, ...added];
        const addedIds = added.map((a) => a.id);
        return {
          ...proj,
          ingredients: nextIngredients,
          timeline: proj.timeline.map((s) =>
            s.id === proj.activeShotId
              ? {
                  ...s,
                  mode: 'ingredients',
                  activeIngredientIds: Array.from(
                    new Set([...s.activeIngredientIds, ...addedIds])
                  ),
                }
              : s
          ),
        };
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not load image.',
      });
    }
  };

  const handleUploadFrame = async (slot: 'start' | 'end', file: File) => {
    if (!file.type.startsWith('image/')) return;
    try {
      const loaded = await readImageFileAsIngredient(file);
      updateActiveShot((s) => ({
        ...s,
        mode: 'frames',
        startFrameUrl: slot === 'start' ? loaded.dataUrl : s.startFrameUrl,
        endFrameUrl: slot === 'end' ? loaded.dataUrl : s.endFrameUrl,
      }));
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not read frame image.',
      });
    }
  };

  const handleDirectorExpand = () => {
    if (!activeProject || !activeShot) return;
    const expanded = buildDirectorPromptBlocks(activeShot, activeProject.ingredients);
    updateActiveShot((s) => ({
      ...s,
      expandedPrompt: expanded,
    }));
    setShowExpandedEditor(true);
  };

  const updateExpandedBlock = (key: keyof Omit<ExpandedPromptBlocks, 'formattedText'>, val: string) => {
    if (!activeProject || !activeShot) return;
    const base =
      activeShot.expandedPrompt ?? buildDirectorPromptBlocks(activeShot, activeProject.ingredients);
    const nextBlocks = { ...base, [key]: val };
    const formattedText = [
      `[SHOT & CAMERA]\n${nextBlocks.shotCamera}`,
      `[SUBJECT & INGREDIENTS]\n${nextBlocks.subjectIngredients}`,
      `[ACTION & MOTION]\n${nextBlocks.actionMotion}`,
      `[ENVIRONMENT & LIGHTING]\n${nextBlocks.environmentLighting}`,
      `[NATIVE AUDIO & DIALOGUE]\n${nextBlocks.nativeAudioDialogue}`,
    ].join('\n\n');
    updateActiveShot((s) => ({
      ...s,
      expandedPrompt: { ...nextBlocks, formattedText },
    }));
  };

  const handleCopyVeoPrompt = async () => {
    if (!activeProject || !activeShot) return;
    const payload = buildVeoCompanionPackage(
      activeShot,
      activeProject.ingredients,
      activeProject.companionModel
    );
    try {
      await navigator.clipboard.writeText(payload);
      setCopiedVeo(true);
      window.setTimeout(() => setCopiedVeo(false), 2000);
    } catch {
      setNotice({
        type: 'error',
        text: 'Clipboard permission denied. Switch to Companion mode to copy manually.',
      });
    }
  };

  const handleTestVoice = () => {
    if (!activeShot || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const text =
      activeShot.speech.dialogueText.trim() ||
      'Lighting check complete. Camera rolling on the local cinema engine.';
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      if (activeShot.speech.voiceURI) {
        const match = voices.find((v) => v.voiceURI === activeShot.speech.voiceURI);
        if (match) utter.voice = match;
      }
      utter.pitch = activeShot.speech.pitch;
      utter.rate = activeShot.speech.rate;
      window.speechSynthesis.speak(utter);
    } catch {
      setNotice({ type: 'error', text: 'Web Speech voice playback is unavailable.' });
    }
  };

  const handleAddShotToScene = () => {
    if (!activeProject || !activeShot) return;
    const nextNum = activeProject.timeline.length + 1;
    const nextShot = createDefaultShot({
      title: `Shot ${String(nextNum).padStart(2, '0')} · Scene Cut`,
      mode: activeShot.mode,
      aspectRatio: activeShot.aspectRatio,
      fps: activeShot.fps,
      duration: activeShot.duration,
      holdDuration: activeShot.duration,
      atmosphere: activeShot.atmosphere,
      activeIngredientIds: activeShot.activeIngredientIds,
    });
    updateProject((proj) => ({
      ...proj,
      timeline: [...proj.timeline, nextShot],
      activeShotId: nextShot.id,
    }));
  };

  const handleDuplicateShot = (shotId: string) => {
    if (!activeProject) return;
    const sourceIdx = activeProject.timeline.findIndex((s) => s.id === shotId);
    if (sourceIdx === -1) return;
    const src = activeProject.timeline[sourceIdx];
    const copy: FlowShot = {
      ...src,
      id: `shot-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: `${src.title} (Copy)`,
      renderedVideoKey: undefined,
      renderedMimeType: undefined,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const next = [...activeProject.timeline];
    next.splice(sourceIdx + 1, 0, copy);
    updateProject((proj) => ({
      ...proj,
      timeline: next,
      activeShotId: copy.id,
    }));
  };

  const handleDeleteShot = (shotId: string) => {
    if (!activeProject || activeProject.timeline.length <= 1) return;
    const target = activeProject.timeline.find((s) => s.id === shotId);
    if (target?.renderedVideoKey) {
      void deleteRenderedShotVideo(target.renderedVideoKey);
    }
    const next = activeProject.timeline.filter((s) => s.id !== shotId);
    updateProject((proj) => ({
      ...proj,
      timeline: next,
      activeShotId:
        proj.activeShotId === shotId ? next[0].id : proj.activeShotId,
    }));
  };

  const handleMoveShot = (shotId: string, direction: 'left' | 'right') => {
    if (!activeProject) return;
    const idx = activeProject.timeline.findIndex((s) => s.id === shotId);
    if (idx === -1) return;
    const swapIdx = direction === 'left' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= activeProject.timeline.length) return;
    const next = [...activeProject.timeline];
    const [moved] = next.splice(idx, 1);
    next.splice(swapIdx, 0, moved);
    updateProject((proj) => ({ ...proj, timeline: next }));
  };

  const handleRenderAndDownload = async () => {
    if (!activeProject || !activeShot || isRendering) return;
    const shotsToRender =
      exportScope === 'shot' ? [activeShot] : activeProject.timeline;

    setNotice(null);
    setIsRendering(true);
    setRenderProgress(2);
    setRenderStatusText('Preparing local cinema canvas...');

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const { blob, mimeType, extension } = await renderShotsToVideoBlob({
        shots: shotsToRender,
        ingredients: activeProject.ingredients,
        signal: controller.signal,
        onProgress: (pct, text) => {
          setRenderProgress(pct);
          setRenderStatusText(text);
        },
      });

      const slug =
        (exportScope === 'shot' ? activeShot.title : activeProject.name)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'flow-cinema';
      const filename = `${slug}.${extension}`;

      if (exportScope === 'shot') {
        const videoKey = `render-${activeShot.id}`;
        await saveRenderedShotVideo(videoKey, blob, mimeType);
        updateActiveShot((s) => ({
          ...s,
          renderedVideoKey: videoKey,
          renderedMimeType: mimeType,
        }));
      }

      if (downloadUrlRef.current) URL.revokeObjectURL(downloadUrlRef.current);
      const url = URL.createObjectURL(blob);
      downloadUrlRef.current = url;
      setDownloadArtifact({
        url,
        filename,
        sizeMb: (blob.size / (1024 * 1024)).toFixed(2),
      });

      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setNotice({ type: 'info', text: 'Render cancelled.' });
      } else {
        setNotice({
          type: 'error',
          text:
            err instanceof Error
              ? err.message
              : 'Video rendering failed in this browser.',
        });
      }
    } finally {
      setIsRendering(false);
      abortControllerRef.current = null;
    }
  };

  const handleCancelRender = () => {
    abortControllerRef.current?.abort();
  };

  if (!ready || !activeProject || !activeShot) {
    return (
      <div className="min-h-screen bg-[#07090E] text-slate-300 flex items-center justify-center text-sm">
        Loading private on-device studio...
      </div>
    );
  }

  if (!isUnlocked && pinState.enabled) {
    return (
      <PinLockGate
        pinState={pinState}
        onVerify={async (pin) => {
          const ok = await verifyLocalPin(pin, pinState);
          if (ok) setIsUnlocked(true);
          return ok;
        }}
        onResetVault={async () => {
          await clearAllPrivateVaultData();
          const starter = createDefaultProject('Untitled Cinema Project');
          await saveFlowProject(starter);
          setProjects([starter]);
          setActiveProjectId(starter.id);
          setPinState({ enabled: false, salt: '', hash: '' });
          setIsUnlocked(true);
        }}
      />
    );
  }

  return (
    <div className={embedded ? 'text-slate-100 flex flex-col space-y-4 pb-16' : 'min-h-screen bg-[#07090E] text-slate-100 flex flex-col'}>
      {/* 3-Zone Top Bar Contract */}
      <header className={embedded ? 'bg-[#0C1018]/90 backdrop-blur-xl border border-white/10 rounded-2xl' : 'sticky top-0 z-30 bg-[#07090E]/90 backdrop-blur-xl border-b border-white/10'}>
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4 sm:gap-8">
          <a
            href="#composer"
            className="text-base sm:text-lg font-display font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0"
          >
            Flow Scenebuilder
          </a>

          <nav
            aria-label="Workspace sections"
            className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-400"
          >
            <a
              href="#composer"
              className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Composer
            </a>
            <a
              href="#preview-stage"
              className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Preview
            </a>
            <a
              href="#scenebuilder"
              className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Scenebuilder
            </a>
            <button
              type="button"
              onClick={() => setVaultModalOpen(true)}
              className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Device Vault
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              disabled={isRendering}
              onClick={() => void handleRenderAndDownload()}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:opacity-50 text-[#07090E] text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              {isRendering ? `Rendering ${renderProgress}%` : 'Render & Download'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className={embedded ? 'w-full space-y-4' : 'flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-4 space-y-4'}>
        {/* Project & Honest Engine Mode Toolbar */}
        <div className="bg-[#0C1018] border border-white/10 rounded-2xl p-3 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <input
              type="text"
              aria-label="Project title"
              value={activeProject.name}
              onChange={(e) =>
                updateProject((prev) => ({ ...prev, name: e.target.value }))
              }
              className="bg-[#07090E] border border-white/10 focus:border-cyan-400 rounded-xl px-3 py-2 text-sm font-semibold text-slate-100 focus:outline-none min-w-[200px] flex-1 sm:flex-initial"
            />

            <button
              type="button"
              onClick={() => setVaultModalOpen(true)}
              className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#07090E] border border-white/10 hover:border-cyan-400/50 text-xs font-medium text-slate-200 cursor-pointer whitespace-nowrap"
            >
              <Shield className="w-3.5 h-3.5 text-emerald-400" />
              <span>Private Vault &amp; JSON</span>
            </button>

            {pinState.enabled && (
              <button
                type="button"
                onClick={() => setIsUnlocked(false)}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#07090E] border border-white/10 hover:border-cyan-400/50 text-xs text-slate-300 cursor-pointer whitespace-nowrap"
              >
                <Lock className="w-3.5 h-3.5 text-cyan-300" />
                <span>Lock</span>
              </button>
            )}
          </div>

          {/* Honest Engine Mode Toggle */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-400">Engine Mode:</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 p-1 rounded-xl bg-[#07090E] border border-white/10 w-full sm:w-auto">
              <button
                type="button"
                onClick={() =>
                  updateProject((prev) => ({ ...prev, engineMode: 'local' }))
                }
                className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeProject.engineMode === 'local'
                    ? 'bg-cyan-400 text-[#07090E] font-bold'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                Local Browser Engine (₦0 / Unlimited)
              </button>
              <button
                type="button"
                onClick={() =>
                  updateProject((prev) => ({ ...prev, engineMode: 'companion' }))
                }
                className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeProject.engineMode === 'companion'
                    ? 'bg-emerald-400 text-[#07090E] font-bold'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                Prompt Companion &amp; Webhook (₦0)
              </button>
            </div>
          </div>
        </div>

        {notice && (
          <div
            className={`rounded-xl px-4 py-3 text-xs flex items-center justify-between gap-3 border ${
              notice.type === 'error'
                ? 'bg-red-950/50 border-red-500/40 text-red-200'
                : 'bg-[#0C1018] border-cyan-400/40 text-slate-200'
            }`}
          >
            <span>{notice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Google Flow Split Workspace: Left Composer + Right Cinema Stage */}
        <div className="grid grid-cols-1 xl:grid-cols-[460px_1fr] gap-4 items-start">
          {/* LEFT COMPOSER PANEL */}
          <section
            id="composer"
            aria-label="Shot Composer"
            className="bg-[#0C1018] border border-white/10 rounded-2xl p-4 space-y-5"
          >
            {/* 3 Generation Mode Tabs */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-200">
                  Generation Mode
                </span>
                <span className="text-[11px] text-slate-400">
                  On-Device Only
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#07090E] border border-white/10">
                {(
                  [
                    { id: 'ingredients', label: 'Ingredients' },
                    { id: 'frames', label: 'Frames' },
                    { id: 'text', label: 'Text to Video' },
                  ] as Array<{ id: GenerationMode; label: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => updateActiveShot((s) => ({ ...s, mode: m.id }))}
                    className={`min-h-[42px] px-2 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      activeShot.mode === m.id
                        ? 'bg-cyan-400 text-[#07090E] font-bold'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* MODE 1: INGREDIENTS TO VIDEO */}
            {activeShot.mode === 'ingredients' && (
              <div className="space-y-3 pt-1 border-t border-white/10">
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverIngredients(true);
                  }}
                  onDragLeave={() => setDragOverIngredients(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverIngredients(false);
                    if (e.dataTransfer.files?.length) {
                      void handleUploadIngredients(e.dataTransfer.files);
                    }
                  }}
                  className={`rounded-xl border border-dashed p-4 text-center space-y-2 transition-colors ${
                    dragOverIngredients
                      ? 'border-cyan-400 bg-cyan-400/10'
                      : 'border-white/15 bg-[#07090E]'
                  }`}
                >
                  <p className="text-xs text-slate-300">
                    Drop Character, Prop, or Environment plates here
                  </p>
                  <label className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-slate-100 cursor-pointer">
                    <ImagePlus className="w-4 h-4 text-cyan-300" />
                    <span>Upload Multiple Images</span>
                    <input
                      type="file"
                      multiple
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files?.length) {
                          void handleUploadIngredients(e.target.files);
                        }
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>

                {activeProject.ingredients.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-2">
                    No ingredients uploaded yet. Upload references to lock visual continuity.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {activeProject.ingredients.map((ing, idx) => {
                      const usedInShot =
                        ing.active &&
                        (activeShot.activeIngredientIds.length === 0 ||
                          activeShot.activeIngredientIds.includes(ing.id));

                      return (
                        <div
                          key={ing.id}
                          className={`rounded-xl border p-2.5 flex items-center gap-2.5 ${
                            usedInShot
                              ? 'bg-[#07090E] border-cyan-400/40'
                              : 'bg-[#07090E]/60 border-white/10 opacity-75'
                          }`}
                        >
                          <img
                            src={ing.dataUrl}
                            alt={ing.name}
                            referrerPolicy="no-referrer"
                            className="w-12 h-12 rounded-lg object-cover border border-white/10 shrink-0"
                          />

                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-medium text-slate-100 truncate">
                                {ing.name}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  const nextActive = !usedInShot;
                                  updateProject((proj) => ({
                                    ...proj,
                                    ingredients: proj.ingredients.map((item) =>
                                      item.id === ing.id ? { ...item, active: nextActive } : item
                                    ),
                                    timeline: proj.timeline.map((s) => {
                                      if (s.id !== activeShot.id) return s;
                                      const baseIds =
                                        s.activeIngredientIds.length > 0
                                          ? s.activeIngredientIds
                                          : proj.ingredients
                                              .filter((x) => x.active)
                                              .map((x) => x.id);
                                      const updatedIds = nextActive
                                        ? Array.from(new Set([...baseIds, ing.id]))
                                        : baseIds.filter((id) => id !== ing.id);
                                      return { ...s, activeIngredientIds: updatedIds };
                                    }),
                                  }));
                                }}
                                className={`min-h-[28px] px-2 rounded-md text-[11px] font-semibold cursor-pointer shrink-0 ${
                                  usedInShot
                                    ? 'bg-emerald-400/15 text-emerald-300 border border-emerald-400/40'
                                    : 'bg-white/5 text-slate-400 border border-white/10'
                                }`}
                              >
                                {usedInShot ? 'Active' : 'Muted'}
                              </button>
                            </div>

                            <select
                              aria-label={`Tag for ${ing.name}`}
                              value={ing.tag}
                              onChange={(e) => {
                                const tag = e.target.value as IngredientTag;
                                updateProject((proj) => ({
                                  ...proj,
                                  ingredients: proj.ingredients.map((item) =>
                                    item.id === ing.id ? { ...item, tag } : item
                                  ),
                                }));
                              }}
                              className="w-full min-h-[34px] bg-[#0C1018] border border-white/10 rounded-lg px-2 text-[11px] text-slate-200 focus:outline-none focus:border-cyan-400"
                            >
                              <option value="Character">Character</option>
                              <option value="Product / Prop">Product / Prop</option>
                              <option value="Environment / Plate">Environment / Plate</option>
                            </select>
                          </div>

                          <div className="flex flex-col gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0}
                              aria-label="Move ingredient up"
                              onClick={() =>
                                updateProject((proj) => {
                                  const next = [...proj.ingredients];
                                  const [m] = next.splice(idx, 1);
                                  next.splice(idx - 1, 0, m);
                                  return { ...proj, ingredients: next };
                                })
                              }
                              className="w-7 h-7 flex items-center justify-center rounded bg-white/5 text-slate-300 hover:text-white disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === activeProject.ingredients.length - 1}
                              aria-label="Move ingredient down"
                              onClick={() =>
                                updateProject((proj) => {
                                  const next = [...proj.ingredients];
                                  const [m] = next.splice(idx, 1);
                                  next.splice(idx + 1, 0, m);
                                  return { ...proj, ingredients: next };
                                })
                              }
                              className="w-7 h-7 flex items-center justify-center rounded bg-white/5 text-slate-300 hover:text-white disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <button
                            type="button"
                            aria-label={`Remove ${ing.name}`}
                            onClick={() =>
                              updateProject((proj) => ({
                                ...proj,
                                ingredients: proj.ingredients.filter((x) => x.id !== ing.id),
                                timeline: proj.timeline.map((s) => ({
                                  ...s,
                                  activeIngredientIds: s.activeIngredientIds.filter(
                                    (id) => id !== ing.id
                                  ),
                                })),
                              }))
                            }
                            className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-red-400 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* MODE 2: FRAMES TO VIDEO (START & END KEYFRAMES) */}
            {activeShot.mode === 'frames' && (
              <div className="space-y-3 pt-1 border-t border-white/10">
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                  {/* Start Frame */}
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverStartFrame(true);
                    }}
                    onDragLeave={() => setDragOverStartFrame(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOverStartFrame(false);
                      const file = e.dataTransfer.files?.[0];
                      if (file) void handleUploadFrame('start', file);
                    }}
                    className={`rounded-xl border p-2.5 space-y-2 ${
                      dragOverStartFrame
                        ? 'border-cyan-400 bg-cyan-400/10'
                        : 'border-white/15 bg-[#07090E]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] text-slate-300">
                      <span className="font-semibold">Start Frame</span>
                      {activeShot.startFrameUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveShot((s) => ({ ...s, startFrameUrl: '' }))
                          }
                          aria-label="Clear start frame"
                          className="text-slate-400 hover:text-red-300 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    {activeShot.startFrameUrl ? (
                      <img
                        src={activeShot.startFrameUrl}
                        alt="Start frame"
                        referrerPolicy="no-referrer"
                        className="w-full h-24 object-cover rounded-lg border border-white/10"
                      />
                    ) : (
                      <label className="h-24 rounded-lg border border-dashed border-white/15 flex flex-col items-center justify-center gap-1 text-[11px] text-slate-400 hover:text-slate-200 cursor-pointer">
                        <Upload className="w-4 h-4 text-cyan-300" />
                        <span>Upload Start</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleUploadFrame('start', f);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    )}
                  </div>

                  {/* Swap Button */}
                  <button
                    type="button"
                    onClick={() =>
                      updateActiveShot((s) => ({
                        ...s,
                        startFrameUrl: s.endFrameUrl,
                        endFrameUrl: s.startFrameUrl,
                      }))
                    }
                    title="Swap Start & End Frames"
                    aria-label="Swap start and end frames"
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#07090E] border border-white/15 hover:border-cyan-400 text-cyan-300 cursor-pointer"
                  >
                    <ArrowLeftRight className="w-4 h-4" />
                  </button>

                  {/* End Frame */}
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverEndFrame(true);
                    }}
                    onDragLeave={() => setDragOverEndFrame(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOverEndFrame(false);
                      const file = e.dataTransfer.files?.[0];
                      if (file) void handleUploadFrame('end', file);
                    }}
                    className={`rounded-xl border p-2.5 space-y-2 ${
                      dragOverEndFrame
                        ? 'border-cyan-400 bg-cyan-400/10'
                        : 'border-white/15 bg-[#07090E]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] text-slate-300">
                      <span className="font-semibold">End Frame</span>
                      {activeShot.endFrameUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveShot((s) => ({ ...s, endFrameUrl: '' }))
                          }
                          aria-label="Clear end frame"
                          className="text-slate-400 hover:text-red-300 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    {activeShot.endFrameUrl ? (
                      <img
                        src={activeShot.endFrameUrl}
                        alt="End frame"
                        referrerPolicy="no-referrer"
                        className="w-full h-24 object-cover rounded-lg border border-white/10"
                      />
                    ) : (
                      <label className="h-24 rounded-lg border border-dashed border-white/15 flex flex-col items-center justify-center gap-1 text-[11px] text-slate-400 hover:text-slate-200 cursor-pointer">
                        <Upload className="w-4 h-4 text-emerald-300" />
                        <span>Upload End</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleUploadFrame('end', f);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* MODE 3: TEXT TO VIDEO ATMOSPHERE */}
            {activeShot.mode === 'text' && (
              <div className="space-y-2 pt-1 border-t border-white/10">
                <span className="block text-xs font-medium text-slate-300">
                  Procedural Cinema Atmosphere
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {TEXT_ATMOSPHERES.map((atm) => (
                    <button
                      key={atm.id}
                      type="button"
                      onClick={() =>
                        updateActiveShot((s) => ({ ...s, atmosphere: atm.id }))
                      }
                      className={`min-h-[38px] px-2 py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                        activeShot.atmosphere === atm.id
                          ? 'bg-cyan-400/15 border-cyan-400/60 text-cyan-200'
                          : 'bg-[#07090E] border-white/10 text-slate-400 hover:text-slate-100'
                      }`}
                    >
                      {atm.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Shot Title + Prompt + Director Prompt Expander */}
            <div className="space-y-2.5 pt-2 border-t border-white/10">
              <input
                type="text"
                aria-label="Shot title"
                value={activeShot.title}
                onChange={(e) =>
                  updateActiveShot((s) => ({ ...s, title: e.target.value }))
                }
                className="w-full min-h-[40px] bg-[#07090E] border border-white/10 focus:border-cyan-400 rounded-xl px-3 text-xs font-semibold text-slate-100 focus:outline-none"
              />

              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-slate-200">
                  Scene Prompt
                </label>
                <button
                  type="button"
                  onClick={handleDirectorExpand}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-400/15 border border-cyan-400/50 hover:bg-cyan-400/25 text-cyan-200 text-xs font-semibold cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Director Expand</span>
                </button>
              </div>

              <textarea
                rows={3}
                value={activeShot.prompt}
                onChange={(e) =>
                  updateActiveShot((s) => ({ ...s, prompt: e.target.value }))
                }
                placeholder="Describe subject, action, lighting, and movement..."
                className="w-full bg-[#07090E] border border-white/15 focus:border-cyan-400 rounded-xl p-3 text-xs text-slate-100 placeholder-slate-500 focus:outline-none"
              />

              {/* Structured 5-Block Expanded Prompt Readout & Editor */}
              {activeShot.expandedPrompt && (
                <div className="space-y-2 bg-[#07090E] border border-cyan-400/30 rounded-xl p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-cyan-300">
                      Director Prompt Structure (5 Blocks)
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowExpandedEditor((v) => !v)}
                      className="text-[11px] text-slate-400 hover:text-slate-100 cursor-pointer"
                    >
                      {showExpandedEditor ? 'Collapse' : 'Edit Blocks'}
                    </button>
                  </div>

                  {showExpandedEditor ? (
                    <div className="space-y-2 text-[11px]">
                      {(
                        [
                          { key: 'shotCamera', label: '[SHOT & CAMERA]' },
                          { key: 'subjectIngredients', label: '[SUBJECT & INGREDIENTS]' },
                          { key: 'actionMotion', label: '[ACTION & MOTION]' },
                          { key: 'environmentLighting', label: '[ENVIRONMENT & LIGHTING]' },
                          { key: 'nativeAudioDialogue', label: '[NATIVE AUDIO & DIALOGUE]' },
                        ] as const
                      ).map((blk) => (
                        <div key={blk.key} className="space-y-1">
                          <label className="block font-mono text-cyan-300">
                            {blk.label}
                          </label>
                          <textarea
                            rows={2}
                            value={activeShot.expandedPrompt?.[blk.key] ?? ''}
                            onChange={(e) =>
                              updateExpandedBlock(blk.key, e.target.value)
                            }
                            className="w-full bg-[#0C1018] border border-white/10 focus:border-cyan-400 rounded-lg p-2 text-[11px] text-slate-200 focus:outline-none"
                          />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-300 line-clamp-3 font-mono">
                      {activeShot.expandedPrompt.formattedText}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Camera & Motion Presets */}
            <div className="space-y-2.5 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-200">
                  Camera &amp; Motion Preset
                </span>
                <span className="text-[11px] text-slate-400">
                  {CAMERA_PRESETS.find((p) => p.id === activeShot.cameraPreset)?.label}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {CAMERA_PRESETS.map((preset) => {
                  const selected = activeShot.cameraPreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      title={preset.shortDesc}
                      onClick={() =>
                        updateActiveShot((s) => ({
                          ...s,
                          cameraPreset: preset.id,
                          speech:
                            preset.id === 'lip-sync'
                              ? { ...s.speech, enabled: true }
                              : s.speech,
                        }))
                      }
                      className={`min-h-[42px] px-2.5 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                        selected
                          ? 'bg-cyan-400/15 border-cyan-400 text-cyan-200 font-semibold'
                          : 'bg-[#07090E] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <div className="text-xs truncate">{preset.label}</div>
                    </button>
                  );
                })}
              </div>

              {/* Web Speech API Voiceover / Lip-Sync Controls */}
              <div className="bg-[#07090E] border border-white/10 rounded-xl p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-200 flex items-center gap-1.5">
                    <Mic className="w-3.5 h-3.5 text-cyan-300" />
                    <span>Lip-Sync / Web Speech Voiceover</span>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      updateActiveShot((s) => ({
                        ...s,
                        speech: { ...s.speech, enabled: !s.speech.enabled },
                      }))
                    }
                    className={`min-h-[34px] px-3 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      activeShot.speech.enabled || activeShot.cameraPreset === 'lip-sync'
                        ? 'bg-emerald-400/20 border border-emerald-400/50 text-emerald-300'
                        : 'bg-white/5 border border-white/10 text-slate-400'
                    }`}
                  >
                    {activeShot.speech.enabled || activeShot.cameraPreset === 'lip-sync'
                      ? 'Enabled'
                      : 'Enable'}
                  </button>
                </div>

                {(activeShot.speech.enabled || activeShot.cameraPreset === 'lip-sync') && (
                  <div className="space-y-2.5 pt-1">
                    <textarea
                      rows={2}
                      value={activeShot.speech.dialogueText}
                      onChange={(e) =>
                        updateActiveShot((s) => ({
                          ...s,
                          speech: { ...s.speech, dialogueText: e.target.value },
                        }))
                      }
                      placeholder="Type dialogue or narration for real-time voiceover..."
                      className="w-full bg-[#0C1018] border border-white/10 focus:border-cyan-400 rounded-lg p-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none"
                    />

                    <div className="flex items-center gap-2">
                      <select
                        aria-label="Speech voice"
                        value={activeShot.speech.voiceURI}
                        onChange={(e) =>
                          updateActiveShot((s) => ({
                            ...s,
                            speech: { ...s.speech, voiceURI: e.target.value },
                          }))
                        }
                        className="flex-1 min-w-0 min-h-[38px] bg-[#0C1018] border border-white/10 rounded-lg px-2 text-[11px] text-slate-200 focus:outline-none"
                      >
                        <option value="">System Default Voice</option>
                        {voices.map((v) => (
                          <option key={v.voiceURI} value={v.voiceURI}>
                            {v.name} ({v.lang})
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={handleTestVoice}
                        className="min-h-[38px] inline-flex items-center gap-1 px-3 rounded-lg bg-cyan-400/15 border border-cyan-400/40 text-cyan-200 text-[11px] font-semibold cursor-pointer shrink-0"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Speak</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-[11px] text-slate-300">
                      <label className="space-y-1">
                        <div className="flex justify-between font-mono tabular-nums">
                          <span>Pitch</span>
                          <span>{activeShot.speech.pitch.toFixed(2)}</span>
                        </div>
                        <input
                          type="range"
                          min={0.5}
                          max={1.8}
                          step={0.05}
                          value={activeShot.speech.pitch}
                          onChange={(e) =>
                            updateActiveShot((s) => ({
                              ...s,
                              speech: { ...s.speech, pitch: Number(e.target.value) },
                            }))
                          }
                          className="w-full accent-cyan-400 cursor-pointer"
                        />
                      </label>

                      <label className="space-y-1">
                        <div className="flex justify-between font-mono tabular-nums">
                          <span>Rate</span>
                          <span>{activeShot.speech.rate.toFixed(2)}</span>
                        </div>
                        <input
                          type="range"
                          min={0.6}
                          max={1.6}
                          step={0.05}
                          value={activeShot.speech.rate}
                          onChange={(e) =>
                            updateActiveShot((s) => ({
                              ...s,
                              speech: { ...s.speech, rate: Number(e.target.value) },
                            }))
                          }
                          className="w-full accent-cyan-400 cursor-pointer"
                        />
                      </label>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Format & Output Settings */}
            <div className="space-y-3 pt-2 border-t border-white/10">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-200">
                <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-300" />
                <span>Format &amp; Output Settings</span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: '16:9', label: '16:9 Wide' },
                    { id: '9:16', label: '9:16 TikTok' },
                    { id: '1:1', label: '1:1 Square' },
                  ] as Array<{ id: FlowAspectRatio; label: string }>
                ).map((ar) => (
                  <button
                    key={ar.id}
                    type="button"
                    onClick={() =>
                      updateActiveShot((s) => ({ ...s, aspectRatio: ar.id }))
                    }
                    className={`min-h-[40px] px-2 rounded-xl border text-xs font-medium cursor-pointer ${
                      activeShot.aspectRatio === ar.id
                        ? 'bg-cyan-400/15 border-cyan-400 text-cyan-200 font-semibold'
                        : 'bg-[#07090E] border-white/10 text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {ar.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <span className="block text-[11px] text-slate-400">
                    Duration
                  </span>
                  <div className="grid grid-cols-4 gap-1">
                    {([4, 6, 8, 10] as ClipDuration[]).map((dur) => (
                      <button
                        key={dur}
                        type="button"
                        onClick={() =>
                          updateActiveShot((s) => ({
                            ...s,
                            duration: dur,
                            holdDuration: dur,
                          }))
                        }
                        className={`min-h-[38px] rounded-lg border text-xs font-mono tabular-nums cursor-pointer ${
                          activeShot.duration === dur
                            ? 'bg-cyan-400 text-[#07090E] border-cyan-400 font-bold'
                            : 'bg-[#07090E] border-white/10 text-slate-300'
                        }`}
                      >
                        {dur}s
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <span className="block text-[11px] text-slate-400">FPS</span>
                  <div className="grid grid-cols-2 gap-1">
                    {([24, 30] as ClipFps[]).map((fpsVal) => (
                      <button
                        key={fpsVal}
                        type="button"
                        onClick={() =>
                          updateActiveShot((s) => ({ ...s, fps: fpsVal }))
                        }
                        className={`min-h-[38px] rounded-lg border text-xs font-mono tabular-nums cursor-pointer ${
                          activeShot.fps === fpsVal
                            ? 'bg-cyan-400 text-[#07090E] border-cyan-400 font-bold'
                            : 'bg-[#07090E] border-white/10 text-slate-300'
                        }`}
                      >
                        {fpsVal} fps
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Seed Lock */}
              <div className="flex items-center gap-2">
                <label className="flex-1 flex items-center gap-2 bg-[#07090E] border border-white/10 rounded-xl px-3 min-h-[42px]">
                  <span className="text-[11px] text-slate-400">Seed</span>
                  <input
                    type="number"
                    disabled={activeShot.seedLocked}
                    value={activeShot.seed}
                    onChange={(e) =>
                      updateActiveShot((s) => ({
                        ...s,
                        seed: Math.max(1, Number(e.target.value) || 1),
                      }))
                    }
                    className="w-full bg-transparent text-xs font-mono tabular-nums text-slate-100 focus:outline-none disabled:opacity-60"
                  />
                </label>

                <button
                  type="button"
                  onClick={() =>
                    updateActiveShot((s) => ({ ...s, seedLocked: !s.seedLocked }))
                  }
                  aria-label={activeShot.seedLocked ? 'Unlock seed' : 'Lock seed'}
                  className={`min-h-[42px] px-3 rounded-xl border inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer ${
                    activeShot.seedLocked
                      ? 'bg-emerald-400/15 border-emerald-400/50 text-emerald-300'
                      : 'bg-[#07090E] border-white/10 text-slate-300'
                  }`}
                >
                  {activeShot.seedLocked ? (
                    <Lock className="w-3.5 h-3.5" />
                  ) : (
                    <Unlock className="w-3.5 h-3.5" />
                  )}
                  <span>{activeShot.seedLocked ? 'Locked' : 'Lock'}</span>
                </button>

                <button
                  type="button"
                  disabled={activeShot.seedLocked}
                  onClick={() =>
                    updateActiveShot((s) => ({
                      ...s,
                      seed: Math.floor(100000 + Math.random() * 899999),
                    }))
                  }
                  aria-label="Randomize seed"
                  className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-[#07090E] border border-white/10 hover:border-white/25 text-slate-300 disabled:opacity-40 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Composer Primary Actions */}
            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={handleAddShotToScene}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-[#07090E] text-xs font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Shot</span>
              </button>

              <button
                type="button"
                onClick={() => void handleCopyVeoPrompt()}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#07090E] border border-white/15 hover:border-cyan-400/50 text-slate-200 text-xs font-semibold cursor-pointer"
              >
                {copiedVeo ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-cyan-300" />
                )}
                <span>{copiedVeo ? 'Copied' : 'Copy Director Prompt'}</span>
              </button>
            </div>
          </section>

          {/* RIGHT CINEMA PREVIEW STAGE */}
          <div id="preview-stage">
            <FlowPreviewStage
              project={activeProject}
              activeShot={activeShot}
              ingredients={activeProject.ingredients}
              engineMode={activeProject.engineMode}
              onUpdateProject={updateProject}
              onCopyVeoPrompt={() => void handleCopyVeoPrompt()}
              copiedVeo={copiedVeo}
            />
          </div>
        </div>

        {/* BOTTOM SCENEBUILDER TIMELINE */}
        <div id="scenebuilder">
          <FlowTimelineBar
            timeline={activeProject.timeline}
            activeShotId={activeShot.id}
            exportScope={exportScope}
            onChangeExportScope={setExportScope}
            onSelectShot={(id) =>
              updateProject((proj) => ({ ...proj, activeShotId: id }))
            }
            onAddShot={handleAddShotToScene}
            onDuplicateShot={handleDuplicateShot}
            onDeleteShot={handleDeleteShot}
            onMoveShot={handleMoveShot}
            onAdjustHoldDuration={(shotId, delta) =>
              updateProject((proj) => ({
                ...proj,
                timeline: proj.timeline.map((s) =>
                  s.id === shotId
                    ? {
                        ...s,
                        holdDuration: Math.max(
                          2,
                          Math.min(15, (s.holdDuration || s.duration || 6) + delta)
                        ),
                      }
                    : s
                ),
              }))
            }
            onRenderAndDownload={() => void handleRenderAndDownload()}
            onCancelRender={handleCancelRender}
            isRendering={isRendering}
            renderProgress={renderProgress}
            renderStatusText={renderStatusText}
            downloadArtifact={downloadArtifact}
            onCopyVeoPrompt={() => void handleCopyVeoPrompt()}
            copiedVeo={copiedVeo}
          />
        </div>
      </main>

      {/* Vault, Backup & PIN Security Modal */}
      <VaultAndPinModal
        isOpen={vaultModalOpen}
        onClose={() => setVaultModalOpen(false)}
        projects={projects}
        activeProject={activeProject}
        pinState={pinState}
        onSelectProject={(id) => {
          setActiveProjectId(id);
          const target = projects.find((p) => p.id === id);
          if (target) void saveFlowProject(target);
        }}
        onCreateProject={() => {
          const fresh = createDefaultProject(`Cinema Project ${projects.length + 1}`);
          void saveFlowProject(fresh);
          setProjects((prev) => [fresh, ...prev]);
          setActiveProjectId(fresh.id);
          setVaultModalOpen(false);
        }}
        onDeleteProject={(id) => {
          if (projects.length <= 1) return;
          void deleteFlowProjectById(id);
          const remaining = projects.filter((p) => p.id !== id);
          setProjects(remaining);
          if (activeProjectId === id && remaining[0]) {
            setActiveProjectId(remaining[0].id);
          }
        }}
        onExportBackup={() => exportFlowProjectJson(activeProject)}
        onImportBackup={(file) => {
          void parseFlowProjectJson(file)
            .then(async (restored) => {
              await saveFlowProject(restored);
              setProjects((prev) => [
                restored,
                ...prev.filter((p) => p.id !== restored.id),
              ]);
              setActiveProjectId(restored.id);
              setVaultModalOpen(false);
              setNotice({
                type: 'info',
                text: `Restored "${restored.name}" (${restored.timeline.length} shots).`,
              });
            })
            .catch((err) => {
              setNotice({
                type: 'error',
                text: err instanceof Error ? err.message : 'Invalid backup file.',
              });
            });
        }}
        onEnablePin={async (pin) => {
          const next = await setLocalPinLock(pin);
          setPinState(next);
        }}
        onDisablePin={async () => {
          const next = await disableLocalPinLock();
          setPinState(next);
        }}
        onLockNow={() => {
          setVaultModalOpen(false);
          setIsUnlocked(false);
        }}
      />
    </div>
  );
}
