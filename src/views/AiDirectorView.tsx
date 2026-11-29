import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Check,
  Code2,
  Copy,
  Download,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  Video,
} from 'lucide-react';
import type { SidebarSectionId } from '../components/CurvedFrostedSidebar';
import {
  askGeminiBrain,
  generateScript,
  HttpApiError,
  type GeminiBrainAction,
  type GeminiBrainMessage,
} from '../services/studioApi';
import type {
  AnimationStyle,
  AspectRatio,
  CameraMotion,
  CharacterProfile,
  GeminiVoiceName,
  Scene,
  ShowBible,
  StudioCreation,
  VideoProject,
} from '../types/studio';
import type { CreatePresetPayload } from './SimpleCreateView';

interface AiDirectorViewProps {
  activeProject: VideoProject;
  characters: CharacterProfile[];
  creations: StudioCreation[];
  showBible: ShowBible;
  onAddCharacter: (character: CharacterProfile) => void;
  onUpdateProject: (updated: VideoProject) => void;
  onCreateProject: (created: VideoProject) => void;
  onLaunchCreate: (preset: CreatePresetPayload, targetSection?: SidebarSectionId) => void;
  onNavigateSection: (section: SidebarSectionId) => void;
  onExportBackup: () => void;
}

const VALID_STYLES: AnimationStyle[] = [
  'Warm Storybook 3D',
  'Enchanted Storybook',
  '3D Pixar-Style Cartoon',
  'Anime',
  'Cinematic Film',
  '2D Illustration',
  'Music Video',
  'Product Ad',
  'Realistic',
  '3D Cartoon',
  'Educational',
];

const VALID_RATIOS: AspectRatio[] = ['16:9', '9:16', '1:1', '21:9'];
const VALID_VOICES: GeminiVoiceName[] = ['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr'];
const VALID_MOTIONS: CameraMotion[] = [
  'Auto',
  'Zoom In',
  'Zoom Out',
  'Pan Left',
  'Pan Right',
  'Orbit',
  'Drone Flyover',
  'Static',
];

const QUICK_PROMPTS: Array<{
  label: string;
  prompt: string;
  icon: typeof Film;
}> = [
  {
    label: 'Plan Multi-Scene Episode',
    prompt:
      'Plan a cohesive 4-scene animated episode for our current show style and characters, and prepare the episode action so I can launch it directly.',
    icon: Film,
  },
  {
    label: 'Invent New Character',
    prompt:
      'Design a memorable new theatrical 3D character that fits our world, complete with visual description, props, and voice profile, ready to add to Character Library.',
    icon: Users,
  },
  {
    label: 'Direct Image Shot',
    prompt:
      'Craft an atmospheric keyframe image prompt using our active project style and cast, and prepare a Launch Image Studio action.',
    icon: ImageIcon,
  },
  {
    label: 'Direct Video Scene',
    prompt:
      'Write a cinematic motion shot prompt with camera direction and pacing, ready to open in Video Studio.',
    icon: Video,
  },
  {
    label: 'Add Next Storyboard Scene',
    prompt:
      'Write the next scene continuing our active episode with dialogue, lighting mood, and visual prompt, and give me an Add Scene action.',
    icon: Layers,
  },
  {
    label: 'Coding & Pipeline Help',
    prompt:
      'Help me write a clean TypeScript helper or explain how to structure scene prompts and continuity sheets cleanly.',
    icon: Code2,
  },
];

function getHistoryStorageKey(projectId: string) {
  return `ahi_gemini_brain_history_${projectId || 'default'}`;
}

function normalizeStyle(raw: unknown, fallback: AnimationStyle): AnimationStyle {
  return VALID_STYLES.includes(raw as AnimationStyle) ? (raw as AnimationStyle) : fallback;
}

function normalizeRatio(raw: unknown, fallback: AspectRatio): AspectRatio {
  return VALID_RATIOS.includes(raw as AspectRatio) ? (raw as AspectRatio) : fallback;
}

function normalizeVoice(raw: unknown): GeminiVoiceName {
  return VALID_VOICES.includes(raw as GeminiVoiceName) ? (raw as GeminiVoiceName) : 'Kore';
}

