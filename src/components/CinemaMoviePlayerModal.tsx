import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioLines,
  Captions,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { CinemaProject } from '../types/cinemaStudio';
import { VOICE_TONE_PRESETS } from '../types/cinemaStudio';
import {
  describeMatchedAmbientLayers,
  inferBrowserTtsParamsFromDirection,
  speakWithBrowserTts,
  studioAmbientAudio,
  studioAudio,
} from '../utils/audioEngine';

interface CinemaMoviePlayerModalProps {
  isOpen: boolean;
  project: CinemaProject;
  initialSceneIndex?: number;
  onClose: () => void;
}

export function CinemaMoviePlayerModal({
  isOpen,
  project,
  initialSceneIndex = 0,
  onClose,
}: CinemaMoviePlayerModalProps) {
  const scenes = project.scenes;
  const [sceneIndex, setSceneIndex] = useState(initialSceneIndex);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [ambientEnabled, setAmbientEnabled] = useState(true);
  const [showSubtitles, setShowSubtitles] = useState(true);
  const [elapsedInScene, setElapsedInScene] = useState(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSceneIndex(Math.min(Math.max(0, initialSceneIndex), Math.max(0, scenes.length - 1)));
      setIsPlaying(true);
      setElapsedInScene(0);
    } else {
      audioRef.current?.pause();
      audioRef.current = null;
      studioAudio.stop();
      studioAmbientAudio.stop();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    }
  }, [isOpen, initialSceneIndex, scenes.length]);

  const currentScene = scenes[sceneIndex] ?? null;
  const sceneDuration = Math.max(4, Number(currentScene?.durationSeconds) || 6);

  // Sync voiceover & prompt-matched Web Audio API ambient SFX whenever sceneIndex or playback state changes
  useEffect(() => {
    if (!isOpen || !currentScene) return;

    audioRef.current?.pause();
    audioRef.current = null;
    studioAmbientAudio.stop();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    if (!isPlaying) {
      videoRef.current?.pause();
      return;
    }

    if (videoRef.current) {
      videoRef.current.currentTime = 0;
      void videoRef.current.play().catch(() => undefined);
    }

    if (!isMuted) {
      if (ambientEnabled) {
        const ambientCue = [currentScene.sfxCue, currentScene.lightingMood]
          .filter(Boolean)
          .join('. ');
        studioAmbientAudio.start(ambientCue, { volume: 0.15 });
      }

      if (currentScene.voiceAudioUrl) {
        const audio = new Audio(currentScene.voiceAudioUrl);
        audioRef.current = audio;
        void audio.play().catch(() => undefined);
      } else if (currentScene.dialogue.trim()) {
        const tonePreset =
          VOICE_TONE_PRESETS.find((t) => t.id === currentScene.voiceTone) ??
          VOICE_TONE_PRESETS[0];
        const inferred = inferBrowserTtsParamsFromDirection(
          currentScene.voiceDirectionPrompt || tonePreset.styleInstruction,
          tonePreset.rate,
          tonePreset.pitch
        );
        speakWithBrowserTts(currentScene.dialogue.trim(), {
          rate: inferred.rate,
          pitch: inferred.pitch,
        });
      }
    }

    return () => {
      audioRef.current?.pause();
      audioRef.current = null;
      studioAmbientAudio.stop();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [isOpen, sceneIndex, isPlaying, isMuted, ambientEnabled, currentScene]);

  // Scene progression timer
  useEffect(() => {
    if (!isOpen || !isPlaying || !currentScene) return;

    const startedAt = Date.now() - elapsedInScene * 1000;
    const interval = window.setInterval(() => {
      const nextElapsed = (Date.now() - startedAt) / 1000;
      if (nextElapsed >= sceneDuration) {
        if (sceneIndex + 1 < scenes.length) {
          setSceneIndex((prev) => prev + 1);
          setElapsedInScene(0);
        } else {
          setIsPlaying(false);
          setElapsedInScene(sceneDuration);
        }
      } else {
        setElapsedInScene(nextElapsed);
      }
    }, 80);

    return () => window.clearInterval(interval);
  }, [isOpen, isPlaying, currentScene, sceneIndex, scenes.length, sceneDuration, elapsedInScene]);

  const totalMovieSeconds = useMemo(
    () => scenes.reduce((acc, s) => acc + Math.max(4, Number(s.durationSeconds) || 6), 0),
    [scenes]
  );

  const elapsedMovieSeconds = useMemo(() => {
    const prior = scenes
      .slice(0, sceneIndex)
      .reduce((acc, s) => acc + Math.max(4, Number(s.durationSeconds) || 6), 0);
    return Math.min(totalMovieSeconds, prior + elapsedInScene);
  }, [scenes, sceneIndex, elapsedInScene, totalMovieSeconds]);

  if (!isOpen || !currentScene) return null;

  const ratioContainerClass =
    project.aspectRatio === '9:16'
      ? 'aspect-[9/16] max-h-[64vh] mx-auto'
      : project.aspectRatio === '1:1'
      ? 'aspect-square max-h-[64vh] mx-auto'
      : 'aspect-video w-full';

  const progressPct = Math.min(100, (elapsedInScene / sceneDuration) * 100);
  const kenBurnsScale = 1 + (progressPct / 100) * 0.08;
  const kenBurnsShift = ((sceneIndex % 2 === 0 ? 1 : -1) * (progressPct / 100) * 1.6).toFixed(2);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#04060A]/92 backdrop-blur-xl flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Play Full Movie"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl rounded-2xl bg-[#0B0F17] border border-white/10 shadow-[0_28px_80px_rgba(0,0,0,0.85)] overflow-hidden flex flex-col max-h-[94vh]">
        {/* Top Screening Header */}
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-display font-semibold text-[#F8FAFC] truncate">
              {project.title || 'Untitled Cinema Production'}
            </h2>
            <div className="text-xs text-[#94A3B8] flex items-center gap-2 tabular-nums">
              <span>
                Scene {String(currentScene.sceneNumber).padStart(2, '0')} of{' '}
                {String(scenes.length).padStart(2, '0')}
              </span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{currentScene.title}</span>
              <span aria-hidden="true">·</span>
              <span>{currentScene.cameraAngleMovement}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[#94A3B8] hover:text-[#F8FAFC] transition-colors cursor-pointer shrink-0"
            aria-label="Close movie player"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Viewport Stage */}
        <div className="p-4 sm:p-5 bg-[#05070C] flex-1 flex items-center justify-center overflow-hidden">
          <div
            className={`relative ${ratioContainerClass} rounded-xl overflow-hidden bg-[#07090E] border border-white/10`}
          >
            {currentScene.videoUrl ? (
              <video
                ref={videoRef}
                key={currentScene.id + currentScene.videoUrl}
                src={currentScene.videoUrl}
                muted
                playsInline
                loop
                className="w-full h-full object-cover"
              />
            ) : currentScene.frameImageUrl ? (
              <img
                key={currentScene.id + currentScene.frameImageUrl}
                src={currentScene.frameImageUrl}
                alt={currentScene.title}
                referrerPolicy="no-referrer"
                style={{
                  transform: `scale(${kenBurnsScale.toFixed(3)}) translate3d(${kenBurnsShift}%, 0, 0)`,
                  transition: 'transform 120ms linear',
                }}
                className="w-full h-full object-cover will-change-transform"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-[#0E1523] via-[#090D16] to-[#07090E]">
                <div className="text-xs font-mono text-[#2DD4BF] mb-2 tabular-nums">
                  SCENE {String(currentScene.sceneNumber).padStart(2, '0')} ·{' '}
                  {currentScene.cameraAngleMovement}
                </div>
                <div className="text-lg font-display font-semibold text-[#F8FAFC] max-w-lg">
                  {currentScene.title}
                </div>
                <p className="text-xs text-[#94A3B8] max-w-md mt-2 line-clamp-3">
                  {currentScene.imagePrompt}
                </p>
              </div>
            )}

            {/* Top-left subtle cue */}
            <div className="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-black/65 backdrop-blur-md text-[11px] font-mono text-[#E2E8F0] tabular-nums">
              {String(currentScene.sceneNumber).padStart(2, '0')} ·{' '}
              {ambientEnabled && !isMuted
                ? describeMatchedAmbientLayers(
                    [currentScene.sfxCue, currentScene.lightingMood].filter(Boolean).join('. ')
                  ).join(', ')
                : currentScene.lightingMood}
            </div>

            {/* Bottom Subtitles */}
            {showSubtitles && currentScene.dialogue.trim() && (
              <div className="absolute inset-x-0 bottom-0 pt-12 pb-4 px-5 bg-gradient-to-t from-black/85 via-black/50 to-transparent flex justify-center">
                <p className="max-w-3xl text-center text-sm sm:text-base font-medium text-[#F8FAFC] leading-relaxed drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
                  {currentScene.dialogue}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Timeline Scrubber & Controls */}
        <div className="px-5 py-4 border-t border-white/10 bg-[#0B0F17] space-y-3">
          {/* Segmented Scene Progress Track */}
          <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${scenes.length}, minmax(0, 1fr))` }}>
            {scenes.map((sc, idx) => {
              const fillPct =
                idx < sceneIndex ? 100 : idx > sceneIndex ? 0 : progressPct;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => {
                    setSceneIndex(idx);
                    setElapsedInScene(0);
                    setIsPlaying(true);
                  }}
                  title={`Scene ${sc.sceneNumber}: ${sc.title}`}
                  className="group text-left space-y-1 cursor-pointer"
                >
                  <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-[#2DD4BF] transition-[width] duration-100"
                      style={{ width: `${fillPct}%` }}
                    />
                  </div>
                  <div
                    className={`text-[10px] truncate tabular-nums ${
                      idx === sceneIndex
                        ? 'text-[#2DD4BF] font-semibold'
                        : 'text-[#64748B] group-hover:text-[#94A3B8]'
                    }`}
                  >
                    {String(sc.sceneNumber).padStart(2, '0')} · {sc.title}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (sceneIndex > 0) {
                    setSceneIndex(sceneIndex - 1);
                    setElapsedInScene(0);
                  }
                }}
                disabled={sceneIndex === 0}
                className="p-2 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-35 border border-white/10 text-[#F8FAFC] cursor-pointer"
                aria-label="Previous scene"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!isPlaying && sceneIndex === scenes.length - 1 && elapsedInScene >= sceneDuration) {
                    setSceneIndex(0);
                    setElapsedInScene(0);
                    setIsPlaying(true);
                  } else {
                    setIsPlaying((p) => !p);
                  }
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2DD4BF] hover:bg-[#34D399] text-[#07090E] text-xs font-bold cursor-pointer transition-colors"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (sceneIndex + 1 < scenes.length) {
                    setSceneIndex(sceneIndex + 1);
                    setElapsedInScene(0);
                  }
                }}
                disabled={sceneIndex >= scenes.length - 1}
                className="p-2 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-35 border border-white/10 text-[#F8FAFC] cursor-pointer"
                aria-label="Next scene"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setSceneIndex(0);
                  setElapsedInScene(0);
                  setIsPlaying(true);
                }}
                className="p-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                aria-label="Replay movie"
                title="Restart from Scene 01"
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              <span className="text-xs font-mono text-[#94A3B8] tabular-nums pl-2">
                {Math.floor(elapsedMovieSeconds)}s / {totalMovieSeconds}s
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setAmbientEnabled((a) => !a)}
                title="Layer prompt-matched Web Audio ambient soundscape underneath voiceover"
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                  ambientEnabled
                    ? 'bg-[#2DD4BF]/15 border-[#2DD4BF]/45 text-[#2DD4BF]'
                    : 'bg-white/5 border-white/10 text-[#94A3B8]'
                }`}
              >
                <AudioLines className="w-3.5 h-3.5" />
                <span>Ambient SFX</span>
              </button>

              <button
                type="button"
                onClick={() => setShowSubtitles((s) => !s)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                  showSubtitles
                    ? 'bg-[#2DD4BF]/15 border-[#2DD4BF]/45 text-[#2DD4BF]'
                    : 'bg-white/5 border-white/10 text-[#94A3B8]'
                }`}
              >
                <Captions className="w-3.5 h-3.5" />
                <span>Subtitles</span>
              </button>

              <button
                type="button"
                onClick={() => setIsMuted((m) => !m)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-[#F8FAFC] cursor-pointer"
              >
                {isMuted ? (
                  <VolumeX className="w-3.5 h-3.5 text-amber-400" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-[#2DD4BF]" />
                )}
                <span>{isMuted ? 'Muted' : 'Audio On'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
