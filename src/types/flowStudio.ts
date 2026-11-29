export type EngineMode = 'local' | 'companion';

export type GenerationMode = 'ingredients' | 'frames' | 'text';

export type IngredientTag = 'Character' | 'Product / Prop' | 'Environment / Plate';

export type CameraPreset =
  | 'walk-stride'
  | 'lip-sync'
  | 'dolly-in'
  | 'orbit-arc'
  | 'tracking-pan'
  | 'whip-zoom'
  | 'parallax-depth'
  | 'static-tripod';

export type FlowAspectRatio = '16:9' | '9:16' | '1:1';

export type ClipDuration = 4 | 6 | 8 | 10;

export type ClipFps = 24 | 30;

export type TextAtmosphere =
  | 'golden-hour'
  | 'neon-rain'
  | 'studio-rim'
  | 'enchanted-woods'
  | 'ocean-dusk'
  | 'deep-space';

export interface IngredientItem {
  id: string;
  name: string;
  dataUrl: string;
  tag: IngredientTag;
  active: boolean;
  width: number;
  height: number;
  createdAt: number;
}

export interface SpeechVoiceSettings {
  enabled: boolean;
  dialogueText: string;
  voiceURI: string;
  pitch: number;
  rate: number;
}

export interface ExpandedPromptBlocks {
  shotCamera: string;
  subjectIngredients: string;
  actionMotion: string;
  environmentLighting: string;
  nativeAudioDialogue: string;
  formattedText: string;
}

export interface FlowShot {
  id: string;
  title: string;
  mode: GenerationMode;
  prompt: string;
  atmosphere: TextAtmosphere;
  expandedPrompt: ExpandedPromptBlocks | null;
  cameraPreset: CameraPreset;
  aspectRatio: FlowAspectRatio;
  duration: ClipDuration;
  holdDuration: number;
  fps: ClipFps;
  seed: number;
  seedLocked: boolean;
  activeIngredientIds: string[];
  startFrameUrl: string;
  endFrameUrl: string;
  speech: SpeechVoiceSettings;
  renderedVideoKey?: string;
  renderedMimeType?: string;
  thumbnailDataUrl?: string;
  createdAt: number;
  updatedAt: number;
}

export interface FlowProject {
  id: string;
  name: string;
  engineMode: EngineMode;
  companionModel: 'veo-3.1' | 'omni-flash-1.2';
  companionWebhookUrl: string;
  dailyCreditsUsed: number;
  dailyCreditsDate: string;
  ingredients: IngredientItem[];
  timeline: FlowShot[];
  activeShotId: string;
  createdAt: number;
  updatedAt: number;
}

export interface PinSecurityState {
  enabled: boolean;
  salt: string;
  hash: string;
}

export interface StoredVideoRecord {
  key: string;
  blob: Blob;
  mimeType: string;
  sizeBytes: number;
  createdAt: number;
}

export interface FlowProjectBackup {
  schema: 'flow-cinema-studio-v1';
  exportedAt: string;
  project: FlowProject;
}
