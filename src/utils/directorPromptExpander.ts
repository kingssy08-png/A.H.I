import type {
  CameraPreset,
  ExpandedPromptBlocks,
  FlowAspectRatio,
  FlowShot,
  IngredientItem,
  TextAtmosphere,
} from '../types/flowStudio';

export const CAMERA_PRESETS: Array<{
  id: CameraPreset;
  label: string;
  shortDesc: string;
  cameraSpec: string;
  motionSpec: string;
}> = [
  {
    id: 'walk-stride',
    label: 'Walk / Stride Cycle',
    shortDesc: 'Stride locomotion, rhythmic bobbing & ground parallax',
    cameraSpec: 'Eye-level lateral tracking lens following full-body stride cadence, 35mm anamorphic',
    motionSpec:
      'Continuous natural forward walking stride with rhythmic hip/shoulder bobbing, synchronized footfall pace, and sliding foreground/background ground parallax.',
  },
  {
    id: 'lip-sync',
    label: 'Lip-Sync Dialogue',
    shortDesc: 'Expressive speech cadence, mouth motion & audio wave',
    cameraSpec: 'Intimate medium close-up, 50mm portrait prime at f/1.8 with shallow bokeh',
    motionSpec:
      'Natural facial micro-expressions, synchronized lip articulation, subtle breathing cadence, and attentive eye contact matching spoken dialogue.',
  },
  {
    id: 'dolly-in',
    label: 'Slow Dolly In',
    shortDesc: 'Smooth progressive push-in toward focal subject',
    cameraSpec: 'Steadicam dolly track, 40mm cinema prime pushing steadily forward at 24fps cadence',
    motionSpec:
      'Measured forward camera glide closing distance onto the primary subject while background depth planes separate smoothly.',
  },
  {
    id: 'orbit-arc',
    label: 'Orbit / Arc Shot',
    shortDesc: 'Curved lateral arc around central subject',
    cameraSpec: '180-degree curved gimbal arc around hero subject, 32mm wide cinema glass',
    motionSpec:
      'Fluid orbital sweep revealing three-dimensional silhouette, rim highlights, and shifting horizon perspective.',
  },
  {
    id: 'tracking-pan',
    label: 'Tracking Pan',
    shortDesc: 'Horizontal pan sweeping across scene layers',
    cameraSpec: 'Fluid-head horizontal tracking pan, 28mm wide vista lens',
    motionSpec:
      'Steady lateral camera pan gliding across the stage with smooth parallax between near props and distant sky.',
  },
  {
    id: 'whip-zoom',
    label: 'Whip Zoom',
    shortDesc: 'Dynamic fast punch-in with directional energy',
    cameraSpec: 'Varifocal cinema zoom lens snapping rapidly from wide framing into tight hero detail',
    motionSpec:
      'Energetic whip-zoom acceleration with subtle directional motion streak settling sharply on key subject.',
  },
  {
    id: 'parallax-depth',
    label: 'Parallax Depth',
    shortDesc: 'Multi-plane foreground/background separation',
    cameraSpec: 'Layered 2.5D multi-plane optical drift, 35mm lens with deep foreground framing',
    motionSpec:
      'Foreground silhouettes, midground hero, and far environment drift at distinct parallax velocities to emphasize depth.',
  },
  {
    id: 'static-tripod',
    label: 'Static Tripod',
    shortDesc: 'Locked composition with living ambient motion',
    cameraSpec: 'Locked-off heavy cinema tripod composition, razor-level horizon, 35mm prime',
    motionSpec:
      'Frame remains rock-steady while wind, dust motes, drifting light shafts, and subject micro-motion animate within.',
  },
];

export const TEXT_ATMOSPHERES: Array<{
  id: TextAtmosphere;
  label: string;
  lightingDesc: string;
}> = [
  {
    id: 'golden-hour',
    label: 'Golden Hour',
    lightingDesc: 'Warm amber low-angle sunbeams, golden atmospheric haze, soft rim light, rich shadow warmth.',
  },
  {
    id: 'neon-rain',
    label: 'Neon Rain',
    lightingDesc: 'Wet asphalt reflections, teal and cyan practical signage, cool obsidian shadows, drifting drizzle.',
  },
  {
    id: 'studio-rim',
    label: 'Studio Rim',
    lightingDesc: 'Crisp three-point softbox key light, sculpted cyan-white edge rim, clean obsidian cyclorama.',
  },
  {
    id: 'enchanted-woods',
    label: 'Enchanted Woods',
    lightingDesc: 'Emerald canopy shafts, floating bioluminescent motes, misty forest floor depth, mossy textures.',
  },
  {
    id: 'ocean-dusk',
    label: 'Ocean Dusk',
    lightingDesc: 'Deep indigo twilight horizon, silver-cyan water specular ripples, tranquil coastal mist.',
  },
  {
    id: 'deep-space',
    label: 'Deep Space',
    lightingDesc: 'Obsidian starfield, volumetric cyan nebula glow, crisp orbital sunlight edge contrast.',
  },
];

function getAspectLabel(ratio: FlowAspectRatio): string {
  if (ratio === '9:16') return '9:16 vertical cinema frame';
  if (ratio === '1:1') return '1:1 square studio frame';
  return '16:9 widescreen cinema frame';
}

