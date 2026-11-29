import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Clapperboard,
  Download,
  Edit3,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  Lock,
  Mic,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  Video,
  Volume2,
  Wand2,
} from 'lucide-react';
import { CinemaMoviePlayerModal } from '../components/CinemaMoviePlayerModal';
import { ProductionBibleExportModal } from '../components/ProductionBibleExportModal';
import {
  enhanceCinemaIdea,
  generateCinemaBible,
  generateCinemaScenes,
  generateHfImage,
  generateHfVideoClip,
  regenerateCinemaScene,
  synthesizeVoiceover,
} from '../services/studioApi';
import {
  CINEMA_VISUAL_STYLES,
  VOICE_TONE_PRESETS,
  type CinemaAspectRatio,
  type CinemaCharacterBibleEntry,
  type CinemaProject,
  type CinemaScene,
  type CinemaVoiceTone,
} from '../types/cinemaStudio';
import type { AnimationStyle, CameraMotion, VideoReferenceItem } from '../types/studio';
import {
  describeMatchedAmbientLayers,
  inferBrowserTtsParamsFromDirection,
  speakWithBrowserTts,
  studioAmbientAudio,
} from '../utils/audioEngine';

const CINEMA_PROJECTS_KEY = 'ahi_cinema_studio_projects_v1';
const CINEMA_ACTIVE_ID_KEY = 'ahi_cinema_studio_active_id_v1';

const ASPECT_RATIO_OPTIONS: Array<{
  id: CinemaAspectRatio;
  label: string;
  shortLabel: string;
}> = [
  { id: '16:9', label: '16:9 Widescreen', shortLabel: '16:9' },
  { id: '9:16', label: '9:16 Vertical Shorts/Reels', shortLabel: '9:16' },
  { id: '1:1', label: '1:1 Square', shortLabel: '1:1' },
];

const SCENE_COUNT_OPTIONS: Array<3 | 4 | 5 | 6> = [3, 4, 5, 6];

const STORY_CONCEPT_SAMPLES = [
  'A young clockmaker apprentice and her glowing brass owl race across floating harbor rooftops to relight a sunken lighthouse before midnight.',
  'In a moss-covered valley after rain, a shy wind-spirit helps a lost paper-boat traveler cross an ancient flooded shrine.',
  'A disillusioned synth-courier in Sector 9 discovers an encrypted memory reel that could shut down the city’s surveillance monolith.',
];