function normalizeMotion(raw: unknown): CameraMotion {
  return VALID_MOTIONS.includes(raw as CameraMotion) ? (raw as CameraMotion) : 'Auto';
}

export function AiDirectorView({
  activeProject,
  characters,
  creations,
  showBible,
  onAddCharacter,
  onUpdateProject,
  onCreateProject,
  onLaunchCreate,
  onNavigateSection,
  onExportBackup,
}: AiDirectorViewProps) {
  const [messages, setMessages] = useState<GeminiBrainMessage[]>(() => {
    try {
      const saved = localStorage.getItem(getHistoryStorageKey(activeProject.id));
      if (saved) {
        const parsed = JSON.parse(saved) as GeminiBrainMessage[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage read errors
    }
    return [];
  });

  const [inputText, setInputText] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [autoApplySafe, setAutoApplySafe] = useState(false);
  const [executingActionId, setExecutingActionId] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const feedEndRef = useRef<HTMLDivElement | null>(null);

  // Sync per-project conversation history when switching projects
  useEffect(() => {
    try {
      const saved = localStorage.getItem(getHistoryStorageKey(activeProject.id));
      if (saved) {
        const parsed = JSON.parse(saved) as GeminiBrainMessage[];
        if (Array.isArray(parsed)) {
          setMessages(parsed);
          return;
        }
      }
    } catch {
      // ignore
    }
    setMessages([]);
  }, [activeProject.id]);

  // Persist conversation history
  useEffect(() => {
    try {
      localStorage.setItem(
        getHistoryStorageKey(activeProject.id),
        JSON.stringify(messages.slice(-40))
      );
    } catch {
      // ignore quota errors
    }
  }, [messages, activeProject.id]);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, isThinking]);

  const projectContext = useMemo(
    () => ({
      activeProjectId: activeProject.id,
      activeProjectTitle: activeProject.title,
      style: activeProject.style,
      aspectRatio: activeProject.aspectRatio,
      storyIdea: activeProject.storyIdea,
      scenes: activeProject.scenes.slice(0, 10).map((s) => ({
        sceneNumber: s.sceneNumber,
        title: s.title,
        durationSeconds: s.durationSeconds,
        visualPrompt: s.visualPrompt,
        cameraMotion: s.cameraMotion,
      })),
      characters: characters.slice(0, 12).map((c) => ({
        id: c.id,
        name: c.name,
        role: c.role,
        styleAffinity: c.styleAffinity,
      })),
      creationsCount: creations.length,
      showBible: {
        showTitle: showBible.showTitle,
        visualStyle: showBible.visualStyle,
        targetAgeGroup: showBible.targetAgeGroup,
      },
    }),
    [activeProject, characters, creations.length, showBible]
  );

  const executeStudioAction = async (messageId: string, action: GeminiBrainAction) => {
    setExecutingActionId(action.id);
    setStatusNotice(null);
    const p = action.payload || {};

    try {
      if (action.type === 'create_character') {
        const newChar: CharacterProfile = {
          id: `char-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: String(p.name || 'New Hero').slice(0, 80),
          role: String(p.role || 'Supporting Character').slice(0, 80),
          styleAffinity: normalizeStyle(p.styleAffinity, activeProject.style),
          appearancePrompt: String(
            p.appearancePrompt ||
              'Stylized 3D feature animation character with expressive eyes and detailed woven clothing'
          ).slice(0, 900),
          personalityTraits: Array.isArray(p.personalityTraits)
            ? p.personalityTraits.slice(0, 5).map((x) => String(x))
            : ['Curious', 'Warm', 'Resourceful'],
          voiceName: normalizeVoice(p.voiceName),
          voiceStyle: String(p.voiceStyle || 'Warm, expressive storytelling tone'),
          signatureProps: String(p.signatureProps || 'Signature studio emblem'),
          colorPalette: Array.isArray(p.colorPalette)
            ? p.colorPalette.slice(0, 4).map((x) => String(x))
            : ['#2DD4BF', '#F59E0B', '#1E293B'],
          avatarSource: 'studio',
        };
        onAddCharacter(newChar);
        setStatusNotice(`Added "${newChar.name}" to your Character Library.`);
      } else if (action.type === 'generate_image') {
        const charName = typeof p.characterName === 'string' ? p.characterName.trim().toLowerCase() : '';
        const matchedChar = charName
          ? characters.find((c) => c.name.toLowerCase().includes(charName))
          : undefined;
        onLaunchCreate(
          {
            mode: 'image',
            prompt: String(p.prompt || activeProject.storyIdea || 'Cinematic animated scene'),
            style: normalizeStyle(p.style, activeProject.style),
            aspectRatio: normalizeRatio(p.aspectRatio, activeProject.aspectRatio),
            referenceItem: matchedChar?.avatarUrl
              ? {
                  id: `char-ref-${matchedChar.id}`,
                  imageUrl: matchedChar.avatarUrl,
                  label: matchedChar.name,
                  role: 'Character',
                  description: matchedChar.appearancePrompt,
                }
              : undefined,
          },
          'text-to-image'
        );
      } else if (action.type === 'generate_video') {
        onLaunchCreate(
          {
            mode: 'video',
            prompt: String(p.prompt || activeProject.storyIdea || 'Cinematic animated motion shot'),
            style: normalizeStyle(p.style, activeProject.style),
            aspectRatio: normalizeRatio(p.aspectRatio, activeProject.aspectRatio),
            cameraMotion: normalizeMotion(p.cameraMotion),
          },
          'text-to-video'
        );
      } else if (action.type === 'add_scene') {
        const nextNum = activeProject.scenes.length + 1;
        const newScene: Scene = {
          id: `scene-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          sceneNumber: nextNum,
          title: String(p.title || `Scene ${nextNum}`).slice(0, 120),
          durationSeconds: Math.max(3, Math.min(20, Number(p.durationSeconds) || 6)),
          cameraAngle: String(p.cameraAngle || 'Medium Cinematic Shot'),
          cameraMotion: normalizeMotion(p.cameraMotion),
          lightingMood: String(p.lightingMood || 'Warm atmospheric rim light'),
          actionDescription: String(p.actionDescription || p.visualPrompt || ''),
          visualPrompt: String(p.visualPrompt || p.actionDescription || ''),
          narration: String(p.narration || ''),
          dialogueLines: [],
          sfxCue: String(p.sfxCue || 'Subtle ambient room tone'),
          transition: 'Smooth Cut',
        };
        onUpdateProject({
          ...activeProject,
          scenes: [...activeProject.scenes, newScene],
          updatedAt: new Date().toISOString(),
        });
        setStatusNotice(`Added Scene ${nextNum} ("${newScene.title}") to ${activeProject.title}.`);
      } else if (action.type === 'update_scene') {
        const targetNum = Number(p.sceneNumber) || 1;
        const idx = activeProject.scenes.findIndex((s) => s.sceneNumber === targetNum);
        if (idx >= 0) {
          const nextScenes = activeProject.scenes.map((s, i) =>
            i !== idx
              ? s
              : {
                  ...s,
                  title: p.title ? String(p.title).slice(0, 120) : s.title,
                  visualPrompt: p.visualPrompt ? String(p.visualPrompt) : s.visualPrompt,
                  actionDescription: p.actionDescription
                    ? String(p.actionDescription)
                    : s.actionDescription,
                  narration: p.narration !== undefined ? String(p.narration) : s.narration,
                  cameraMotion: p.cameraMotion ? normalizeMotion(p.cameraMotion) : s.cameraMotion,
                  durationSeconds: p.durationSeconds
                    ? Math.max(3, Math.min(20, Number(p.durationSeconds)))
                    : s.durationSeconds,
                }
          );
          onUpdateProject({
            ...activeProject,
            scenes: nextScenes,
            updatedAt: new Date().toISOString(),
          });
          setStatusNotice(`Updated Scene ${targetNum} in ${activeProject.title}.`);
        }
      } else if (action.type === 'create_episode') {
        const idea = String(p.storyIdea || p.title || 'New animated story episode');
        const style = normalizeStyle(p.style, activeProject.style);
        const ratio = normalizeRatio(p.aspectRatio, activeProject.aspectRatio);
        const durationSec = Math.max(20, Math.min(300, Number(p.durationSeconds) || 60));
        const generated = await generateScript({
          storyIdea: idea,
          style,
          aspectRatio: ratio,
          targetDurationSeconds: durationSec,
          characters: characters.filter((c) => activeProject.characterIds.includes(c.id)),
          showBible,
        });
        const mappedScenes: Scene[] = generated.scenes.map((sc, idx) => ({
          ...sc,
          id: `scene-${Date.now()}-${idx}`,
          dialogueLines: (sc.dialogueLines || []).map((dl, dIdx) => ({
            ...dl,
            id: `dl-${Date.now()}-${idx}-${dIdx}`,
          })),
        }));
        const newProj: VideoProject = {
          id: `proj-${Date.now()}`,
          title: String(p.title || generated.title || 'Untitled Episode').slice(0, 120),
          logline: generated.logline,
          storyIdea: idea,
          style,
          aspectRatio: ratio,
          styleNotes: generated.styleNotes,
          suggestedMusicMood: generated.suggestedMusicMood,
          selectedMusicId: activeProject.selectedMusicId || 'track-wonder-orchestra',
          characterIds: activeProject.characterIds,
          scenes: mappedScenes,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        onCreateProject(newProj);
        setStatusNotice(`Created episode "${newProj.title}" (${newProj.scenes.length} scenes).`);
      } else if (action.type === 'open_workspace') {
        const rawSec = String(p.section || 'create') as SidebarSectionId;
        onNavigateSection(rawSec);
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? {
                ...m,
                appliedActionIds: Array.from(new Set([...(m.appliedActionIds || []), action.id])),
              }
            : m
        )
      );
    } catch (err) {
      setStatusNotice(
        err instanceof Error ? err.message : 'Could not apply this Studio action right now.'
      );
    } finally {
      setExecutingActionId(null);
    }
  };

  const handleSendMessage = async (overrideText?: string) => {
    const trimmed = (overrideText ?? inputText).trim();
    if (!trimmed || isThinking) return;

    const userMsg: GeminiBrainMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      createdAt: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!overrideText) setInputText('');
    setIsThinking(true);
    setStatusNotice(null);

    try {
      const response = await askGeminiBrain({
        message: trimmed,
        history: messages.slice(-12).map((m) => ({ role: m.role, text: m.text })),
        projectContext,
      });

      const assistantMsg: GeminiBrainMessage = {
        id: `msg-a-${Date.now()}`,
        role: 'assistant',
        text: response.reply,
        createdAt: new Date().toISOString(),
        modelUsed: response.modelUsed,
        suggestedActions: response.suggestedActions,
        appliedActionIds: [],
      };

      setMessages((prev) => [...prev, assistantMsg]);

      if (autoApplySafe && response.suggestedActions.length > 0) {
        const safeActions = response.suggestedActions.filter(
          (a) => a.type === 'add_scene' || a.type === 'update_scene' || a.type === 'create_character'
        );
        for (const act of safeActions) {
          await executeStudioAction(assistantMsg.id, act);
        }
      }
    } catch (err) {
      const isLimit = err instanceof HttpApiError && (err.status === 429 || err.status === 503);
      const errText =
        err instanceof Error
          ? err.message
          : 'Gemini Brain is temporarily busy. Your project remains saved locally and in the cloud.';
      const errMsg: GeminiBrainMessage = {
        id: `msg-e-${Date.now()}`,
        role: 'assistant',
        text: errText,
        createdAt: new Date().toISOString(),
        errorLimit: isLimit,
      };
      setMessages((prev) => [...prev, errMsg]);
    } finally {
      setIsThinking(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-5 pb-20">
      {/* Header & Live Studio Context */}
      <header className="bg-[rgba(17,22,33,0.72)] backdrop-blur-2xl border border-white/10 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-[#2DD4BF]/15 border border-[#2DD4BF]/40 flex items-center justify-center">
              <Bot className="w-4 h-4 text-[#2DD4BF]" />
            </span>
            <h1 className="text-xl sm:text-2xl font-display font-bold text-[#F8FAFC] tracking-tight">
              AI Director · Gemini Brain
            </h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-emerald-400/10 border border-emerald-400/35 text-emerald-300 text-[11px] font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              Strict Free Mode · ₦0
            </span>
          </div>
          <p className="text-xs text-[#94A3B8]">
            Central intelligence coordinating reasoning, planning, writing, coding, characters, image &amp; video studios, and storyboards.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="px-3 py-1.5 rounded-xl bg-[#07090E]/80 border border-white/10 text-[#CBD5E1]">
            <span className="text-[#64748B]">Project:</span>{' '}
            <strong className="text-[#F8FAFC]">{activeProject.title}</strong>
            <span className="text-[#64748B] mx-1.5">·</span>
            <span className="font-mono text-[#2DD4BF]">{activeProject.scenes.length} scenes</span>
            <span className="text-[#64748B] mx-1.5">·</span>
            <span className="font-mono text-[#34D399]">{characters.length} cast</span>
          </div>

          <button
            type="button"
            onClick={onExportBackup}
            className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#07090E]/80 border border-white/10 hover:border-[#2DD4BF]/45 text-xs text-[#E2E8F0] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#2DD4BF]" />
            <span>Backup .ahi</span>
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => setMessages([])}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#07090E]/80 border border-white/10 hover:border-red-400/40 text-xs text-[#94A3B8] hover:text-red-200 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </header>

      {/* Quick Start Actions */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {QUICK_PROMPTS.map((q) => {
          const Icon = q.icon;
          return (
            <button
              key={q.label}
              type="button"
              disabled={isThinking}
              onClick={() => void handleSendMessage(q.prompt)}
              className="text-left p-3.5 rounded-2xl bg-[rgba(17,22,33,0.62)] hover:bg-[rgba(17,22,33,0.85)] border border-white/10 hover:border-[#2DD4BF]/45 transition-all cursor-pointer disabled:opacity-50 flex items-start gap-3"
            >
              <span className="w-8 h-8 rounded-xl bg-[#07090E]/80 border border-white/10 flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4 text-[#2DD4BF]" />
              </span>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#F8FAFC]">{q.label}</div>
                <div className="text-[11px] text-[#94A3B8] line-clamp-2 mt-0.5">{q.prompt}</div>
              </div>
            </button>
          );
        })}
      </section>

      {statusNotice && (
        <div className="rounded-xl bg-[#2DD4BF]/10 border border-[#2DD4BF]/40 px-4 py-2.5 text-xs text-[#F8FAFC] flex items-center justify-between gap-3">
          <span>{statusNotice}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="text-[#94A3B8] hover:text-white cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Conversation Stage */}
      <section className="bg-[rgba(17,22,33,0.72)] backdrop-blur-2xl border border-white/10 rounded-2xl overflow-hidden flex flex-col min-h-[420px]">
        <div className="flex-1 p-4 sm:p-5 space-y-4 max-h-[56vh] overflow-y-auto">
          {messages.length === 0 ? (
            <div className="py-12 text-center max-w-lg mx-auto space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[#2DD4BF]/15 border border-[#2DD4BF]/35 flex items-center justify-center mx-auto">
                <Sparkles className="w-6 h-6 text-[#2DD4BF]" />
              </div>
              <h2 className="text-base font-display font-semibold text-[#F8FAFC]">
                Direct your entire studio from one conversation
              </h2>
              <p className="text-xs text-[#94A3B8] leading-relaxed">
                Ask A.H.I to brainstorm stories, invent consistent characters, write scripts or code, prepare Image/Video Studio prompts, or update scenes in{' '}
                <strong className="text-[#E2E8F0]">{activeProject.title}</strong>.
              </p>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[92%] sm:max-w-[82%] rounded-2xl px-4 py-3 text-xs leading-relaxed border ${
                    msg.role === 'user'
                      ? 'bg-[#2DD4BF]/15 border-[#2DD4BF]/40 text-[#F8FAFC]'
                      : msg.errorLimit
                      ? 'bg-amber-950/40 border-amber-400/40 text-amber-100'
                      : 'bg-[#07090E]/85 border-white/10 text-[#E2E8F0]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-4 mb-1.5 text-[10px] text-[#94A3B8]">
                    <span className="font-semibold uppercase tracking-wider">
                      {msg.role === 'user'
                        ? 'Creator'
                        : `A.H.I Brain${msg.modelUsed ? ` · ${msg.modelUsed}` : ''}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(msg.text);
                        setCopiedMsgId(msg.id);
                        window.setTimeout(() => setCopiedMsgId(null), 1600);
                      }}
                      className="inline-flex items-center gap-1 hover:text-[#F8FAFC] cursor-pointer"
                    >
                      {copiedMsgId === msg.id ? (
                        <Check className="w-3 h-3 text-[#34D399]" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedMsgId === msg.id ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>

                  <div className="whitespace-pre-wrap break-words">{msg.text}</div>

                  {msg.errorLimit && (
                    <div className="mt-3 pt-2.5 border-t border-amber-400/25 flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] text-amber-200">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        Free-tier capacity reached. Save a local backup anytime.
                      </span>
                      <button
                        type="button"
                        onClick={onExportBackup}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 text-[#07090E] text-[11px] font-bold cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Save .ahi Backup
                      </button>
                    </div>
                  )}

                  {msg.suggestedActions && msg.suggestedActions.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-white/10 space-y-2">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#2DD4BF]">
                        Studio Actions Ready
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {msg.suggestedActions.map((act) => {
                          const applied = msg.appliedActionIds?.includes(act.id);
                          const running = executingActionId === act.id;
                          return (
                            <div
                              key={act.id}
                              className="rounded-xl bg-[#0C1018] border border-white/10 p-2.5 flex flex-col justify-between gap-2"
                            >
                              <div>
                                <div className="text-[11px] font-semibold text-[#F8FAFC]">
                                  {act.label}
                                </div>
                                {act.summary && (
                                  <p className="text-[11px] text-[#94A3B8] mt-0.5 leading-snug">
                                    {act.summary}
                                  </p>
                                )}
                              </div>
                              <button
                                type="button"
                                disabled={running}
                                onClick={() => void executeStudioAction(msg.id, act)}
                                className={`min-h-[34px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                                  applied
                                    ? 'bg-emerald-400/15 border border-emerald-400/45 text-emerald-300'
                                    : 'bg-[#2DD4BF] hover:bg-[#34D399] text-[#07090E]'
                                }`}
                              >
                                {running ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : applied ? (
                                  <Check className="w-3.5 h-3.5" />
                                ) : (
                                  <Plus className="w-3.5 h-3.5" />
                                )}
                                <span>{applied ? 'Applied ✓' : act.label}</span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}

          {isThinking && (
            <div className="flex items-center gap-2 text-xs text-[#94A3B8] px-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#2DD4BF]" />
              <span>Gemini Brain is thinking &amp; preparing studio direction...</span>
            </div>
          )}
          <div ref={feedEndRef} />
        </div>

        {/* Prompt Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSendMessage();
          }}
          className="p-3 sm:p-4 border-t border-white/10 bg-[#07090E]/70 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#94A3B8]">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoApplySafe}
                onChange={(e) => setAutoApplySafe(e.target.checked)}
                className="accent-[#2DD4BF] rounded cursor-pointer"
              />
              <span>Auto-apply scene &amp; character updates</span>
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigateSection('flow-scenebuilder')}
                className="text-[#2DD4BF] hover:text-[#34D399] font-medium cursor-pointer"
              >
                Open Flow Scenebuilder →
              </button>
            </div>
          </div>

          <div className="flex items-end gap-2">
            <textarea
              rows={2}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSendMessage();
                }
              }}
              placeholder="Ask Gemini Brain to plan scenes, invent characters, write code, or launch Image/Video Studio..."
              className="flex-1 bg-[#0C1018] border border-white/15 focus:border-[#2DD4BF] rounded-xl px-3.5 py-2.5 text-xs text-[#F8FAFC] placeholder-[#64748B] focus:outline-none resize-none"
            />
            <button
              type="submit"
              disabled={isThinking || !inputText.trim()}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#2DD4BF] hover:bg-[#34D399] disabled:opacity-45 text-[#07090E] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
            >
              {isThinking ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>Send</span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
