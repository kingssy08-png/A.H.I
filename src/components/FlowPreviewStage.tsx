import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Pause,
  Play,
  RotateCcw,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  EngineMode,
  FlowProject,
  FlowShot,
  IngredientItem,
} from '../types/flowStudio';
import {
  buildDirectorPromptBlocks,
  buildVeoCompanionPackage,
  CAMERA_PRESETS,
} from '../utils/directorPromptExpander';
import { loadRenderedShotVideo } from '../utils/flowIndexedDb';
import {
  getDimensionsForRatio,
  type LoadedShotAssets,
  preloadShotAssets,
  renderShotFrameToCanvas,
} from '../utils/localCinemaEngine';

interface FlowPreviewStageProps {
  project: FlowProject;
  activeShot: FlowShot;
  ingredients: IngredientItem[];
  engineMode: EngineMode;
  onUpdateProject: (updater: (prev: FlowProject) => FlowProject) => void;
  onCopyVeoPrompt: () => void;
  copiedVeo: boolean;
}

export function FlowPreviewStage({
  project,
  activeShot,
  ingredients,
  engineMode,
  onUpdateProject,
  onCopyVeoPrompt,
  copiedVeo,
}: FlowPreviewStageProps) {
  const [previewScope, setPreviewScope] = useState<'shot' | 'sequence'>('shot');
  const [isPlaying, setIsPlaying] = useState(false);
  const [mutedVoice, setMutedVoice] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [viewMode, setViewMode] = useState<'live' | 'saved-video'>('live');
  const [savedVideoUrl, setSavedVideoUrl] = useState<string | null>(null);

  const [webhookStatus, setWebhookStatus] = useState<{
    type: 'idle' | 'sending' | 'success' | 'error';
    text: string;
  }>({ type: 'idle', text: '' });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const assetsMapRef = useRef<Map<string, LoadedShotAssets>>(new Map());
  const spokenShotKeyRef = useRef<string>('');
  const rafRef = useRef<number | null>(null);
  const lastTickRef = useRef<number>(0);

  const shotsToPlay = useMemo(
    () => (previewScope === 'sequence' ? project.timeline : [activeShot]),
    [previewScope, project.timeline, activeShot]
  );

  const totalDurationSec = useMemo(
    () =>
      shotsToPlay.reduce(
        (sum, s) => sum + Math.max(2, s.holdDuration || s.duration || 6),
        0
      ),
    [shotsToPlay]
  );

  // Locate current shot within sequence based on elapsedSec
  const currentFrameLocator = useMemo(() => {
    let acc = 0;
    for (let i = 0; i < shotsToPlay.length; i++) {
      const s = shotsToPlay[i];
      const dur = Math.max(2, s.holdDuration || s.duration || 6);
      if (elapsedSec <= acc + dur || i === shotsToPlay.length - 1) {
        return {
          shot: s,
          shotIndex: i,
          localElapsed: Math.max(0, Math.min(dur, elapsedSec - acc)),
          shotDuration: dur,
        };
      }
      acc += dur;
    }
    return {
      shot: activeShot,
      shotIndex: 0,
      localElapsed: 0,
      shotDuration: Math.max(2, activeShot.holdDuration || activeShot.duration || 6),
    };
  }, [shotsToPlay, elapsedSec, activeShot]);

  // Load saved IndexedDB video blob if activeShot has renderedVideoKey
  useEffect(() => {
    let revokeUrl: string | null = null;
    let cancelled = false;
    if (!activeShot.renderedVideoKey) {
      setSavedVideoUrl(null);
      if (viewMode === 'saved-video') setViewMode('live');
      return;
    }
    void loadRenderedShotVideo(activeShot.renderedVideoKey).then((rec) => {
      if (cancelled) return;
      if (rec?.blob) {
        const url = URL.createObjectURL(rec.blob);
        revokeUrl = url;
        setSavedVideoUrl(url);
      } else {
        setSavedVideoUrl(null);
      }
    });
    return () => {
      cancelled = true;
      if (revokeUrl) URL.revokeObjectURL(revokeUrl);
    };
  }, [activeShot.renderedVideoKey, viewMode]);

  // Preload assets for active/sequence shots
  useEffect(() => {
    let cancelled = false;
    void Promise.all(
      shotsToPlay.map(async (s) => {
        const loaded = await preloadShotAssets(s, ingredients);
        if (!cancelled) {
          assetsMapRef.current.set(s.id, loaded);
        }
      })
    ).then(() => {
      if (cancelled) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const { width, height } = getDimensionsForRatio(
        currentFrameLocator.shot.aspectRatio,
        true
      );
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      const ctx = canvas.getContext('2d');
      const assets = assetsMapRef.current.get(currentFrameLocator.shot.id);
      if (ctx && assets) {
        renderShotFrameToCanvas(
          ctx,
          width,
          height,
          currentFrameLocator.shot,
          assets,
          currentFrameLocator.localElapsed,
          currentFrameLocator.shotDuration
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, [shotsToPlay, ingredients, currentFrameLocator]);

  // Stop Web Speech helper
  const stopSpeech = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    spokenShotKeyRef.current = '';
  };

  // Trigger real-time Web Speech API when playing a shot with dialogue enabled
  useEffect(() => {
    if (!isPlaying || mutedVoice) {
      stopSpeech();
      return;
    }
    const { shot, shotIndex } = currentFrameLocator;
    const key = `${shot.id}:${shotIndex}`;
    const wantsSpeech =
      (shot.speech.enabled || shot.cameraPreset === 'lip-sync') &&
      shot.speech.dialogueText.trim().length > 0;

    if (!wantsSpeech) return;
    if (spokenShotKeyRef.current === key) return;
    spokenShotKeyRef.current = key;

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(shot.speech.dialogueText.trim());
        const voices = window.speechSynthesis.getVoices();
        if (shot.speech.voiceURI) {
          const match = voices.find((v) => v.voiceURI === shot.speech.voiceURI);
          if (match) utter.voice = match;
        }
        utter.pitch = shot.speech.pitch;
        utter.rate = shot.speech.rate;
        window.speechSynthesis.speak(utter);
      } catch {
        // ignore unsupported browser speech
      }
    }
  }, [isPlaying, mutedVoice, currentFrameLocator]);

  // Playback RAF loop
  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }

    lastTickRef.current = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - lastTickRef.current) / 1000);
      lastTickRef.current = now;
      setElapsedSec((prev) => {
        const next = prev + dt;
        if (next >= totalDurationSec) {
          spokenShotKeyRef.current = '';
          return 0;
        }
        return next;
      });
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, totalDurationSec]);

  // Draw canvas frame whenever elapsedSec or shot changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { shot, localElapsed, shotDuration } = currentFrameLocator;
    const { width, height } = getDimensionsForRatio(shot.aspectRatio, true);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const ctx = canvas.getContext('2d');
    const assets = assetsMapRef.current.get(shot.id);
    if (ctx && assets) {
      renderShotFrameToCanvas(ctx, width, height, shot, assets, localElapsed, shotDuration);
    }
  }, [currentFrameLocator]);

  // Reset clock when switching active shot in single-shot mode
  useEffect(() => {
    if (previewScope === 'shot') {
      setElapsedSec(0);
      spokenShotKeyRef.current = '';
    }
  }, [activeShot.id, previewScope]);

  const handleTogglePlay = () => {
    if (isPlaying) {
      setIsPlaying(false);
      stopSpeech();
    } else {
      setViewMode('live');
      setIsPlaying(true);
    }
  };

  const handleRestart = () => {
    setElapsedSec(0);
    spokenShotKeyRef.current = '';
    setViewMode('live');
    setIsPlaying(true);
  };

  const activePresetMeta =
    CAMERA_PRESETS.find((c) => c.id === currentFrameLocator.shot.cameraPreset) ??
    CAMERA_PRESETS[2];

  const ratioFrameClass =
    currentFrameLocator.shot.aspectRatio === '9:16'
      ? 'aspect-[9/16] max-h-[480px] mx-auto'
      : currentFrameLocator.shot.aspectRatio === '1:1'
      ? 'aspect-square max-h-[480px] mx-auto'
      : 'aspect-video w-full';

  const companionPromptText = useMemo(
    () => buildVeoCompanionPackage(activeShot, ingredients, project.companionModel),
    [activeShot, ingredients, project.companionModel]
  );

  const handleSendToWebhook = async () => {
    const url = project.companionWebhookUrl.trim();
    if (!url) {
      setWebhookStatus({
        type: 'error',
        text: 'Enter a local ComfyUI or custom GPU API webhook URL first.',
      });
      return;
    }
    setWebhookStatus({ type: 'sending', text: 'Dispatching prompt package...' });
    try {
      const expanded =
        activeShot.expandedPrompt ?? buildDirectorPromptBlocks(activeShot, ingredients);
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: project.companionModel,
          shot: {
            id: activeShot.id,
            title: activeShot.title,
            mode: activeShot.mode,
            aspectRatio: activeShot.aspectRatio,
            duration: activeShot.duration,
            fps: activeShot.fps,
            seed: activeShot.seed,
            cameraPreset: activeShot.cameraPreset,
          },
          prompt: expanded.formattedText,
          ingredients: ingredients
            .filter((i) => i.active)
            .map((i) => ({ id: i.id, name: i.name, tag: i.tag, dataUrl: i.dataUrl })),
          startFrameUrl: activeShot.startFrameUrl || undefined,
          endFrameUrl: activeShot.endFrameUrl || undefined,
        }),
      });
      if (!res.ok) {
        throw new Error(`Endpoint responded with HTTP ${res.status}`);
      }
      setWebhookStatus({
        type: 'success',
        text: 'Prompt payload sent to local endpoint.',
      });
    } catch (err) {
      setWebhookStatus({
        type: 'error',
        text:
          err instanceof Error
            ? `Webhook unreachable (${err.message}).`
            : 'Could not reach custom webhook URL.',
      });
    }
  };

  return (
    <section className="space-y-4">
      {/* Live Cinema Preview Stage */}
      <div className="bg-[#0C1018] border border-white/10 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <span className="font-semibold text-slate-100">Cinema Preview</span>
            <span className="text-slate-600">·</span>
            <span className="text-slate-400">
              {currentFrameLocator.shot.title}
            </span>
            <span className="text-slate-600">·</span>
            <span className="text-cyan-300 font-mono tabular-nums">
              {currentFrameLocator.shot.aspectRatio} / {currentFrameLocator.shot.fps}fps
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex items-center p-0.5 rounded-lg bg-[#07090E] border border-white/10">
              <button
                type="button"
                onClick={() => {
                  setPreviewScope('shot');
                  setElapsedSec(0);
                }}
                className={`min-h-[36px] px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  previewScope === 'shot'
                    ? 'bg-cyan-400 text-[#07090E] font-semibold'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                Active Shot
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreviewScope('sequence');
                  setElapsedSec(0);
                }}
                className={`min-h-[36px] px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  previewScope === 'sequence'
                    ? 'bg-cyan-400 text-[#07090E] font-semibold'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                Full Sequence ({project.timeline.length})
              </button>
            </div>

            {savedVideoUrl && (
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  stopSpeech();
                  setViewMode((m) => (m === 'live' ? 'saved-video' : 'live'));
                }}
                className={`min-h-[36px] px-3 py-1 rounded-lg border text-xs font-medium cursor-pointer whitespace-nowrap ${
                  viewMode === 'saved-video'
                    ? 'bg-emerald-400/15 border-emerald-400/50 text-emerald-300'
                    : 'bg-[#07090E] border-white/10 text-slate-300 hover:border-white/25'
                }`}
              >
                {viewMode === 'saved-video' ? 'Back to Live Stage' : 'Play Saved Render'}
              </button>
            )}
          </div>
        </div>

        {/* Viewport Container */}
        <div className="w-full rounded-xl bg-[#05070B] border border-white/10 p-2 sm:p-3 flex items-center justify-center overflow-hidden">
          {viewMode === 'saved-video' && savedVideoUrl ? (
            <video
              key={savedVideoUrl}
              src={savedVideoUrl}
              controls
              playsInline
              className={`${ratioFrameClass} rounded-lg bg-black object-contain`}
            />
          ) : (
            <div className={`relative ${ratioFrameClass} rounded-lg overflow-hidden bg-black`}>
              <canvas
                ref={canvasRef}
                className="w-full h-full block object-contain"
              />
              {/* Measured contrast bottom scrim info */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent px-3 py-2 flex items-center justify-between text-[11px] text-slate-200">
                <span className="truncate">
                  {activePresetMeta.label} · Seed {currentFrameLocator.shot.seed}
                </span>
                {previewScope === 'sequence' && (
                  <span className="font-mono tabular-nums text-cyan-300 shrink-0 ml-2">
                    Shot {currentFrameLocator.shotIndex + 1}/{shotsToPlay.length}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Transport & Scrubber Controls */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={handleTogglePlay}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-[#07090E] text-xs font-bold cursor-pointer transition-colors shrink-0"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{isPlaying ? 'Pause' : 'Play Preview'}</span>
          </button>

          <button
            type="button"
            onClick={handleRestart}
            aria-label="Restart preview"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl bg-[#07090E] border border-white/10 hover:border-white/25 text-slate-300 cursor-pointer shrink-0"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <input
            type="range"
            min={0}
            max={Math.max(0.1, totalDurationSec)}
            step={0.05}
            value={Math.min(totalDurationSec, elapsedSec)}
            onChange={(e) => {
              setElapsedSec(Number(e.target.value));
              spokenShotKeyRef.current = '';
            }}
            aria-label="Preview timeline scrubber"
            className="flex-1 min-w-[140px] accent-cyan-400 cursor-pointer h-2"
          />

          <span className="text-xs font-mono tabular-nums text-slate-300 shrink-0">
            {elapsedSec.toFixed(1)}s / {totalDurationSec.toFixed(1)}s
          </span>

          <button
            type="button"
            onClick={() => {
              setMutedVoice((m) => !m);
              if (!mutedVoice) stopSpeech();
            }}
            title={mutedVoice ? 'Unmute Speech Preview' : 'Mute Speech Preview'}
            aria-label={mutedVoice ? 'Unmute voiceover' : 'Mute voiceover'}
            className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border cursor-pointer shrink-0 ${
              mutedVoice
                ? 'bg-[#07090E] border-white/10 text-slate-500'
                : 'bg-[#07090E] border-cyan-400/35 text-cyan-300'
            }`}
          >
            {mutedVoice ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* External GPU / Google Flow Companion Mode Panel */}
      {engineMode === 'companion' && (
        <div className="bg-[#0C1018] border border-white/10 rounded-2xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                External Prompt Companion &amp; Local Webhook
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Format structured scene prompts for external workflows or dispatch directly to your local ComfyUI webhook.
              </p>
            </div>

            <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
              <span className="px-2.5 py-1 rounded-lg bg-emerald-400/10 border border-emerald-400/35 text-emerald-300 font-semibold">
                Strict Free Mode · ₦0 / Unlimited
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">
                Target Prompt Schema
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'veo-3.1', label: 'Cinema Prompt Format A' },
                    { id: 'omni-flash-1.2', label: 'Cinema Prompt Format B' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      onUpdateProject((prev) => ({ ...prev, companionModel: m.id }))
                    }
                    className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                      project.companionModel === m.id
                        ? 'bg-cyan-400/15 border-cyan-400/60 text-cyan-200'
                        : 'bg-[#07090E] border-white/10 text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">
                Custom Local ComfyUI / API Webhook URL (Optional)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="url"
                  value={project.companionWebhookUrl}
                  onChange={(e) =>
                    onUpdateProject((prev) => ({
                      ...prev,
                      companionWebhookUrl: e.target.value,
                    }))
                  }
                  placeholder="http://127.0.0.1:8188/prompt"
                  className="flex-1 min-w-0 min-h-[42px] bg-[#07090E] border border-white/15 focus:border-cyan-400 rounded-xl px-3 text-xs text-slate-100 placeholder-slate-500 focus:outline-none font-mono"
                />
                <button
                  type="button"
                  disabled={webhookStatus.type === 'sending'}
                  onClick={() => void handleSendToWebhook()}
                  className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 disabled:opacity-50 text-[#07090E] text-xs font-bold cursor-pointer shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send</span>
                </button>
              </div>
              {webhookStatus.text && (
                <p
                  className={`text-[11px] ${
                    webhookStatus.type === 'error'
                      ? 'text-red-300'
                      : webhookStatus.type === 'success'
                      ? 'text-emerald-300'
                      : 'text-slate-400'
                  }`}
                >
                  {webhookStatus.text}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-300">
                Formatted Prompt Package
              </span>
              <button
                type="button"
                onClick={onCopyVeoPrompt}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#07090E] border border-cyan-400/40 hover:border-cyan-400 text-cyan-300 text-xs font-semibold cursor-pointer"
              >
                {copiedVeo ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedVeo ? 'Copied Prompt Package' : 'Copy Director Prompt'}</span>
              </button>
            </div>
            <pre className="bg-[#07090E] border border-white/10 rounded-xl p-3 text-[11px] leading-relaxed text-slate-300 font-mono whitespace-pre-wrap max-h-48 overflow-y-auto">
              {companionPromptText}
            </pre>
          </div>
        </div>
      )}
    </section>
  );
}