function createStarterProject(): CinemaProject {
  const now = new Date().toISOString();
  return {
    id: 'cinema-proj-starter-1',
    title: 'The Lantern Clockmaker',
    logline:
      'A young harbor apprentice and her brass owl ignite an ancient coastal beacon before an ocean storm sweeps over town.',
    storyConcept:
      'In a cliffside timber harbor town at twilight, 12-year-old Mira and her clockwork brass owl Pip climb the mossy lighthouse spire to relight the sunken amber crystal before a luminous storm arrives.',
    visualStyle: '3D Pixar Animation',
    aspectRatio: '16:9',
    sceneCount: 4,
    worldBible: {
      worldName: 'Clockwork Harbor',
      settingDescription:
        'A tiered seaside village of weathered cedar workshops, brass wind-vanes, cobblestone ramps, and an iron-and-glass cliffside lighthouse overlooking misty cobalt waves.',
      timeAndAtmosphere:
        'Golden-blue twilight transitioning into warm amber lantern glow with sea mist and drifting wind.',
      colorPalette: ['#0E1B2E', '#F59E0B', '#2DD4BF', '#94A3B8'],
      consistencyRules:
        'Keep Mira’s copper-braided hair, yellow oilskin poncho, and Pip’s brushed-brass feathers identical in every shot.',
      locked: true,
    },
    characters: [
      {
        id: 'cchar-mira',
        name: 'Mira',
        role: 'Apprentice Clockmaker',
        face: 'Expressive rounded cheeks, warm amber eyes with bright catchlights, light freckles across nose bridge',
        hair: 'Twin copper-auburn braids tucked beneath vintage brass-rimmed aviator goggles',
        outfit: 'Mustard-yellow waxed canvas poncho over a navy wool sweater, brown leather tool belt',
        colors: 'Mustard yellow (#F59E0B), deep navy (#1E3A5F), copper (#B45309)',
        voiceTone: 'Cheerful',
        locked: true,
      },
      {
        id: 'cchar-pip',
        name: 'Pip',
        role: 'Clockwork Owl Companion',
        face: 'Round articulated brass face plate with glowing turquoise glass lens eyes',
        hair: 'Layered hammered-copper crest feathers along brow',
        outfit: 'Compact filigree brass wing plating with tiny exposed spinning gears at chest',
        colors: 'Burnished brass (#D97706), teal lens glow (#2DD4BF), dark bronze (#451A03)',
        voiceTone: 'Narrator',
        locked: true,
      },
    ],
    scenes: [
      {
        id: 'csc-1',
        sceneNumber: 1,
        title: 'Harbor Spire Overlook',
        durationSeconds: 6,
        cameraAngleMovement: 'Slow Drone Push-In',
        lightingMood: 'Cool twilight blue balanced by warm amber workshop windows',
        dialogue: 'As storm clouds rolled over Clockwork Harbor, Mira checked her brass goggles and whispered, "We only have until midnight, Pip."',
        voiceDirectionPrompt: 'Speak softly in a hushed, urgent whisper with quiet wonder as storm clouds gather',
        sfxCue: 'Distant foghorn, gentle waves against wooden pilings, soft brass ticking',
        imagePrompt:
          '3D Pixar Animation wide establishing frame of Clockwork Harbor at twilight, 12-year-old Mira with twin copper braids, brass goggles, mustard-yellow poncho and navy sweater standing on a timber pier beside Pip the compact brushed-brass owl with glowing turquoise eyes, cliffside lighthouse spire in misty distance, volumetric lantern rim light, shallow depth of field.',
        assignedCharacterNames: ['Mira', 'Pip'],
        voiceTone: 'Auto',
      },
      {
        id: 'csc-2',
        sceneNumber: 2,
        title: 'Climbing the Spiral Gearway',
        durationSeconds: 6,
        cameraAngleMovement: 'Low-Angle Tracking Shot',
        lightingMood: 'Dramatic shafts of amber skylight cutting through dusty sea mist',
        dialogue: 'Hold steady! If those main gears jam before we reach the lantern room, the harbor ships will lose the channel.',
        voiceDirectionPrompt: 'Deliver with breathless, determined urgency while climbing briskly',
        sfxCue: 'Heavy iron gears turning, footsteps on echoing spiral grates, flapping brass wings',
        imagePrompt:
          '3D Pixar Animation low-angle tracking shot inside a towering lighthouse gear-shaft, Mira with copper braids, freckles, brass goggles and mustard poncho climbing spiral iron stairs while Pip the brass clockwork owl with glowing turquoise eyes glides ahead through volumetric amber dust beams, tactile metal and fabric shaders.',
        assignedCharacterNames: ['Mira', 'Pip'],
        voiceTone: 'Auto',
      },
      {
        id: 'csc-3',
        sceneNumber: 3,
        title: 'Igniting the Amber Crystal',
        durationSeconds: 6,
        cameraAngleMovement: 'Orbital Close-Up',
        lightingMood: 'Radiant golden-cyan core glow illuminating faces with warm subsurface light',
        dialogue: 'One final turn of the star-key—light the sea, Pip!',
        voiceDirectionPrompt: 'Intense, triumphant rising excitement with bright hopeful projection',
        sfxCue: 'Crisp metallic lock click, rising harmonic glass chime, warm ignition whoosh',
        imagePrompt:
          '3D Pixar Animation close-up inside the glass lighthouse dome, Mira with copper braids and mustard poncho turning a glowing brass star-key beside Pip the brushed-brass owl, brilliant golden amber beacon beam erupting across stormy cobalt clouds, rich subsurface skin shading and crisp eye catchlights.',
        assignedCharacterNames: ['Mira', 'Pip'],
        voiceTone: 'Auto',
      },
      {
        id: 'csc-4',
        sceneNumber: 4,
        title: 'Beacon Across the Bay',
        durationSeconds: 6,
        cameraAngleMovement: 'Wide Crane Pull-Back',
        lightingMood: 'Luminous golden beam sweeping over calm dark sapphire harbor waters',
        dialogue: 'Across the bay, every ship rang its bell in answer—the harbor was safe until dawn.',
        voiceDirectionPrompt: 'Deliver with warm, nostalgic wonder and calm storyteller relief',
        sfxCue: 'Warm distant ship bells, gentle night ocean swell, soft night wind',
        imagePrompt:
          '3D Pixar Animation sweeping wide crane pull-back shot of Clockwork Harbor lighthouse shining a radiant amber beam over calm dark-blue waves and tiny wooden sailing ships, Mira in her mustard poncho and Pip the brass owl silhouetted warmly on the glass balcony, cinematic theatrical color grading.',
        assignedCharacterNames: ['Mira', 'Pip'],
        voiceTone: 'Auto',
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
}

function readStoredProjects(): CinemaProject[] {
  try {
    const raw = localStorage.getItem(CINEMA_PROJECTS_KEY);
    if (!raw) return [createStarterProject()];
    const parsed = JSON.parse(raw) as CinemaProject[];
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    // fallback below
  }
  return [createStarterProject()];
}

function compressImageFileToDataUrl(file: File, maxDim = 512): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('Failed to read uploaded image.'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(64, Math.round(img.width * scale));
        const h = Math.max(64, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/webp', 0.85));
      };
      img.onerror = () => resolve(src);
      img.src = src;
    };
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

function mapCameraTextToMotion(cameraText: string): CameraMotion {
  const lower = cameraText.toLowerCase();
  if (/drone|aerial|flyover/.test(lower)) return 'Drone Flyover';
  if (/orbit|circle|360/.test(lower)) return 'Orbit';
  if (/pull-?back|zoom out|reveal/.test(lower)) return 'Zoom Out';
  if (/left/.test(lower)) return 'Pan Left';
  if (/right|tracking/.test(lower)) return 'Pan Right';
  if (/static|locked|tripod/.test(lower)) return 'Static';
  return 'Zoom In';
}

interface CinemaStudioViewProps {
  sidebarExpanded?: boolean;
}

export function CinemaStudioView({ sidebarExpanded = false }: CinemaStudioViewProps) {
  const [projects, setProjects] = useState<CinemaProject[]>(() => readStoredProjects());
  const [activeProjectId, setActiveProjectId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(CINEMA_ACTIVE_ID_KEY);
      if (saved) return saved;
    } catch {
      // ignore
    }
    return readStoredProjects()[0].id;
  });

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? projects[0],
    [projects, activeProjectId]
  );

  const [activeTab, setActiveTab] = useState<'setup' | 'storyboard'>('setup');
  const [isEnhancingIdea, setIsEnhancingIdea] = useState(false);
  const [isGeneratingBible, setIsGeneratingBible] = useState(false);
  const [isGeneratingScenes, setIsGeneratingScenes] = useState(false);
  const [regenSceneId, setRegenSceneId] = useState<string | null>(null);
  const [editingPromptIds, setEditingPromptIds] = useState<Record<string, boolean>>({});
  const [frameBusyIds, setFrameBusyIds] = useState<Record<string, boolean>>({});
  const [videoBusyIds, setVideoBusyIds] = useState<Record<string, boolean>>({});
  const [voiceBusyIds, setVoiceBusyIds] = useState<Record<string, boolean>>({});
  const [batchProgress, setBatchProgress] = useState<string | null>(null);
  const [playingAudioSceneId, setPlayingAudioSceneId] = useState<string | null>(null);
  const [previewingSfxSceneId, setPreviewingSfxSceneId] = useState<string | null>(null);
  const [focusedSceneId, setFocusedSceneId] = useState<string | null>(null);

  const [playerOpen, setPlayerOpen] = useState(false);
  const [playerStartIdx, setPlayerStartIdx] = useState(0);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string>('Auto-saved');

  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const sceneCardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Persist projects automatically to browser LocalStorage
  useEffect(() => {
    try {
      localStorage.setItem(CINEMA_PROJECTS_KEY, JSON.stringify(projects));
      localStorage.setItem(CINEMA_ACTIVE_ID_KEY, activeProject.id);
      setLastSavedAt(
        `Saved ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
      );
    } catch {
      // QuotaExceeded fallback: strip large generated frame data URLs from non-active projects first
      try {
        const trimmed = projects.map((p) =>
          p.id === activeProject.id
            ? p
            : {
                ...p,
                scenes: p.scenes.map((s) => ({ ...s, frameImageUrl: undefined, voiceAudioUrl: undefined })),
              }
        );
        localStorage.setItem(CINEMA_PROJECTS_KEY, JSON.stringify(trimmed));
      } catch {
        // ignore if storage completely full
      }
    }
  }, [projects, activeProject.id]);

  useEffect(() => {
    return () => {
      audioPlayerRef.current?.pause();
      studioAmbientAudio.stop();
    };
  }, []);

  const updateActiveProject = useCallback(
    (updater: (curr: CinemaProject) => CinemaProject) => {
      setProjects((prev) =>
        prev.map((p) =>
          p.id === activeProject.id
            ? { ...updater(p), updatedAt: new Date().toISOString() }
            : p
        )
      );
    },
    [activeProject.id]
  );

  const updateScene = useCallback(
    (sceneId: string, updater: (sc: CinemaScene) => CinemaScene) => {
      updateActiveProject((proj) => ({
        ...proj,
        scenes: proj.scenes.map((sc) => (sc.id === sceneId ? updater(sc) : sc)),
      }));
    },
    [updateActiveProject]
  );

  const handleCreateNewProject = () => {
    const now = new Date().toISOString();
    const blank: CinemaProject = {
      id: `cinema-proj-${Date.now()}`,
      title: `Untitled Cinema Project ${projects.length + 1}`,
      logline: '',
      storyConcept: '',
      visualStyle: activeProject.visualStyle || '3D Pixar Animation',
      aspectRatio: activeProject.aspectRatio || '16:9',
      sceneCount: 4,
      worldBible: {
        worldName: '',
        settingDescription: '',
        timeAndAtmosphere: '',
        colorPalette: ['#0E1726', '#2DD4BF', '#F59E0B', '#94A3B8'],
        consistencyRules:
          'Keep every character’s face, hair, outfit, and color palette identical across all scenes.',
        locked: false,
      },
      characters: [],
      scenes: [],
      createdAt: now,
      updatedAt: now,
    };
    setProjects((prev) => [blank, ...prev]);
    setActiveProjectId(blank.id);
    setActiveTab('setup');
    setNotice({ kind: 'info', text: 'Started a fresh cinema project.' });
  };

  const handleDeleteCurrentProject = () => {
    if (projects.length <= 1) return;
    const remaining = projects.filter((p) => p.id !== activeProject.id);
    setProjects(remaining);
    setActiveProjectId(remaining[0].id);
    setActiveTab('setup');
  };

  // Module 1: Enhance Idea with Gemini
  const handleEnhanceIdea = async () => {
    if (activeProject.storyConcept.trim().length < 3) {
      setNotice({
        kind: 'error',
        text: 'Enter a brief story idea first so Gemini can enhance it.',
      });
      return;
    }
    setNotice(null);
    setIsEnhancingIdea(true);
    try {
      const res = await enhanceCinemaIdea({
        storyConcept: activeProject.storyConcept,
        visualStyle: activeProject.visualStyle,
        aspectRatio: activeProject.aspectRatio,
        sceneCount: activeProject.sceneCount,
      });
      updateActiveProject((p) => ({
        ...p,
        title: res.title || p.title,
        storyConcept: res.enhancedConcept || p.storyConcept,
        directorNote: res.directorNote,
      }));
      setNotice({ kind: 'info', text: 'Story concept enhanced by Gemini AI Director.' });
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Could not enhance story concept.',
      });
    } finally {
      setIsEnhancingIdea(false);
    }
  };

  // Module 2: Generate Character & World Bible
  const handleGenerateBible = async () => {
    if (activeProject.storyConcept.trim().length < 3) {
      setNotice({
        kind: 'error',
        text: 'Enter a Story Concept before generating your Character & World Bible.',
      });
      return;
    }
    setNotice(null);
    setIsGeneratingBible(true);
    try {
      const res = await generateCinemaBible({
        storyConcept: activeProject.storyConcept,
        visualStyle: activeProject.visualStyle,
        aspectRatio: activeProject.aspectRatio,
        sceneCount: activeProject.sceneCount,
        existingCharacters: activeProject.characters.map((c) => ({
          name: c.name,
          role: c.role,
          face: c.face,
          hair: c.hair,
          outfit: c.outfit,
          colors: c.colors,
          referenceImageUrl: c.referenceImageUrl,
        })),
      });

      const mappedChars: CinemaCharacterBibleEntry[] = res.characters.map((ch, idx) => {
        const existingMatch = activeProject.characters.find(
          (e) => e.name.trim().toLowerCase() === ch.name.trim().toLowerCase()
        );
        const validTone = VOICE_TONE_PRESETS.some((v) => v.id === ch.voiceTone)
          ? ch.voiceTone
          : 'Narrator';
        return {
          id: existingMatch?.id || `cchar-${Date.now()}-${idx}`,
          name: ch.name,
          role: ch.role,
          face: ch.face,
          hair: ch.hair,
          outfit: ch.outfit,
          colors: ch.colors,
          voiceTone: validTone,
          referenceImageUrl: existingMatch?.referenceImageUrl,
          locked: true,
        };
      });

      updateActiveProject((p) => ({
        ...p,
        title: res.projectTitle || p.title,
        logline: res.logline || p.logline,
        worldBible: {
          ...res.world,
          locked: true,
        },
        characters: mappedChars,
      }));
      setNotice({
        kind: 'info',
        text: `Character & World Bible locked with ${mappedChars.length} consistent characters.`,
      });
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to generate Character & World Bible.',
      });
    } finally {
      setIsGeneratingBible(false);
    }
  };

  // Module 3: Generate Scene-by-Scene Storyboard
  const handleGenerateScenes = async () => {
    if (activeProject.storyConcept.trim().length < 3) {
      setNotice({ kind: 'error', text: 'Please enter a Story Concept first.' });
      return;
    }
    setNotice(null);
    setIsGeneratingScenes(true);
    try {
      const res = await generateCinemaScenes({
        storyConcept: activeProject.storyConcept,
        visualStyle: activeProject.visualStyle,
        aspectRatio: activeProject.aspectRatio,
        sceneCount: activeProject.sceneCount,
        world: activeProject.worldBible,
        characters: activeProject.characters,
      });

      const nextScenes: CinemaScene[] = res.scenes.map((sc, idx) => {
        return {
          id: `csc-${Date.now()}-${idx}`,
          sceneNumber: idx + 1,
          title: sc.title,
          durationSeconds: sc.durationSeconds || 6,
          cameraAngleMovement: sc.cameraAngleMovement,
          lightingMood: sc.lightingMood,
          dialogue: sc.dialogue,
          voiceDirectionPrompt: sc.voiceDirectionPrompt || '',
          sfxCue: sc.sfxCue,
          imagePrompt: sc.imagePrompt,
          assignedCharacterNames: sc.assignedCharacterNames || [],
          voiceTone: 'Auto',
        };
      });

      updateActiveProject((p) => ({
        ...p,
        scenes: nextScenes,
      }));
      setActiveTab('storyboard');
      setNotice({
        kind: 'info',
        text: `Generated ${nextScenes.length} storyboard scenes with prompt-driven voice directions and ambient SFX.`,
      });
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Could not generate storyboard scenes.',
      });
    } finally {
      setIsGeneratingScenes(false);
    }
  };

  // Regenerate Single Scene Text
  const handleRegenerateSceneText = async (scene: CinemaScene) => {
    setNotice(null);
    setRegenSceneId(scene.id);
    try {
      const res = await regenerateCinemaScene({
        storyConcept: activeProject.storyConcept,
        visualStyle: activeProject.visualStyle,
        aspectRatio: activeProject.aspectRatio,
        world: activeProject.worldBible,
        characters: activeProject.characters,
        scene: {
          sceneNumber: scene.sceneNumber,
          title: scene.title,
          cameraAngleMovement: scene.cameraAngleMovement,
          lightingMood: scene.lightingMood,
          dialogue: scene.dialogue,
          voiceDirectionPrompt: scene.voiceDirectionPrompt,
          sfxCue: scene.sfxCue,
          imagePrompt: scene.imagePrompt,
        },
      });

      updateScene(scene.id, (sc) => ({
        ...sc,
        title: res.scene.title || sc.title,
        durationSeconds: res.scene.durationSeconds || sc.durationSeconds,
        cameraAngleMovement: res.scene.cameraAngleMovement || sc.cameraAngleMovement,
        lightingMood: res.scene.lightingMood || sc.lightingMood,
        dialogue: res.scene.dialogue ?? sc.dialogue,
        voiceDirectionPrompt: res.scene.voiceDirectionPrompt ?? sc.voiceDirectionPrompt,
        sfxCue: res.scene.sfxCue ?? sc.sfxCue,
        imagePrompt: res.scene.imagePrompt || sc.imagePrompt,
        assignedCharacterNames: res.scene.assignedCharacterNames || sc.assignedCharacterNames,
      }));
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Could not regenerate scene text.',
      });
    } finally {
      setRegenSceneId(null);
    }
  };

  // Build consistency-locked prompt + character reference images for a scene
  const buildSceneFrameRequest = (scene: CinemaScene) => {
    const matchedChars = activeProject.characters.filter(
      (c) =>
        scene.assignedCharacterNames.some(
          (n) => n.trim().toLowerCase() === c.name.trim().toLowerCase()
        ) ||
        scene.imagePrompt.toLowerCase().includes(c.name.trim().toLowerCase())
    );
    const activeChars =
      matchedChars.length > 0 ? matchedChars : activeProject.characters.slice(0, 2);

    const refItems: Array<
      Pick<VideoReferenceItem, 'imageUrl' | 'role' | 'label' | 'description' | 'backgroundRemoved'>
    > = activeChars
      .filter((c) => Boolean(c.referenceImageUrl))
      .slice(0, 3)
      .map((c) => ({
        imageUrl: c.referenceImageUrl!,
        role: 'Character',
        label: c.name,
        description: `${c.face}; hair: ${c.hair}; outfit: ${c.outfit}; colors: ${c.colors}`,
      }));

    const consistencySuffix = activeChars
      .map((c) => `${c.name} (${c.face}, ${c.hair}, wearing ${c.outfit}, colors: ${c.colors})`)
      .join('; ');

    const fullPrompt = [
      scene.imagePrompt.trim(),
      `Camera: ${scene.cameraAngleMovement}. Lighting: ${scene.lightingMood}.`,
      activeProject.worldBible.settingDescription
        ? `World setting: ${activeProject.worldBible.settingDescription}`
        : '',
      consistencySuffix ? `Character consistency: ${consistencySuffix}` : '',
    ]
      .filter(Boolean)
      .join(' ');

    return { fullPrompt, refItems };
  };

  // Module 4A: Generate Frame
  const handleGenerateFrame = async (scene: CinemaScene): Promise<string | null> => {
    setNotice(null);
    setFrameBusyIds((prev) => ({ ...prev, [scene.id]: true }));
    try {
      const { fullPrompt, refItems } = buildSceneFrameRequest(scene);
      const res = await generateHfImage({
        prompt: fullPrompt,
        style: activeProject.visualStyle as AnimationStyle,
        aspectRatio: activeProject.aspectRatio,
        quality: 'high',
        imageDataUrl: refItems[0]?.imageUrl,
        referenceImages: refItems.length > 0 ? refItems : undefined,
      });

      updateScene(scene.id, (sc) => ({
        ...sc,
        frameImageUrl: res.imageDataUrl,
        frameModelLabel: res.modelLabel,
      }));
      return res.imageDataUrl;
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : `Could not render Scene ${scene.sceneNumber} frame.`,
      });
      return null;
    } finally {
      setFrameBusyIds((prev) => ({ ...prev, [scene.id]: false }));
    }
  };

  // Module 4B: Animate Scene (Veo/Video generation + smooth Ken Burns fallback)
  const handleAnimateScene = async (scene: CinemaScene) => {
    setNotice(null);
    setVideoBusyIds((prev) => ({ ...prev, [scene.id]: true }));
    try {
      let frameUrl = scene.frameImageUrl;
      if (!frameUrl) {
        frameUrl = (await handleGenerateFrame(scene)) || undefined;
      }

      const { fullPrompt, refItems } = buildSceneFrameRequest(scene);
      const res = await generateHfVideoClip(
        {
          prompt: fullPrompt,
          mode: frameUrl ? 'image-to-video' : 'text-to-video',
          imageDataUrl: frameUrl,
          animateExactFrame: Boolean(frameUrl),
          referenceImages: refItems.length > 0 ? refItems : undefined,
          style: activeProject.visualStyle as AnimationStyle,
          aspectRatio: activeProject.aspectRatio,
          cameraMotion: mapCameraTextToMotion(scene.cameraAngleMovement),
        },
        () => undefined
      );

      updateScene(scene.id, (sc) => ({
        ...sc,
        frameImageUrl: sc.frameImageUrl || res.imageDataUrl,
        videoUrl: res.videoUrl,
        videoIsFallbackMotion: res.spaceUsed === 'cinema-motion-wasm',
      }));
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : `Could not animate Scene ${scene.sceneNumber}.`,
      });
    } finally {
      setVideoBusyIds((prev) => ({ ...prev, [scene.id]: false }));
    }
  };

  // Module 4C: Generate Voice (Prompt-driven acting direction + expressive Gemini TTS)
  const handleGenerateVoice = async (scene: CinemaScene) => {
    const text = scene.dialogue.trim();
    if (text.length < 2) {
      setNotice({
        kind: 'error',
        text: `Add spoken dialogue or narration to Scene ${scene.sceneNumber} first.`,
      });
      return;
    }

    setNotice(null);
    setVoiceBusyIds((prev) => ({ ...prev, [scene.id]: true }));
    const preset =
      VOICE_TONE_PRESETS.find((t) => t.id === scene.voiceTone) ?? VOICE_TONE_PRESETS[0];
    const voiceDirection = (scene.voiceDirectionPrompt || '').trim();

    try {
      const res = await synthesizeVoiceover({
        text,
        voiceName: preset.voiceName,
        styleInstruction: preset.styleInstruction,
        voiceDirectionPrompt: voiceDirection,
        sceneMood: scene.lightingMood,
      });
      const audioDataUrl = `data:${res.mimeType || 'audio/wav'};base64,${res.audioBase64}`;
      const updatedScene: CinemaScene = { ...scene, voiceAudioUrl: audioDataUrl };
      updateScene(scene.id, (sc) => ({
        ...sc,
        voiceAudioUrl: audioDataUrl,
      }));
      playSceneVoiceUrl(updatedScene, audioDataUrl);
    } catch {
      // Graceful local browser TTS preview honoring voiceDirectionPrompt pacing/pitch + ambient SFX
      const inferred = inferBrowserTtsParamsFromDirection(
        voiceDirection || preset.styleInstruction,
        preset.rate,
        preset.pitch
      );
      const ambientCue = [scene.sfxCue, scene.lightingMood].filter(Boolean).join('. ');
      studioAmbientAudio.start(ambientCue, { volume: 0.14 });
      speakWithBrowserTts(text, {
        rate: inferred.rate,
        pitch: inferred.pitch,
        onEnd: () => studioAmbientAudio.stop(),
      });
      setNotice({
        kind: 'info',
        text: `Played Scene ${scene.sceneNumber} via browser voice + ambient SFX preview.`,
      });
    } finally {
      setVoiceBusyIds((prev) => ({ ...prev, [scene.id]: false }));
    }
  };

  const playSceneVoiceUrl = (scene: CinemaScene, audioUrl: string) => {
    if (playingAudioSceneId === scene.id && audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      studioAmbientAudio.stop();
      setPlayingAudioSceneId(null);
      return;
    }
    audioPlayerRef.current?.pause();
    studioAmbientAudio.stop();
    setPreviewingSfxSceneId(null);

    const audio = new Audio(audioUrl);
    audioPlayerRef.current = audio;
    setPlayingAudioSceneId(scene.id);

    const ambientCue = [scene.sfxCue, scene.lightingMood].filter(Boolean).join('. ');
    studioAmbientAudio.start(ambientCue, { volume: 0.14 });

    const cleanup = () => {
      setPlayingAudioSceneId(null);
      studioAmbientAudio.stop();
    };
    audio.onended = cleanup;
    audio.onerror = cleanup;
    void audio.play().catch(cleanup);
  };

  const handleToggleSfxPreview = (scene: CinemaScene) => {
    audioPlayerRef.current?.pause();
    setPlayingAudioSceneId(null);
    const cue = [scene.sfxCue, scene.lightingMood].filter(Boolean).join('. ');
    if (previewingSfxSceneId === scene.id) {
      studioAmbientAudio.stop();
      setPreviewingSfxSceneId(null);
      return;
    }
    setPreviewingSfxSceneId(scene.id);
    studioAmbientAudio.preview(cue, 5000, () => {
      setPreviewingSfxSceneId((curr) => (curr === scene.id ? null : curr));
    });
  };

  const handleGenerateAllFrames = async () => {
    if (activeProject.scenes.length === 0) return;
    setBatchProgress(`Rendering frames (0/${activeProject.scenes.length})...`);
    for (let i = 0; i < activeProject.scenes.length; i++) {
      setBatchProgress(`Rendering Scene ${i + 1} of ${activeProject.scenes.length}...`);
      await handleGenerateFrame(activeProject.scenes[i]);
    }
    setBatchProgress(null);
  };

  const handleGenerateAllVoices = async () => {
    const voiced = activeProject.scenes.filter((s) => s.dialogue.trim().length >= 2);
    if (voiced.length === 0) return;
    setBatchProgress(`Synthesizing voiceover (0/${voiced.length})...`);
    for (let i = 0; i < voiced.length; i++) {
      setBatchProgress(`Voicing Scene ${voiced[i].sceneNumber} (${i + 1}/${voiced.length})...`);
      await handleGenerateVoice(voiced[i]);
    }
    setBatchProgress(null);
  };

  const handleUploadCharacterRef = async (charId: string, file: File) => {
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 512);
      updateActiveProject((p) => ({
        ...p,
        characters: p.characters.map((c) =>
          c.id === charId ? { ...c, referenceImageUrl: dataUrl } : c
        ),
      }));
    } catch {
      setNotice({ kind: 'error', text: 'Could not process the selected reference image.' });
    }
  };

  const totalRuntimeSeconds = activeProject.scenes.reduce(
    (acc, s) => acc + Math.max(4, Number(s.durationSeconds) || 6),
    0
  );
  const framesReadyCount = activeProject.scenes.filter((s) => Boolean(s.frameImageUrl)).length;
  const videosReadyCount = activeProject.scenes.filter((s) => Boolean(s.videoUrl)).length;
  const voicesReadyCount = activeProject.scenes.filter((s) => Boolean(s.voiceAudioUrl)).length;

  const mediaAspectClass =
    activeProject.aspectRatio === '9:16'
      ? 'aspect-[9/16] max-h-[340px] mx-auto'
      : activeProject.aspectRatio === '1:1'
      ? 'aspect-square max-h-[320px] mx-auto'
      : 'aspect-video w-full';

  return (
    <div className="max-w-[1360px] mx-auto pb-8 sm:pb-44 space-y-6">
      {/* Top Studio Header */}
      <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/10 pb-5">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
            <span className="text-[#2DD4BF] font-medium">A.H.I Studio</span>
            <span aria-hidden="true">·</span>
            <span>Gemini AI Director</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{lastSavedAt}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-display font-bold tracking-tight text-[#F8FAFC] truncate">
            AI Cinema &amp; Animation Studio
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={activeProject.id}
            onChange={(e) => setActiveProjectId(e.target.value)}
            aria-label="Select saved cinema project"
            className="bg-[#0E131D] border border-white/15 focus:border-[#2DD4BF] rounded-xl px-3 py-2 text-xs font-medium text-[#F8FAFC] focus:outline-none max-w-[210px]"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id} className="bg-[#0B0F17]">
                {p.title || 'Untitled Project'}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleCreateNewProject}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-[#F8FAFC] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            <Plus className="w-3.5 h-3.5 text-[#2DD4BF]" />
            <span>New Project</span>
          </button>

          {projects.length > 1 && (
            <button
              type="button"
              onClick={handleDeleteCurrentProject}
              title="Delete active project"
              aria-label="Delete active project"
              className="p-2 rounded-xl bg-white/5 hover:bg-red-500/15 border border-white/10 hover:border-red-500/40 text-[#94A3B8] hover:text-red-300 cursor-pointer transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setExportModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-[#F8FAFC] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-[#2DD4BF]" />
            <span>Export Production Bible</span>
          </button>

          <button
            type="button"
            disabled={activeProject.scenes.length === 0}
            onClick={() => {
              setPlayerStartIdx(0);
              setPlayerOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2DD4BF] hover:bg-[#34D399] disabled:opacity-40 text-[#07090E] text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Play Full Movie</span>
          </button>
        </div>
      </header>

      {/* Segmented Workspace Tabs & Live Production Summary */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Cinema Studio workflow"
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#0D121C] border border-white/10"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'setup'}
            onClick={() => setActiveTab('setup')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'setup'
                ? 'bg-[#2DD4BF] text-[#07090E]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>1. Project &amp; Character Bible</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'storyboard'}
            onClick={() => setActiveTab('storyboard')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'storyboard'
                ? 'bg-[#2DD4BF] text-[#07090E]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>2. Storyboard &amp; Media ({activeProject.scenes.length})</span>
          </button>
        </div>

        <div className="text-xs text-[#94A3B8] flex flex-wrap items-center gap-2 tabular-nums">
          <span>{activeProject.visualStyle}</span>
          <span aria-hidden="true">·</span>
          <span>{activeProject.aspectRatio}</span>
          <span aria-hidden="true">·</span>
          <span>{activeProject.characters.length} Cast</span>
          <span aria-hidden="true">·</span>
          <span>{framesReadyCount}/{activeProject.scenes.length} Frames</span>
          <span aria-hidden="true">·</span>
          <span>{videosReadyCount}/{activeProject.scenes.length} Motion</span>
          <span aria-hidden="true">·</span>
          <span>{voicesReadyCount}/{activeProject.scenes.length} Voices</span>
        </div>
      </div>

      {notice && (
        <div
          role={notice.kind === 'error' ? 'alert' : 'status'}
          className={`rounded-xl border px-4 py-3 text-xs flex items-center justify-between gap-3 ${
            notice.kind === 'error'
              ? 'bg-red-950/40 border-red-500/40 text-red-200'
              : 'bg-[#0E1822] border-[#2DD4BF]/40 text-[#E2E8F0]'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-[#94A3B8] hover:text-white cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* TAB 1: Project & Style Controls + Character & World Bible */}
      {activeTab === 'setup' && (
        <div className="space-y-6">
          {/* MODULE 1: Project & Style Controls */}
          <section className="rounded-2xl bg-[#0D121C] border border-white/10 p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <h2 className="text-base font-display font-semibold text-[#F8FAFC]">
                  Project &amp; Style Controls
                </h2>
                <p className="text-xs text-[#94A3B8] mt-0.5">
                  Define your story concept, visual aesthetic, frame ratio, and scene count.
                </p>
              </div>
              <div className="w-full sm:w-64">
                <input
                  type="text"
                  value={activeProject.title}
                  onChange={(e) =>
                    updateActiveProject((p) => ({ ...p, title: e.target.value }))
                  }
                  placeholder="Project Title"
                  aria-label="Project Title"
                  className="w-full bg-[#07090E] border border-white/15 focus:border-[#2DD4BF] rounded-xl px-3.5 py-2 text-xs font-medium text-[#F8FAFC] focus:outline-none"
                />
              </div>
            </div>

            {/* Story Concept + Enhance Idea with Gemini */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="story-concept-input"
                  className="text-xs font-semibold text-[#F8FAFC]"
                >
                  Story Concept / Prompt
                </label>
                <button
                  type="button"
                  disabled={isEnhancingIdea}
                  onClick={() => void handleEnhanceIdea()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#2DD4BF]/15 hover:bg-[#2DD4BF]/25 border border-[#2DD4BF]/45 text-xs font-semibold text-[#2DD4BF] cursor-pointer transition-colors disabled:opacity-50"
                >
                  {isEnhancingIdea ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isEnhancingIdea ? 'Enhancing...' : 'Enhance Idea with Gemini'}
                  </span>
                </button>
              </div>

              <textarea
                id="story-concept-input"
                rows={3}
                value={activeProject.storyConcept}
                onChange={(e) =>
                  updateActiveProject((p) => ({ ...p, storyConcept: e.target.value }))
                }
                placeholder="Describe your film or animation premise, characters, conflict, and world mood..."
                className="w-full bg-[#07090E] border border-white/15 focus:border-[#2DD4BF] rounded-xl p-3.5 text-sm text-[#F8FAFC] placeholder-[#64748B] focus:outline-none leading-relaxed"
              />

              {activeProject.directorNote && (
                <p className="text-xs text-[#94A3B8]">
                  <span className="text-[#2DD4BF] font-medium">Director Note:</span>{' '}
                  {activeProject.directorNote}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <span className="text-[11px] text-[#64748B]">Quick concepts:</span>
                {STORY_CONCEPT_SAMPLES.map((sample, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() =>
                      updateActiveProject((p) => ({ ...p, storyConcept: sample }))
                    }
                    className="text-[11px] text-left px-2.5 py-1 rounded-lg bg-[#07090E] hover:border-[#2DD4BF]/50 border border-white/10 text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer transition-colors truncate max-w-[300px]"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>

            {/* Visual Style Selector */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#F8FAFC]">
                Visual Style
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {CINEMA_VISUAL_STYLES.map((st) => {
                  const selected = activeProject.visualStyle === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() =>
                        updateActiveProject((p) => ({ ...p, visualStyle: st.id }))
                      }
                      className={`text-left rounded-xl p-3 border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#2DD4BF]/12 border-[#2DD4BF] text-[#F8FAFC]'
                          : 'bg-[#07090E] border-white/10 hover:border-white/25 text-[#94A3B8]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#F8FAFC]">
                          {st.label}
                        </span>
                        {selected && <Check className="w-3.5 h-3.5 text-[#2DD4BF] shrink-0" />}
                      </div>
                      <p className="text-[11px] text-[#94A3B8] mt-1 line-clamp-2 leading-snug">
                        {st.cue}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Aspect Ratio & Scene Count */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-1">
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[#F8FAFC]">
                  Aspect Ratio
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {ASPECT_RATIO_OPTIONS.map((opt) => {
                    const selected = activeProject.aspectRatio === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          updateActiveProject((p) => ({ ...p, aspectRatio: opt.id }))
                        }
                        className={`px-3 py-2.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer text-center ${
                          selected
                            ? 'bg-[#2DD4BF] border-[#2DD4BF] text-[#07090E] font-bold'
                            : 'bg-[#07090E] border-white/10 hover:border-white/25 text-[#CBD5E1]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[#F8FAFC]">
                  Scene Count (3 to 6 Scenes)
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {SCENE_COUNT_OPTIONS.map((count) => {
                    const selected = activeProject.sceneCount === count;
                    return (
                      <button
                        key={count}
                        type="button"
                        onClick={() =>
                          updateActiveProject((p) => ({ ...p, sceneCount: count }))
                        }
                        className={`px-3 py-2.5 rounded-xl border text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#2DD4BF] border-[#2DD4BF] text-[#07090E] font-bold'
                            : 'bg-[#07090E] border-white/10 hover:border-white/25 text-[#CBD5E1]'
                        }`}
                      >
                        {count} Scenes
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          {/* MODULE 2: Character & World Bible (Consistency Engine) */}
          <section className="rounded-2xl bg-[#0D121C] border border-white/10 p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <h2 className="text-base font-display font-semibold text-[#F8FAFC]">
                  Character &amp; World Bible (Consistency Engine)
                </h2>
                <p className="text-xs text-[#94A3B8] mt-0.5">
                  Lock every character’s face, hair, outfit, colors, and reference portrait before generating scenes.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    updateActiveProject((p) => ({
                      ...p,
                      worldBible: { ...p.worldBible, locked: !p.worldBible.locked },
                    }))
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#07090E] border border-white/15 text-xs font-medium text-[#F8FAFC] cursor-pointer"
                >
                  {activeProject.worldBible.locked ? (
                    <Lock className="w-3.5 h-3.5 text-[#2DD4BF]" />
                  ) : (
                    <Unlock className="w-3.5 h-3.5 text-[#94A3B8]" />
                  )}
                  <span>{activeProject.worldBible.locked ? 'Bible Locked' : 'Unlocked'}</span>
                </button>

                <button
                  type="button"
                  disabled={isGeneratingBible}
                  onClick={() => void handleGenerateBible()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2DD4BF] hover:bg-[#34D399] disabled:opacity-50 text-[#07090E] text-xs font-bold cursor-pointer transition-colors"
                >
                  {isGeneratingBible ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isGeneratingBible
                      ? 'Building Bible...'
                      : 'Generate Character & World Bible'}
                  </span>
                </button>
              </div>
            </div>

            {/* Locked World & Setting Details */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pb-2 border-b border-white/10">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#CBD5E1]">
                  World / Setting Name
                </label>
                <input
                  type="text"
                  value={activeProject.worldBible.worldName}
                  onChange={(e) =>
                    updateActiveProject((p) => ({
                      ...p,
                      worldBible: { ...p.worldBible, worldName: e.target.value },
                    }))
                  }
                  placeholder="e.g. Clockwork Harbor"
                  className="w-full bg-[#07090E] border border-white/15 focus:border-[#2DD4BF] rounded-xl px-3 py-2 text-xs text-[#F8FAFC] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#CBD5E1]">
                  Time &amp; Atmospheric Mood
                </label>
                <input
                  type="text"
                  value={activeProject.worldBible.timeAndAtmosphere}
                  onChange={(e) =>
                    updateActiveProject((p) => ({
                      ...p,
                      worldBible: { ...p.worldBible, timeAndAtmosphere: e.target.value },
                    }))
                  }
                  placeholder="e.g. Twilight cobalt mist with warm amber lantern glow"
                  className="w-full bg-[#07090E] border border-white/15 focus:border-[#2DD4BF] rounded-xl px-3 py-2 text-xs text-[#F8FAFC] focus:outline-none"
                />
              </div>

              <div className="md:col-span-2 space-y-1.5">
                <label className="block text-xs font-medium text-[#CBD5E1]">
                  World Setting Details &amp; Continuity Rules
                </label>
                <textarea
                  rows={2}
                  value={activeProject.worldBible.settingDescription}
                  onChange={(e) =>
                    updateActiveProject((p) => ({
                      ...p,
                      worldBible: { ...p.worldBible, settingDescription: e.target.value },
                    }))
                  }
                  placeholder="Architecture, foliage, textures, props, and recurring atmosphere..."
                  className="w-full bg-[#07090E] border border-white/15 focus:border-[#2DD4BF] rounded-xl p-3 text-xs text-[#F8FAFC] focus:outline-none"
                />
              </div>
            </div>

            {/* Cast / Character Bible Cards */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-[#F8FAFC]">
                  Locked Cast Profiles ({activeProject.characters.length})
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    updateActiveProject((p) => ({
                      ...p,
                      characters: [
                        ...p.characters,
                        {
                          id: `cchar-${Date.now()}`,
                          name: `Character ${p.characters.length + 1}`,
                          role: 'Supporting',
                          face: 'Expressive features, clear eye color',
                          hair: 'Distinctive silhouette and color',
                          outfit: 'Signature wardrobe and props',
                          colors: 'Primary & accent colors',
                          voiceTone: 'Narrator',
                          locked: true,
                        },
                      ],
                    }))
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-[#F8FAFC] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-[#2DD4BF]" />
                  <span>Add Character</span>
                </button>
              </div>

              {activeProject.characters.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 bg-[#07090E]/60 p-6 text-center space-y-2">
                  <p className="text-xs text-[#94A3B8]">
                    No character sheets yet. Generate your Character &amp; World Bible above or add a character manually.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {activeProject.characters.map((char) => (
                    <div
                      key={char.id}
                      className="rounded-xl border border-white/10 bg-[#080B12] p-4 space-y-3"
                    >
                      <div className="flex items-start gap-3">
                        {/* Reference Portrait + Upload */}
                        <div className="space-y-1.5 shrink-0">
                          {char.referenceImageUrl ? (
                            <img
                              src={char.referenceImageUrl}
                              alt={char.name}
                              referrerPolicy="no-referrer"
                              className="w-20 h-20 rounded-xl object-cover border border-[#2DD4BF]/45"
                            />
                          ) : (
                            <div className="w-20 h-20 rounded-xl bg-[#101622] border border-white/10 flex items-center justify-center font-display font-bold text-lg text-[#2DD4BF]">
                              {(char.name[0] || 'C').toUpperCase()}
                            </div>
                          )}

                          <label className="flex items-center justify-center gap-1 px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-[#CBD5E1] cursor-pointer">
                            <Upload className="w-3 h-3 text-[#2DD4BF]" />
                            <span>Ref Image</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) void handleUploadCharacterRef(char.id, file);
                                e.target.value = '';
                              }}
                            />
                          </label>
                        </div>

                        <div className="flex-1 min-w-0 space-y-2">
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={char.name}
                              onChange={(e) =>
                                updateActiveProject((p) => ({
                                  ...p,
                                  characters: p.characters.map((c) =>
                                    c.id === char.id ? { ...c, name: e.target.value } : c
                                  ),
                                }))
                              }
                              aria-label="Character Name"
                              className="flex-1 min-w-0 bg-[#0D121C] border border-white/10 focus:border-[#2DD4BF] rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#F8FAFC] focus:outline-none"
                            />
                            <input
                              type="text"
                              value={char.role}
                              onChange={(e) =>
                                updateActiveProject((p) => ({
                                  ...p,
                                  characters: p.characters.map((c) =>
                                    c.id === char.id ? { ...c, role: e.target.value } : c
                                  ),
                                }))
                              }
                              aria-label="Character Role"
                              className="w-32 bg-[#0D121C] border border-white/10 focus:border-[#2DD4BF] rounded-lg px-2.5 py-1.5 text-xs text-[#94A3B8] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateActiveProject((p) => ({
                                  ...p,
                                  characters: p.characters.filter((c) => c.id !== char.id),
                                }))
                              }
                              aria-label={`Remove ${char.name}`}
                              className="p-1.5 rounded-lg text-[#64748B] hover:text-red-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-xs">
                            <input
                              type="text"
                              value={char.face}
                              onChange={(e) =>
                                updateActiveProject((p) => ({
                                  ...p,
                                  characters: p.characters.map((c) =>
                                    c.id === char.id ? { ...c, face: e.target.value } : c
                                  ),
                                }))
                              }
                              placeholder="Face details"
                              aria-label="Face appearance"
                              className="bg-[#0D121C] border border-white/10 focus:border-[#2DD4BF] rounded-lg px-2.5 py-1.5 text-[11px] text-[#E2E8F0] focus:outline-none"
                            />
                            <input
                              type="text"
                              value={char.hair}
                              onChange={(e) =>
                                updateActiveProject((p) => ({
                                  ...p,
                                  characters: p.characters.map((c) =>
                                    c.id === char.id ? { ...c, hair: e.target.value } : c
                                  ),
                                }))
                              }
                              placeholder="Hair details"
                              aria-label="Hair appearance"
                              className="bg-[#0D121C] border border-white/10 focus:border-[#2DD4BF] rounded-lg px-2.5 py-1.5 text-[11px] text-[#E2E8F0] focus:outline-none"
                            />
                            <input
                              type="text"
                              value={char.outfit}
                              onChange={(e) =>
                                updateActiveProject((p) => ({
                                  ...p,
                                  characters: p.characters.map((c) =>
                                    c.id === char.id ? { ...c, outfit: e.target.value } : c
                                  ),
                                }))
                              }
                              placeholder="Outfit & props"
                              aria-label="Outfit description"
                              className="bg-[#0D121C] border border-white/10 focus:border-[#2DD4BF] rounded-lg px-2.5 py-1.5 text-[11px] text-[#E2E8F0] focus:outline-none"
                            />
                            <input
                              type="text"
                              value={char.colors}
                              onChange={(e) =>
                                updateActiveProject((p) => ({
                                  ...p,
                                  characters: p.characters.map((c) =>
                                    c.id === char.id ? { ...c, colors: e.target.value } : c
                                  ),
                                }))
                              }
                              placeholder="Signature colors"
                              aria-label="Character colors"
                              className="bg-[#0D121C] border border-white/10 focus:border-[#2DD4BF] rounded-lg px-2.5 py-1.5 text-[11px] text-[#E2E8F0] focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
              <span className="text-xs text-[#94A3B8]">
                Gemini locks all Character &amp; World Bible details into every scene prompt.
              </span>

              <button
                type="button"
                disabled={isGeneratingScenes}
                onClick={() => void handleGenerateScenes()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2DD4BF] hover:bg-[#34D399] disabled:opacity-50 text-[#07090E] text-xs font-bold cursor-pointer transition-colors"
              >
                {isGeneratingScenes ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Clapperboard className="w-4 h-4" />
                )}
                <span>
                  {isGeneratingScenes
                    ? `Directing ${activeProject.sceneCount} Scenes...`
                    : `Generate ${activeProject.sceneCount}-Scene Storyboard`}
                </span>
              </button>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: Scene-by-Scene Storyboard, Prompt Editor & Multi-Modal Media */}
      {activeTab === 'storyboard' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#0D121C] border border-white/10 p-4">
            <div>
              <h2 className="text-base font-display font-semibold text-[#F8FAFC]">
                Scene-by-Scene Storyboard &amp; Media Studio
              </h2>
              <p className="text-xs text-[#94A3B8]">
                {batchProgress ||
                  'Edit prompts, regenerate scene text, render visual frames, animate into motion clips, and synthesize voiceovers.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={Boolean(batchProgress) || activeProject.scenes.length === 0}
                onClick={() => void handleGenerateAllFrames()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-45 border border-white/10 text-xs font-medium text-[#F8FAFC] cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5 text-[#2DD4BF]" />
                <span>Generate All Frames</span>
              </button>

              <button
                type="button"
                disabled={Boolean(batchProgress) || activeProject.scenes.length === 0}
                onClick={() => void handleGenerateAllVoices()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-45 border border-white/10 text-xs font-medium text-[#F8FAFC] cursor-pointer"
              >
                <Mic className="w-3.5 h-3.5 text-[#2DD4BF]" />
                <span>Generate All Voices</span>
              </button>

              <button
                type="button"
                disabled={isGeneratingScenes}
                onClick={() => void handleGenerateScenes()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2DD4BF] hover:bg-[#34D399] disabled:opacity-45 text-[#07090E] text-xs font-bold cursor-pointer"
              >
                {isGeneratingScenes ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>Regenerate Storyboard</span>
              </button>
            </div>
          </div>

          {activeProject.scenes.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-[#0D121C] p-10 text-center space-y-3">
              <p className="text-sm text-[#CBD5E1]">
                No scenes generated for this project yet.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('setup')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2DD4BF] text-[#07090E] text-xs font-bold cursor-pointer"
              >
                Open Project &amp; Character Bible
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {activeProject.scenes.map((scene) => {
                const isPromptOpen = Boolean(editingPromptIds[scene.id]);
                const isFrameBusy = Boolean(frameBusyIds[scene.id]);
                const isVideoBusy = Boolean(videoBusyIds[scene.id]);
                const isVoiceBusy = Boolean(voiceBusyIds[scene.id]);
                const isTextBusy = regenSceneId === scene.id;

                return (
                  <article
                    key={scene.id}
                    ref={(el) => {
                      sceneCardRefs.current[scene.id] = el as HTMLDivElement | null;
                    }}
                    className={`rounded-2xl bg-[#0D121C] border p-5 space-y-4 transition-colors ${
                      focusedSceneId === scene.id
                        ? 'border-[#2DD4BF]'
                        : 'border-white/10'
                    }`}
                  >
                    {/* Card Header: Unboxed Metadata + Actions */}
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="text-xs text-[#94A3B8] flex flex-wrap items-center gap-1.5 tabular-nums">
                          <span className="font-mono font-semibold text-[#2DD4BF]">
                            Scene {String(scene.sceneNumber).padStart(2, '0')}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{scene.durationSeconds}s</span>
                          {scene.frameImageUrl && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#CBD5E1]">Frame Ready</span>
                            </>
                          )}
                          {scene.videoUrl && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#34D399]">
                                {scene.videoIsFallbackMotion ? 'Ken Burns Motion' : 'AI Video'}
                              </span>
                            </>
                          )}
                          {scene.voiceAudioUrl && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#2DD4BF]">Voice Ready</span>
                            </>
                          )}
                        </div>

                        <input
                          type="text"
                          value={scene.title}
                          onChange={(e) =>
                            updateScene(scene.id, (sc) => ({ ...sc, title: e.target.value }))
                          }
                          aria-label={`Scene ${scene.sceneNumber} title`}
                          className="w-full bg-transparent text-base font-display font-semibold text-[#F8FAFC] border-b border-transparent focus:border-[#2DD4BF] focus:outline-none pb-0.5"
                        />
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isTextBusy}
                          onClick={() => void handleRegenerateSceneText(scene)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-medium text-[#CBD5E1] hover:text-[#F8FAFC] cursor-pointer disabled:opacity-50"
                        >
                          {isTextBusy ? (
                            <Loader2 className="w-3 h-3 animate-spin text-[#2DD4BF]" />
                          ) : (
                            <RefreshCw className="w-3 h-3 text-[#2DD4BF]" />
                          )}
                          <span>Regenerate Text</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setEditingPromptIds((prev) => ({
                              ...prev,
                              [scene.id]: !prev[scene.id],
                            }))
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                            isPromptOpen
                              ? 'bg-[#2DD4BF]/15 border-[#2DD4BF]/50 text-[#2DD4BF]'
                              : 'bg-white/5 hover:bg-white/10 border-white/10 text-[#CBD5E1]'
                          }`}
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Edit Prompt</span>
                        </button>
                      </div>
                    </div>

                    {/* Visual Viewport */}
                    <div
                      className={`relative ${mediaAspectClass} rounded-xl overflow-hidden bg-[#07090E] border border-white/10`}
                    >
                      {scene.videoUrl ? (
                        <video
                          key={scene.videoUrl}
                          src={scene.videoUrl}
                          controls
                          loop
                          playsInline
                          className="w-full h-full object-cover"
                        />
                      ) : scene.frameImageUrl ? (
                        <img
                          src={scene.frameImageUrl}
                          alt={`Scene ${scene.sceneNumber}: ${scene.title}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center space-y-2">
                          <Film className="w-6 h-6 text-[#64748B]" />
                          <div className="text-xs font-medium text-[#CBD5E1]">
                            {scene.cameraAngleMovement}
                          </div>
                          <p className="text-[11px] text-[#64748B] max-w-xs line-clamp-2">
                            {scene.lightingMood}
                          </p>
                        </div>
                      )}

                      {(isFrameBusy || isVideoBusy) && (
                        <div className="absolute inset-0 bg-black/75 backdrop-blur-sm flex flex-col items-center justify-center gap-2 text-xs text-[#F8FAFC]">
                          <Loader2 className="w-6 h-6 animate-spin text-[#2DD4BF]" />
                          <span>
                            {isVideoBusy
                              ? 'Animating motion sequence...'
                              : 'Rendering visual frame...'}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Camera, Lighting, Dialogue, SFX */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="space-y-1">
                        <label className="block text-[11px] text-[#94A3B8]">
                          Camera Angle &amp; Movement
                        </label>
                        <input
                          type="text"
                          value={scene.cameraAngleMovement}
                          onChange={(e) =>
                            updateScene(scene.id, (sc) => ({
                              ...sc,
                              cameraAngleMovement: e.target.value,
                            }))
                          }
                          className="w-full bg-[#07090E] border border-white/10 focus:border-[#2DD4BF] rounded-lg px-2.5 py-1.5 text-xs text-[#F8FAFC] focus:outline-none"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="block text-[11px] text-[#94A3B8]">
                          Lighting Mood
                        </label>
                        <input
                          type="text"
                          value={scene.lightingMood}
                          onChange={(e) =>
                            updateScene(scene.id, (sc) => ({
                              ...sc,
                              lightingMood: e.target.value,
                            }))
                          }
                          className="w-full bg-[#07090E] border border-white/10 focus:border-[#2DD4BF] rounded-lg px-2.5 py-1.5 text-xs text-[#F8FAFC] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] text-[#94A3B8]">
                        Spoken Dialogue / Narration
                      </label>
                      <textarea
                        rows={2}
                        value={scene.dialogue}
                        onChange={(e) =>
                          updateScene(scene.id, (sc) => ({ ...sc, dialogue: e.target.value }))
                        }
                        className="w-full bg-[#07090E] border border-white/10 focus:border-[#2DD4BF] rounded-lg p-2.5 text-xs text-[#F8FAFC] focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor={`voice-dir-${scene.id}`}
                        className="flex items-center justify-between gap-2 text-[11px] text-[#94A3B8]"
                      >
                        <span>Voice &amp; Mood Prompt (Acting Direction)</span>
                        <span className="text-[10px] text-[#64748B]">Drives Gemini tone &amp; pacing</span>
                      </label>
                      <input
                        id={`voice-dir-${scene.id}`}
                        type="text"
                        value={scene.voiceDirectionPrompt ?? ''}
                        onChange={(e) =>
                          updateScene(scene.id, (sc) => ({
                            ...sc,
                            voiceDirectionPrompt: e.target.value,
                          }))
                        }
                        placeholder="e.g. Speak softly with a nervous, breathless pace as if hiding — or Sound like an old wise wizard"
                        className="w-full bg-[#07090E] border border-white/10 focus:border-[#2DD4BF] rounded-lg px-2.5 py-1.5 text-xs text-[#F8FAFC] placeholder-[#64748B] focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor={`sfx-cue-${scene.id}`}
                          className="text-[11px] text-[#94A3B8]"
                        >
                          Sound Effects (SFX) Cue
                        </label>
                        <span className="text-[10px] text-[#64748B] truncate">
                          Synth:{' '}
                          {describeMatchedAmbientLayers(
                            [scene.sfxCue, scene.lightingMood].filter(Boolean).join('. ')
                          ).join(' · ')}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          id={`sfx-cue-${scene.id}`}
                          type="text"
                          value={scene.sfxCue}
                          onChange={(e) =>
                            updateScene(scene.id, (sc) => ({ ...sc, sfxCue: e.target.value }))
                          }
                          placeholder="e.g. Steady rain pattering on glass, distant thunder, footsteps"
                          className="flex-1 bg-[#07090E] border border-white/10 focus:border-[#2DD4BF] rounded-lg px-2.5 py-1.5 text-xs text-[#CBD5E1] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleToggleSfxPreview(scene)}
                          title="Preview prompt-matched Web Audio ambient soundscape"
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer shrink-0 transition-colors ${
                            previewingSfxSceneId === scene.id
                              ? 'bg-[#2DD4BF]/15 border-[#2DD4BF]/45 text-[#2DD4BF]'
                              : 'bg-white/5 hover:bg-white/10 border-white/10 text-[#CBD5E1]'
                          }`}
                        >
                          {previewingSfxSceneId === scene.id ? (
                            <Pause className="w-3 h-3" />
                          ) : (
                            <Volume2 className="w-3 h-3 text-[#2DD4BF]" />
                          )}
                          <span>{previewingSfxSceneId === scene.id ? 'Stop SFX' : 'Test SFX'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Image Prompt Display / Editor */}
                    <div className="space-y-1">
                      <div className="text-[11px] text-[#94A3B8]">Image Prompt</div>
                      {isPromptOpen ? (
                        <textarea
                          rows={3}
                          value={scene.imagePrompt}
                          onChange={(e) =>
                            updateScene(scene.id, (sc) => ({
                              ...sc,
                              imagePrompt: e.target.value,
                            }))
                          }
                          className="w-full bg-[#07090E] border border-[#2DD4BF]/50 rounded-lg p-2.5 text-xs text-[#F8FAFC] focus:outline-none"
                        />
                      ) : (
                        <p className="text-xs text-[#94A3B8] bg-[#07090E] border border-white/5 rounded-lg p-2.5 line-clamp-2 leading-relaxed">
                          {scene.imagePrompt}
                        </p>
                      )}
                    </div>

                    {/* Multi-Modal Media Generation Controls */}
                    <div className="pt-2 border-t border-white/10 space-y-2.5">
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={isFrameBusy}
                          onClick={() => void handleGenerateFrame(scene)}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#2DD4BF] hover:bg-[#34D399] disabled:opacity-50 text-[#07090E] text-xs font-bold cursor-pointer transition-colors"
                        >
                          {isFrameBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <ImageIcon className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {scene.frameImageUrl ? 'Regenerate Frame' : 'Generate Frame'}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={isVideoBusy || isFrameBusy}
                          onClick={() => void handleAnimateScene(scene)}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-50 border border-white/15 hover:border-[#2DD4BF]/50 text-[#F8FAFC] text-xs font-semibold cursor-pointer transition-colors"
                        >
                          {isVideoBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2DD4BF]" />
                          ) : (
                            <Video className="w-3.5 h-3.5 text-[#2DD4BF]" />
                          )}
                          <span>{scene.videoUrl ? 'Re-Animate Scene' : 'Animate Scene'}</span>
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={scene.voiceTone}
                          onChange={(e) =>
                            updateScene(scene.id, (sc) => ({
                              ...sc,
                              voiceTone: e.target.value as CinemaVoiceTone,
                            }))
                          }
                          aria-label={`Voice timbre for Scene ${scene.sceneNumber}`}
                          className="bg-[#07090E] border border-white/15 rounded-lg px-2.5 py-2 text-xs text-[#F8FAFC] focus:outline-none focus:border-[#2DD4BF]"
                        >
                          {VOICE_TONE_PRESETS.map((tone) => (
                            <option key={tone.id} value={tone.id} className="bg-[#0B0F17]">
                              {tone.id === 'Auto' ? 'Voice: Auto (Prompt)' : `Voice: ${tone.label}`}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          disabled={isVoiceBusy || !scene.dialogue.trim()}
                          onClick={() => void handleGenerateVoice(scene)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-45 border border-white/10 text-xs font-medium text-[#F8FAFC] cursor-pointer"
                        >
                          {isVoiceBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2DD4BF]" />
                          ) : (
                            <Mic className="w-3.5 h-3.5 text-[#2DD4BF]" />
                          )}
                          <span>
                            {scene.voiceAudioUrl ? 'Regenerate Voice' : 'Generate Voice'}
                          </span>
                        </button>

                        {scene.voiceAudioUrl && (
                          <button
                            type="button"
                            onClick={() => playSceneVoiceUrl(scene, scene.voiceAudioUrl!)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#2DD4BF]/15 border border-[#2DD4BF]/45 text-xs font-semibold text-[#2DD4BF] cursor-pointer"
                          >
                            {playingAudioSceneId === scene.id ? (
                              <Pause className="w-3.5 h-3.5" />
                            ) : (
                              <Volume2 className="w-3.5 h-3.5" />
                            )}
                            <span>{playingAudioSceneId === scene.id ? 'Pause' : 'Play'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MODULE 5: Bottom Cinema Timeline Track */}
      {activeProject.scenes.length > 0 && (
        <section
          aria-label="Cinema timeline track"
          className={`sm:fixed bottom-3 right-3 sm:right-6 z-30 rounded-2xl bg-[#0B0F17]/95 backdrop-blur-2xl border border-white/15 shadow-[0_-8px_36px_rgba(0,0,0,0.65)] px-4 py-3 space-y-2.5 transition-[left] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            sidebarExpanded ? 'sm:left-[96px] md:left-[284px]' : 'sm:left-[96px]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              <Clapperboard className="w-3.5 h-3.5 text-[#2DD4BF]" />
              <span className="font-display font-semibold text-[#F8FAFC]">
                Cinema Timeline
              </span>
              <span className="text-[#94A3B8] tabular-nums">
                {activeProject.scenes.length} Scenes · {totalRuntimeSeconds}s Total
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setPlayerStartIdx(0);
                setPlayerOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#2DD4BF] hover:bg-[#34D399] text-[#07090E] text-xs font-bold cursor-pointer transition-colors"
            >
              <Play className="w-3 h-3" />
              <span>Play Full Movie</span>
            </button>
          </div>

          <div className="flex items-stretch gap-2 overflow-x-auto pb-0.5">
            {activeProject.scenes.map((sc, idx) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => {
                  setFocusedSceneId(sc.id);
                  setActiveTab('storyboard');
                  window.setTimeout(() => {
                    sceneCardRefs.current[sc.id]?.scrollIntoView({
                      behavior: 'smooth',
                      block: 'center',
                    });
                  }, 60);
                }}
                onDoubleClick={() => {
                  setPlayerStartIdx(idx);
                  setPlayerOpen(true);
                }}
                className={`min-w-[155px] flex-1 flex items-center gap-2.5 rounded-xl p-2 border text-left transition-colors cursor-pointer ${
                  focusedSceneId === sc.id
                    ? 'bg-[#2DD4BF]/12 border-[#2DD4BF]'
                    : 'bg-[#07090E] border-white/10 hover:border-white/25'
                }`}
              >
                {sc.frameImageUrl ? (
                  <img
                    src={sc.frameImageUrl}
                    alt={`Scene ${sc.sceneNumber}`}
                    referrerPolicy="no-referrer"
                    className="w-11 h-8 rounded-md object-cover border border-white/10 shrink-0"
                  />
                ) : (
                  <div className="w-11 h-8 rounded-md bg-[#111723] border border-white/10 flex items-center justify-center text-[10px] font-mono text-[#64748B] shrink-0 tabular-nums">
                    {String(sc.sceneNumber).padStart(2, '0')}
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-medium text-[#F8FAFC] truncate">
                    {sc.title}
                  </div>
                  <div className="text-[10px] text-[#94A3B8] tabular-nums truncate">
                    {sc.durationSeconds}s · {sc.videoUrl ? 'Motion' : sc.frameImageUrl ? 'Frame' : 'Script'}
                    {sc.voiceAudioUrl ? ' · Voice' : ''}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      <CinemaMoviePlayerModal
        isOpen={playerOpen}
        project={activeProject}
        initialSceneIndex={playerStartIdx}
        onClose={() => setPlayerOpen(false)}
      />

      <ProductionBibleExportModal
        isOpen={exportModalOpen}
        project={activeProject}
        onClose={() => setExportModalOpen(false)}
      />
    </div>
  );
}
