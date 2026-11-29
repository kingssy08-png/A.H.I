import type { AnimationStyle, GeminiVoiceName } from './studio';

export type CinemaVisualStyle =
  | '3D Pixar Animation'
  | 'Studio Ghibli Anime'
  | 'Photorealistic Cinema'
  | 'Cyberpunk'
  | 'Claymation'
  | 'Comic Noir'
  | 'Warm Storybook 3D'
  | 'Enchanted Storybook';

export type CinemaAspectRatio = '16:9' | '9:16' | '1:1';

export type CinemaVoiceTone =
  | 'Auto'
  | 'Narrator'
  | 'Dramatic'
  | 'Cheerful'
  | 'Gentle Elder'
  | 'Heroic';

export const VOICE_TONE_PRESETS: Array<{
  id: CinemaVoiceTone;
  label: string;
  voiceName: GeminiVoiceName | 'Auto';
  styleInstruction: string;
  rate: number;
  pitch: number;
}> = [
  {
    id: 'Auto',
    label: 'Auto (From Prompt)',
    voiceName: 'Auto',
    styleInstruction: '',
    rate: 1.0,
    pitch: 1.0,
  },
  {
    id: 'Narrator',
    label: 'Narrator',
    voiceName: 'Kore',
    styleInstruction: 'Clear, warm, cinematic storyteller narration with steady pacing',
    rate: 1.0,
    pitch: 1.0,
  },
  {
    id: 'Dramatic',
    label: 'Dramatic',
    voiceName: 'Charon',
    styleInstruction: 'Deep, intense, dramatic theatrical cinema delivery with gravitas',
    rate: 0.94,
    pitch: 0.9,
  },
  {
    id: 'Cheerful',
    label: 'Cheerful',
    voiceName: 'Puck',
    styleInstruction: 'Bright, upbeat, cheerful expressive animated energy',
    rate: 1.06,
    pitch: 1.12,
  },
  {
    id: 'Gentle Elder',
    label: 'Gentle Elder',
    voiceName: 'Zephyr',
    styleInstruction: 'Soft, wise, soothing gentle elder storybook voice',
    rate: 0.92,
    pitch: 0.96,
  },
  {
    id: 'Heroic',
    label: 'Heroic',
    voiceName: 'Fenrir',
    styleInstruction: 'Bold, confident, resonant heroic protagonist delivery',
    rate: 1.02,
    pitch: 0.95,
  },
];

export const CINEMA_VISUAL_STYLES: Array<{
  id: CinemaVisualStyle;
  label: string;
  cue: string;
}> = [
  {
    id: '3D Pixar Animation',
    label: '3D Pixar Animation',
    cue: 'Sculpted characters, subsurface skin, tactile fabrics & theatrical global illumination',
  },
  {
    id: 'Studio Ghibli Anime',
    label: 'Studio Ghibli Anime',
    cue: 'Hand-painted watercolor skies, nostalgic sunlight & serene cel-shaded depth',
  },
  {
    id: 'Photorealistic Cinema',
    label: 'Photorealistic Cinema',
    cue: '35mm anamorphic live-action lens, volumetric atmosphere & natural film grain',
  },
  {
    id: 'Cyberpunk',
    label: 'Cyberpunk',
    cue: 'Neon rain-slicked streets, electric cyan/amber contrast & futuristic techwear',
  },
  {
    id: 'Claymation',
    label: 'Claymation',
    cue: 'Handcrafted plasticine stop-motion miniatures with warm tilt-shift spotlighting',
  },
  {
    id: 'Comic Noir',
    label: 'Comic Noir',
    cue: 'Graphic-novel chiaroscuro ink shadows, crisp cross-hatching & selective accents',
  },
  {
    id: 'Warm Storybook 3D',
    label: 'Warm Storybook 3D',
    cue: 'Soft 35mm Pro-Mist bloom, sunlit pastel clay & cozy storybook atmosphere',
  },
  {
    id: 'Enchanted Storybook',
    label: 'Enchanted Storybook',
    cue: 'Golden woodland sunbeams, glowing fireflies & lush botanical foregrounds',
  },
];

export interface CinemaCharacterBibleEntry {
  id: string;
  name: string;
  role: string;
  face: string;
  hair: string;
  outfit: string;
  colors: string;
  voiceTone: CinemaVoiceTone;
  referenceImageUrl?: string;
  locked: boolean;
}

export interface CinemaWorldBible {
  worldName: string;
  settingDescription: string;
  timeAndAtmosphere: string;
  colorPalette: string[];
  consistencyRules: string;
  locked: boolean;
}

export interface CinemaScene {
  id: string;
  sceneNumber: number;
  title: string;
  durationSeconds: number;
  cameraAngleMovement: string;
  lightingMood: string;
  dialogue: string;
  voiceDirectionPrompt?: string;
  sfxCue: string;
  imagePrompt: string;
  assignedCharacterNames: string[];
  frameImageUrl?: string;
  frameModelLabel?: string;
  videoUrl?: string;
  videoIsFallbackMotion?: boolean;
  voiceTone: CinemaVoiceTone;
  voiceAudioUrl?: string;
}

export interface CinemaProject {
  id: string;
  title: string;
  logline: string;
  directorNote?: string;
  storyConcept: string;
  visualStyle: AnimationStyle;
  aspectRatio: CinemaAspectRatio;
  sceneCount: 3 | 4 | 5 | 6;
  worldBible: CinemaWorldBible;
  characters: CinemaCharacterBibleEntry[];
  scenes: CinemaScene[];
  createdAt: string;
  updatedAt: string;
}
