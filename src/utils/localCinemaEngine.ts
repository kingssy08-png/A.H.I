import type {
  FlowAspectRatio,
  FlowShot,
  IngredientItem,
  IngredientTag,
  TextAtmosphere,
} from '../types/flowStudio';

export interface RenderDimensions {
  width: number;
  height: number;
}

export function getDimensionsForRatio(
  ratio: FlowAspectRatio,
  isPreview = false
): RenderDimensions {
  const mobile = typeof window !== 'undefined' && window.innerWidth < 768;
  const scale = isPreview ? (mobile ? 0.55 : 0.75) : mobile ? 0.75 : 1;
  if (ratio === '9:16') {
    return {
      width: Math.round(720 * scale),
      height: Math.round(1280 * scale),
    };
  }
  if (ratio === '1:1') {
    const side = Math.round(720 * scale);
    return { width: side, height: side };
  }
  return {
    width: Math.round(1280 * scale),
    height: Math.round(720 * scale),
  };
}

function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function easeInOutCubic(x: number): number {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

const ATMOSPHERE_PALETTES: Record<
  TextAtmosphere,
  { skyTop: string; skyMid: string; horizon: string; accent: string; ground: string }
> = {
  'golden-hour': {
    skyTop: '#0B1020',
    skyMid: '#3B2639',
    horizon: '#E28743',
    accent: '#FDBA74',
    ground: '#121016',
  },
  'neon-rain': {
    skyTop: '#050814',
    skyMid: '#0F1C2E',
    horizon: '#0891B2',
    accent: '#2DD4BF',
    ground: '#060B13',
  },
  'studio-rim': {
    skyTop: '#090D16',
    skyMid: '#131B2C',
    horizon: '#1E293B',
    accent: '#38BDF8',
    ground: '#07090F',
  },
  'enchanted-woods': {
    skyTop: '#051412',
    skyMid: '#0E2E26',
    horizon: '#10B981',
    accent: '#6EE7B7',
    ground: '#071510',
  },
  'ocean-dusk': {
    skyTop: '#090F26',
    skyMid: '#1E2952',
    horizon: '#38BDF8',
    accent: '#2DD4BF',
    ground: '#071324',
  },
  'deep-space': {
    skyTop: '#03050A',
    skyMid: '#0A1328',
    horizon: '#1E1B4B',
    accent: '#22D3EE',
    ground: '#020408',
  },
};

function inferAtmosphereFromPrompt(
  prompt: string,
  fallback: TextAtmosphere
): TextAtmosphere {
  const lower = prompt.toLowerCase();
  if (/neon|cyber|rain|city|tokyo|street/.test(lower)) return 'neon-rain';
  if (/forest|woods|tree|moss|enchanted|jungle|firefl/.test(lower)) return 'enchanted-woods';
  if (/ocean|sea|wave|beach|boat|water|coast/.test(lower)) return 'ocean-dusk';
  if (/space|galaxy|planet|orbit|star|nebula|astronaut/.test(lower)) return 'deep-space';
  if (/studio|product|watch|bottle|minimal|rim/.test(lower)) return 'studio-rim';
  if (/sunset|golden|lantern|desert|warm|twilight/.test(lower)) return 'golden-hour';
  return fallback;
}

const imageCache = new Map<string, HTMLImageElement>();

export function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  const cached = imageCache.get(src);
  if (cached && cached.complete && cached.naturalWidth > 0) {
    return Promise.resolve(cached);
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imageCache.set(src, img);
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number
) {
  const ir = img.naturalWidth / Math.max(1, img.naturalHeight);
  const dr = dw / Math.max(1, dh);
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;
  if (ir > dr) {
    sw = img.naturalHeight * dr;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / dr;
    sy = (img.naturalHeight - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function drawContainImageWithShadow(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cx: number,
  cy: number,
  maxW: number,
  maxH: number,
  tiltRad = 0,
  alpha = 1
) {
  const scale = Math.min(maxW / Math.max(1, img.naturalWidth), maxH / Math.max(1, img.naturalHeight));
  const w = img.naturalWidth * scale;
  const h = img.naturalHeight * scale;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);
  ctx.rotate(tiltRad);
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;
  ctx.beginPath();
  const r = Math.min(18, w * 0.06, h * 0.06);
  ctx.roundRect(-w / 2, -h / 2, w, h, r);
  ctx.clip();
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.restore();
}

export interface LoadedShotAssets {
  envImg: HTMLImageElement | null;
  subjectImgs: Array<{ img: HTMLImageElement; tag: IngredientTag; name: string }>;
  startImg: HTMLImageElement | null;
  endImg: HTMLImageElement | null;
}

export async function preloadShotAssets(
  shot: FlowShot,
  ingredients: IngredientItem[]
): Promise<LoadedShotAssets> {
  const activeIngs = ingredients.filter(
    (ing) => ing.active && (shot.activeIngredientIds.length === 0 || shot.activeIngredientIds.includes(ing.id))
  );
  const envItem = activeIngs.find((i) => i.tag === 'Environment / Plate');
  const subjectItems = activeIngs.filter((i) => i.tag !== 'Environment / Plate');

  const [envImg, startImg, endImg, ...subLoaded] = await Promise.all([
    envItem ? loadImageElement(envItem.dataUrl) : Promise.resolve(null),
    shot.startFrameUrl ? loadImageElement(shot.startFrameUrl) : Promise.resolve(null),
    shot.endFrameUrl ? loadImageElement(shot.endFrameUrl) : Promise.resolve(null),
    ...subjectItems.map(async (item) => {
      const img = await loadImageElement(item.dataUrl);
      return img ? { img, tag: item.tag, name: item.name } : null;
    }),
  ]);

  return {
    envImg,
    subjectImgs: subLoaded.filter(
      (v): v is { img: HTMLImageElement; tag: IngredientTag; name: string } => v !== null
    ),
    startImg,
    endImg,
  };
}

export function renderShotFrameToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  shot: FlowShot,
  assets: LoadedShotAssets,
  elapsedSec: number,
  totalSec: number
): void {
  const progress = Math.max(0, Math.min(1, totalSec > 0 ? elapsedSec / totalSec : 0));
  const eased = easeInOutCubic(progress);
  const rand = mulberry32(shot.seed || 424242);

  const atmosphere = inferAtmosphereFromPrompt(shot.prompt, shot.atmosphere);
  const palette = ATMOSPHERE_PALETTES[atmosphere];

  // Camera transform parameters driven by CameraPreset
  let camZoom = 1.06;
  let camPanX = 0;
  let camPanY = 0;
  let subjectOffsetX = 0;
  let subjectOffsetY = 0;
  let subjectTilt = 0;
  let groundSlide = 0;

  switch (shot.cameraPreset) {
    case 'walk-stride': {
      const stridePhase = elapsedSec * 5.2;
      camZoom = 1.08;
      camPanX = (progress - 0.5) * -width * 0.14;
      groundSlide = elapsedSec * 110;
      subjectOffsetX = (progress - 0.5) * width * 0.16;
      subjectOffsetY = -Math.abs(Math.sin(stridePhase)) * (height * 0.024);
      subjectTilt = Math.sin(stridePhase) * 0.032;
      break;
    }
    case 'lip-sync': {
      camZoom = 1.12 + Math.sin(progress * Math.PI) * 0.04;
      subjectOffsetY = Math.sin(elapsedSec * 2.1) * (height * 0.006);
      subjectTilt = Math.sin(elapsedSec * 1.4) * 0.012;
      break;
    }
    case 'dolly-in': {
      camZoom = 1.02 + eased * 0.22;
      camPanY = -eased * height * 0.015;
      break;
    }
    case 'orbit-arc': {
      const angle = (progress - 0.5) * Math.PI * 0.9;
      camZoom = 1.1 + Math.cos(angle) * 0.06;
      camPanX = Math.sin(angle) * width * 0.09;
      subjectOffsetX = -Math.sin(angle) * width * 0.05;
      break;
    }
    case 'tracking-pan': {
      camZoom = 1.14;
      camPanX = (0.5 - eased) * width * 0.16;
      groundSlide = eased * 140;
      break;
    }
    case 'whip-zoom': {
      const whip = progress < 0.28 ? easeInOutCubic(progress / 0.28) : 1;
      camZoom = 1.0 + whip * 0.34;
      camPanX = Math.sin(progress * Math.PI) * width * 0.03;
      break;
    }
    case 'parallax-depth': {
      camZoom = 1.08 + progress * 0.08;
      camPanX = (0.5 - progress) * width * 0.12;
      subjectOffsetX = (progress - 0.5) * width * 0.07;
      break;
    }
    case 'static-tripod':
    default: {
      camZoom = 1.02;
      break;
    }
  }

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // Layer 1: Background Backdrop or Environment Plate or Start/End Frame Interpolation
  if (shot.mode === 'frames' && (assets.startImg || assets.endImg)) {
    ctx.fillStyle = '#07090E';
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.translate(width / 2 + camPanX, height / 2 + camPanY);
    ctx.scale(camZoom, camZoom);
    ctx.translate(-width / 2, -height / 2);

    if (assets.startImg && assets.endImg) {
      const sZoom = 1 + eased * 0.08;
      ctx.save();
      ctx.globalAlpha = 1 - eased;
      ctx.translate(width / 2, height / 2);
      ctx.scale(sZoom, sZoom);
      ctx.translate(-width / 2, -height / 2);
      drawCoverImage(ctx, assets.startImg, 0, 0, width, height);
      ctx.restore();

      const eZoom = 1.08 - eased * 0.08;
      ctx.save();
      ctx.globalAlpha = eased;
      ctx.translate(width / 2, height / 2);
      ctx.scale(eZoom, eZoom);
      ctx.translate(-width / 2, -height / 2);
      drawCoverImage(ctx, assets.endImg, 0, 0, width, height);
      ctx.restore();
    } else if (assets.startImg) {
      drawCoverImage(ctx, assets.startImg, 0, 0, width, height);
    } else if (assets.endImg) {
      drawCoverImage(ctx, assets.endImg, 0, 0, width, height);
    }
    ctx.restore();
  } else if (assets.envImg) {
    ctx.save();
    ctx.translate(width / 2 + camPanX * 0.6, height / 2 + camPanY * 0.6);
    ctx.scale(camZoom * 1.04, camZoom * 1.04);
    ctx.translate(-width / 2, -height / 2);
    drawCoverImage(ctx, assets.envImg, 0, 0, width, height);
    ctx.restore();

    // Subtle cinema atmospheric depth glaze
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, 'rgba(7, 9, 14, 0.22)');
    grad.addColorStop(0.65, 'rgba(7, 9, 14, 0.08)');
    grad.addColorStop(1, 'rgba(7, 9, 14, 0.58)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else {
    // Procedural Cinema Sky + Light Shafts + Horizon + Ground Parallax
    const sky = ctx.createLinearGradient(0, 0, 0, height * 0.74);
    sky.addColorStop(0, palette.skyTop);
    sky.addColorStop(0.55, palette.skyMid);
    sky.addColorStop(1, palette.horizon);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    // Volumetric glow orb
    const orbX = width * (0.52 + (camPanX / Math.max(1, width)) * 0.5);
    const orbY = height * (0.42 + Math.sin(progress * Math.PI) * 0.03);
    const glow = ctx.createRadialGradient(orbX, orbY, 8, orbX, orbY, width * 0.45);
    glow.addColorStop(0, `${palette.accent}55`);
    glow.addColorStop(0.45, `${palette.horizon}24`);
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    // Volumetric light shafts
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 4; i++) {
      const baseAngle = -0.35 + i * 0.24 + Math.sin(elapsedSec * 0.35 + i) * 0.04;
      ctx.save();
      ctx.translate(orbX, -height * 0.1);
      ctx.rotate(baseAngle);
      const beamGrad = ctx.createLinearGradient(0, 0, 0, height * 1.15);
      beamGrad.addColorStop(0, `${palette.accent}24`);
      beamGrad.addColorStop(1, 'transparent');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(-width * 0.03, 0);
      ctx.lineTo(width * 0.03, 0);
      ctx.lineTo(width * 0.16, height * 1.15);
      ctx.lineTo(-width * 0.16, height * 1.15);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // Distant silhouette ridges with parallax
    const horizonY = height * 0.66;
    ctx.fillStyle = `${palette.skyTop}D8`;
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width + 40; x += 40) {
      const wave =
        Math.sin((x + camPanX * 0.4) * 0.008 + shot.seed * 0.01) * height * 0.05 +
        Math.cos((x + camPanX * 0.4) * 0.019) * height * 0.025;
      ctx.lineTo(x, horizonY - Math.abs(wave));
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();

    // Ground stage plane + perspective stride markers
    const groundGrad = ctx.createLinearGradient(0, horizonY, 0, height);
    groundGrad.addColorStop(0, palette.ground);
    groundGrad.addColorStop(1, '#04060A');
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, horizonY, width, height - horizonY);

    ctx.save();
    ctx.strokeStyle = `${palette.accent}22`;
    ctx.lineWidth = 1.25;
    const lanes = 8;
    for (let i = -lanes; i <= lanes; i++) {
      const startX = width / 2 + i * (width * 0.055) + camPanX * 0.35;
      const endX = width / 2 + i * (width * 0.24) - groundSlide * 0.4;
      ctx.beginPath();
      ctx.moveTo(startX, horizonY);
      ctx.lineTo(endX, height);
      ctx.stroke();
    }
    for (let row = 1; row <= 5; row++) {
      const t = Math.pow(row / 5, 1.5);
      const y = horizonY + t * (height - horizonY);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Layer 2: Subjects / Ingredients composited with motion & ground contact shadow
  if (assets.subjectImgs.length > 0 && shot.mode !== 'frames') {
    const count = assets.subjectImgs.length;
    const spacing = Math.min(width * 0.3, (width * 0.72) / Math.max(1, count));
    const baseY = height * 0.56 + subjectOffsetY + camPanY * 0.8;

    assets.subjectImgs.forEach((sub, idx) => {
      const centerOffset = (idx - (count - 1) / 2) * spacing;
      const cx = width * 0.5 + centerOffset + subjectOffsetX + camPanX * 1.15;
      const maxW = count === 1 ? width * 0.42 : width * 0.28;
      const maxH = height * 0.56;

      // Ground contact shadow (moves smoothly with stride bobbing)
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
      ctx.beginPath();
      const shadowScale = 1 - Math.abs(subjectOffsetY) / (height * 0.12);
      ctx.ellipse(
        cx,
        height * 0.82,
        maxW * 0.34 * shadowScale,
        height * 0.025 * shadowScale,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
      ctx.restore();

      drawContainImageWithShadow(ctx, sub.img, cx, baseY, maxW, maxH, subjectTilt, 1);
    });
  } else if (shot.mode !== 'frames' && !assets.envImg) {
    // Procedural silhouette / geometric cinema focal figure for pure Text-to-Video
    const cx = width * 0.5 + subjectOffsetX + camPanX;
    const cy = height * 0.58 + subjectOffsetY;
    const stride = shot.cameraPreset === 'walk-stride' ? Math.sin(elapsedSec * 5.2) : 0;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(subjectTilt);
    // Subtle glowing cinema silhouette ring behind focal subject
    const aura = ctx.createRadialGradient(0, -height * 0.08, 6, 0, -height * 0.08, height * 0.22);
    aura.addColorStop(0, `${palette.accent}35`);
    aura.addColorStop(1, 'transparent');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, -height * 0.08, height * 0.22, 0, Math.PI * 2);
    ctx.fill();

    // Stylized sculpted silhouette figure showing visible stride when walk-stride is selected
    const figH = height * 0.34;
    ctx.fillStyle = '#0B1220';
    ctx.strokeStyle = `${palette.accent}99`;
    ctx.lineWidth = 2;
    // Head
    ctx.beginPath();
    ctx.arc(0, -figH * 0.45, figH * 0.11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Torso
    ctx.beginPath();
    ctx.roundRect(-figH * 0.12, -figH * 0.32, figH * 0.24, figH * 0.36, 12);
    ctx.fill();
    ctx.stroke();
    // Stride legs
    ctx.lineWidth = Math.max(5, figH * 0.065);
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#0E1726';
    ctx.beginPath();
    ctx.moveTo(-figH * 0.05, figH * 0.02);
    ctx.lineTo(-figH * 0.05 + stride * figH * 0.16, figH * 0.34);
    ctx.moveTo(figH * 0.05, figH * 0.02);
    ctx.lineTo(figH * 0.05 - stride * figH * 0.16, figH * 0.34);
    ctx.stroke();
    ctx.restore();
  }

  // Layer 3: Depth Bokeh Particles & Atmospheric Dust Motes (foreground parallax 1.5x)
  ctx.save();
  for (let i = 0; i < 28; i++) {
    const pxSeed = rand();
    const pySeed = rand();
    const size = 1.5 + rand() * 4.5;
    const speed = 16 + rand() * 34;
    const x = ((pxSeed * width + elapsedSec * speed + camPanX * 1.45) % (width + 40)) - 20;
    const y = ((pySeed * height - elapsedSec * speed * 0.35 + height) % height);
    const alpha = 0.14 + 0.28 * Math.sin(elapsedSec * 1.8 + i);
    ctx.fillStyle = `${palette.accent}`;
    ctx.globalAlpha = Math.max(0.05, alpha);
    ctx.beginPath();
    ctx.arc(x < 0 ? x + width : x, y, size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Layer 4: Lip-Sync Dialogue Waveform & Mouth Articulation Overlay
  if (shot.cameraPreset === 'lip-sync' || shot.speech.enabled) {
    const boxW = Math.min(width * 0.72, 460);
    const boxH = 54;
    const boxX = (width - boxW) / 2;
    const boxY = height - boxH - Math.max(24, height * 0.06);

    ctx.save();
    ctx.fillStyle = 'rgba(7, 9, 14, 0.78)';
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, 14);
    ctx.fill();
    ctx.stroke();

    // Animated lip/mouth curve on left of indicator
    const mouthOpen = 2 + Math.abs(Math.sin(elapsedSec * 14)) * 9;
    ctx.strokeStyle = '#2DD4BF';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(boxX + 28, boxY + boxH / 2, 11, mouthOpen, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Animated audio waveform bars
    const bars = 24;
    const waveStartX = boxX + 54;
    const waveWidth = boxW - 72;
    const step = waveWidth / bars;
    for (let b = 0; b < bars; b++) {
      const amp =
        0.2 +
        0.8 *
          Math.abs(
            Math.sin(elapsedSec * (9 + (b % 5)) + b * 0.65) *
              Math.cos(elapsedSec * 3.2 + b * 0.3)
          );
      const bh = 6 + amp * 24;
      ctx.fillStyle = b % 2 === 0 ? '#2DD4BF' : '#34D399';
      ctx.beginPath();
      ctx.roundRect(
        waveStartX + b * step,
        boxY + boxH / 2 - bh / 2,
        Math.max(2.5, step * 0.52),
        bh,
        2
      );
      ctx.fill();
    }
    ctx.restore();
  }

  // Layer 5: Subtle Cinema Vignette
  const vig = ctx.createRadialGradient(
    width / 2,
    height / 2,
    Math.min(width, height) * 0.35,
    width / 2,
    height / 2,
    Math.max(width, height) * 0.78
  );
  vig.addColorStop(0, 'transparent');
  vig.addColorStop(1, 'rgba(3, 5, 9, 0.48)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);

  ctx.restore();
}

export function pickBestMediaRecorderMimeType(): {
  mimeType: string;
  extension: 'mp4' | 'webm';
} {
  if (typeof MediaRecorder === 'undefined') {
    return { mimeType: 'video/webm', extension: 'webm' };
  }
  const candidates: Array<{ mimeType: string; extension: 'mp4' | 'webm' }> = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', extension: 'mp4' },
    { mimeType: 'video/mp4;codecs=avc1', extension: 'mp4' },
    { mimeType: 'video/mp4', extension: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', extension: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', extension: 'webm' },
    { mimeType: 'video/webm', extension: 'webm' },
  ];
  for (const cand of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(cand.mimeType)) {
        return cand;
      }
    } catch {
      // keep trying
    }
  }
  return { mimeType: 'video/webm', extension: 'webm' };
}

export async function renderShotsToVideoBlob(options: {
  shots: FlowShot[];
  ingredients: IngredientItem[];
  onProgress?: (percent: number, label: string, shotIdx: number) => void;
  signal?: AbortSignal;
}): Promise<{ blob: Blob; mimeType: string; extension: 'mp4' | 'webm' }> {
  const { shots, ingredients, onProgress, signal } = options;
  if (shots.length === 0) {
    throw new Error('Add at least one shot before exporting.');
  }

  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video recording is not supported in this browser.');
  }

  const baseShot = shots[0];
  const { width, height } = getDimensionsForRatio(baseShot.aspectRatio, false);
  const fps = baseShot.fps || 24;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas renderer.');
  }

  onProgress?.(4, 'Loading reference frames and ingredients...', 0);
  const preloadedAssets = await Promise.all(
    shots.map((s) => preloadShotAssets(s, ingredients))
  );
  if (signal?.aborted) {
    throw new DOMException('Render cancelled.', 'AbortError');
  }

  const { mimeType, extension } = pickBestMediaRecorderMimeType();
  const canvasStream = canvas.captureStream(fps);

  // Build gentle ambient cinema pad + dialogue cadence track via Web Audio
  let audioCtx: AudioContext | null = null;
  let audioCleanup: (() => void) | null = null;
  try {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioCtor) {
      audioCtx = new AudioCtor();
      const dest = audioCtx.createMediaStreamDestination();
      const master = audioCtx.createGain();
      master.gain.value = 0.08;
      master.connect(dest);

      const osc1 = audioCtx.createOscillator();
      const osc2 = audioCtx.createOscillator();
      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc1.frequency.value = 110;
      osc2.frequency.value = 164.81;
      osc1.connect(master);
      osc2.connect(master);
      osc1.start();
      osc2.start();

      dest.stream.getAudioTracks().forEach((t) => canvasStream.addTrack(t));
      audioCleanup = () => {
        try {
          osc1.stop();
          osc2.stop();
          void audioCtx?.close();
        } catch {
          // ignore
        }
      };
    }
  } catch {
    audioCleanup = null;
  }

  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(canvasStream, {
    mimeType,
    videoBitsPerSecond: 3_200_000,
  });

  const totalSequenceSec = shots.reduce(
    (sum, s) => sum + Math.max(2, s.holdDuration || s.duration || 6),
    0
  );

  const resultPromise = new Promise<Blob>((resolve, reject) => {
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };
    recorder.onerror = () => reject(new Error('MediaRecorder failed while encoding video.'));
    recorder.onstop = () => {
      if (signal?.aborted) {
        reject(new DOMException('Render cancelled.', 'AbortError'));
      } else {
        resolve(new Blob(chunks, { type: mimeType }));
      }
    };
  });

  recorder.start(250);

  try {
    const frameIntervalMs = 1000 / fps;
    let globalElapsedSec = 0;

    for (let sIdx = 0; sIdx < shots.length; sIdx++) {
      const shot = shots[sIdx];
      const assets = preloadedAssets[sIdx];
      const shotSec = Math.max(2, shot.holdDuration || shot.duration || 6);
      const totalFrames = Math.max(1, Math.round(shotSec * fps));

      for (let f = 0; f < totalFrames; f++) {
        if (signal?.aborted) {
          recorder.stop();
          throw new DOMException('Render cancelled.', 'AbortError');
        }
        const frameStart = performance.now();
        const localElapsed = (f / totalFrames) * shotSec;
        renderShotFrameToCanvas(ctx, width, height, shot, assets, localElapsed, shotSec);

        const pct = Math.min(
          98,
          Math.max(6, Math.round(((globalElapsedSec + localElapsed) / totalSequenceSec) * 94) + 5)
        );
        onProgress?.(
          pct,
          `Rendering Shot ${sIdx + 1}/${shots.length} (${shot.title})...`,
          sIdx
        );

        const spent = performance.now() - frameStart;
        const waitMs = Math.max(4, frameIntervalMs - spent);
        await new Promise((r) => window.setTimeout(r, waitMs));
      }
      globalElapsedSec += shotSec;
    }

    onProgress?.(99, 'Finalizing video container...', shots.length - 1);
    recorder.stop();
    const blob = await resultPromise;
    onProgress?.(100, 'Render complete', shots.length - 1);
    return { blob, mimeType, extension };
  } finally {
    canvasStream.getTracks().forEach((t) => t.stop());
    audioCleanup?.();
  }
}

export async function captureShotThumbnail(
  shot: FlowShot,
  ingredients: IngredientItem[]
): Promise<string> {
  const assets = await preloadShotAssets(shot, ingredients);
  const { width, height } =
    shot.aspectRatio === '9:16'
      ? { width: 180, height: 320 }
      : shot.aspectRatio === '1:1'
      ? { width: 220, height: 220 }
      : { width: 320, height: 180 };
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  renderShotFrameToCanvas(ctx, width, height, shot, assets, (shot.holdDuration || 6) * 0.35, shot.holdDuration || 6);
  return canvas.toDataURL('image/jpeg', 0.78);
}