export function buildDirectorPromptBlocks(
  shot: FlowShot,
  ingredients: IngredientItem[]
): ExpandedPromptBlocks {
  const cameraMeta =
    CAMERA_PRESETS.find((c) => c.id === shot.cameraPreset) ?? CAMERA_PRESETS[2];
  const atmosphereMeta =
    TEXT_ATMOSPHERES.find((a) => a.id === shot.atmosphere) ?? TEXT_ATMOSPHERES[0];

  const activeIngredients = ingredients.filter(
    (ing) => ing.active && shot.activeIngredientIds.includes(ing.id)
  );
  const effectiveIngredients =
    activeIngredients.length > 0
      ? activeIngredients
      : ingredients.filter((ing) => ing.active);

  const chars = effectiveIngredients.filter((i) => i.tag === 'Character');
  const props = effectiveIngredients.filter((i) => i.tag === 'Product / Prop');
  const envs = effectiveIngredients.filter((i) => i.tag === 'Environment / Plate');

  const rawIdea =
    shot.prompt.trim() ||
    'Cinematic hero sequence with expressive framing, natural physics, and rich atmospheric depth.';

  const shotCamera = `${cameraMeta.cameraSpec}; framed for ${getAspectLabel(
    shot.aspectRatio
  )}, ${shot.duration}s clip at ${shot.fps}fps (seed ${shot.seed}).`;

  let subjectIngredients = '';
  if (shot.mode === 'ingredients') {
    const parts: string[] = [];
    if (chars.length > 0) {
      parts.push(`Characters (${chars.map((c) => c.name).join(', ')}) preserving exact facial structure, silhouette, and wardrobe`);
    }
    if (props.length > 0) {
      parts.push(`Featured props/products (${props.map((p) => p.name).join(', ')}) with tactile material fidelity`);
    }
    if (envs.length > 0) {
      parts.push(`Anchored inside reference plate (${envs.map((e) => e.name).join(', ')})`);
    }
    subjectIngredients =
      parts.length > 0
        ? `${parts.join('; ')}. Core concept: ${rawIdea}`
        : `Consistent hero subject matching uploaded reference ingredients. Core concept: ${rawIdea}`;
  } else if (shot.mode === 'frames') {
    const hasBoth = Boolean(shot.startFrameUrl && shot.endFrameUrl);
    subjectIngredients = hasBoth
      ? `Continuous keyframe interpolation bridging uploaded Start Frame composition smoothly into End Frame destination. Subject focus: ${rawIdea}`
      : `Single keyframe anchor expanding organically into motion. Subject focus: ${rawIdea}`;
  } else {
    subjectIngredients = `Primary subject and visual focal point: ${rawIdea}`;
  }

  const actionMotion = `${cameraMeta.motionSpec} Ensure coherent motion physics, natural inertia, and clean temporal continuity across the full ${shot.duration}-second take.`;

  const environmentLighting = `${atmosphereMeta.lightingDesc}${
    envs.length > 0
      ? ` Integrated seamlessly with uploaded environment plate (${envs.map((e) => e.name).join(', ')}).`
      : ''
  } Balanced cinema color grade, subtle lens falloff, zero text or watermarks.`;

  const nativeAudioDialogue =
    shot.speech.enabled && shot.speech.dialogueText.trim()
      ? `Clear natural voiceover dialogue: "${shot.speech.dialogueText.trim()}" (pitch ${shot.speech.pitch.toFixed(
          2
        )}, pace ${shot.speech.rate.toFixed(2)}), backed by subtle room tone and cinema score.`
      : `Clean spatial ambience matching environment, soft air/foley movement, and understated cinematic harmonic underscore.`;

  const formattedText = [
    `[SHOT & CAMERA]\n${shotCamera}`,
    `[SUBJECT & INGREDIENTS]\n${subjectIngredients}`,
    `[ACTION & MOTION]\n${actionMotion}`,
    `[ENVIRONMENT & LIGHTING]\n${environmentLighting}`,
    `[NATIVE AUDIO & DIALOGUE]\n${nativeAudioDialogue}`,
  ].join('\n\n');

  return {
    shotCamera,
    subjectIngredients,
    actionMotion,
    environmentLighting,
    nativeAudioDialogue,
    formattedText,
  };
}

export function buildVeoCompanionPackage(
  shot: FlowShot,
  ingredients: IngredientItem[],
  model: 'veo-3.1' | 'omni-flash-1.2'
): string {
  const expanded = shot.expandedPrompt ?? buildDirectorPromptBlocks(shot, ingredients);
  const activeIngs = ingredients.filter(
    (ing) => ing.active && (shot.activeIngredientIds.length === 0 || shot.activeIngredientIds.includes(ing.id))
  );

  const lines = [
    `GOOGLE FLOW / ${model === 'veo-3.1' ? 'VEO 3.1' : 'OMNI FLASH 1.2'} PROMPT PACKAGE`,
    `Mode: ${
      shot.mode === 'ingredients'
        ? 'Ingredients to Video'
        : shot.mode === 'frames'
        ? 'Frames to Video (Start -> End)'
        : 'Text to Video'
    } | Aspect Ratio: ${shot.aspectRatio} | Duration: ${shot.duration}s | FPS: ${shot.fps} | Seed: ${shot.seed}`,
    activeIngs.length > 0
      ? `Attach Ingredients (${activeIngs.length}): ${activeIngs
          .map((i, idx) => `#${idx + 1} [${i.tag}] ${i.name}`)
          .join(', ')}`
      : null,
    shot.mode === 'frames'
      ? `Keyframes: Start Frame=${shot.startFrameUrl ? 'Attached' : 'None'}, End Frame=${
          shot.endFrameUrl ? 'Attached' : 'None'
        }`
      : null,
    '',
    expanded.formattedText,
  ].filter((v): v is string => v !== null);

  return lines.join('\n');
}
