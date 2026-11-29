export type ProviderCategory = 'brain' | 'image' | 'video' | 'voice';

export interface ProviderAdapterSpec {
  id: string;
  category: ProviderCategory;
  name: string;
  modelId: string;
  tier: 'free' | 'paid';
  description: string;
  endpoint: string;
}

export interface ProviderPolicyState {
  strictFreeMode: boolean;
  adminPaidAuthorized: boolean;
  authorizedAt: string | null;
  selectedBrainId: string;
  selectedImageId: string;
  selectedVideoId: string;
  selectedVoiceId: string;
}

const POLICY_STORAGE_KEY = 'ahi_provider_policy_v1';

export const PROVIDER_CATALOG: ProviderAdapterSpec[] = [
  // BRAIN (Central Intelligence)
  {
    id: 'gemini-4-hydrogen-free',
    category: 'brain',
    name: 'Gemini 4 Hydrogen (Free Tier)',
    modelId: 'gemini-4-hydrogen',
    tier: 'free',
    description: 'Central reasoning, planning, scripting, coding & studio tool coordination.',
    endpoint: '/api/gemini-brain',
  },
  {
    id: 'gemini-3.1-flash-lite-free',
    category: 'brain',
    name: 'Gemini 3.1 Flash Lite (Free Fallback)',
    modelId: 'gemini-3.1-flash-lite',
    tier: 'free',
    description: 'High-speed free-tier reasoning fallback for scripts & storyboards.',
    endpoint: '/api/gemini-brain',
  },
  {
    id: 'gemini-4-neon-paid',
    category: 'brain',
    name: 'Gemini 4 Neon (Future Paid Slot)',
    modelId: 'gemini-4-neon',
    tier: 'paid',
    description: 'Disabled in Strict Free Mode. Requires explicit admin authorization & billing key.',
    endpoint: '/api/gemini-brain',
  },

  // IMAGE ENGINE
  {
    id: 'cloudflare-flux-free',
    category: 'image',
    name: 'Cloudflare Flux.1 & Free Router',
    modelId: '@cf/black-forest-labs/flux-1-schnell',
    tier: 'free',
    description: 'Zero-cost primary image synthesis with HF & Stable Horde community failover.',
    endpoint: '/api/generate-image',
  },
  {
    id: 'nano-banana-paid',
    category: 'image',
    name: 'Nano Banana / Gemini Pro Image (Future Paid Slot)',
    modelId: 'gemini-nano-banana-2.1',
    tier: 'paid',
    description: 'Disabled in Strict Free Mode. Never called without explicit admin authorization.',
    endpoint: '/api/generate-image',
  },

  // VIDEO ENGINE
  {
    id: 'hf-cinema-motion-free',
    category: 'video',
    name: 'HF Free Video + Browser Cinema Motion',
    modelId: 'wan-free-tier / ffmpeg-wasm',
    tier: 'free',
    description: 'Free serverless video routing paired with on-device FFmpeg.wasm & Canvas motion.',
    endpoint: '/api/generate-video',
  },
  {
    id: 'veo-omni-paid',
    category: 'video',
    name: 'Veo / Gemini Omni Flash (Future Paid Slot)',
    modelId: 'gemini-omni-1.2-flash',
    tier: 'paid',
    description: 'Disabled in Strict Free Mode. Never called without explicit admin authorization.',
    endpoint: '/api/generate-video',
  },

  // VOICE ENGINE
  {
    id: 'gemini-tts-free',
    category: 'voice',
    name: 'Gemini Flash Lite TTS + Web Speech',
    modelId: 'gemini-3.8-flash-lite-tts',
    tier: 'free',
    description: 'Free expressive voice synthesis with browser Web Speech backup.',
    endpoint: '/api/voice',
  },
];

export const DEFAULT_PROVIDER_POLICY: ProviderPolicyState = {
  strictFreeMode: true,
  adminPaidAuthorized: false,
  authorizedAt: null,
  selectedBrainId: 'gemini-4-hydrogen-free',
  selectedImageId: 'cloudflare-flux-free',
  selectedVideoId: 'hf-cinema-motion-free',
  selectedVoiceId: 'gemini-tts-free',
};

export function loadProviderPolicy(): ProviderPolicyState {
  if (typeof localStorage === 'undefined') return DEFAULT_PROVIDER_POLICY;
  try {
    const raw = localStorage.getItem(POLICY_STORAGE_KEY);
    if (!raw) return DEFAULT_PROVIDER_POLICY;
    const parsed = JSON.parse(raw) as Partial<ProviderPolicyState>;
    const adminPaidAuthorized = parsed.adminPaidAuthorized === true;
    return {
      strictFreeMode: !adminPaidAuthorized,
      adminPaidAuthorized,
      authorizedAt: parsed.authorizedAt || null,
      selectedBrainId: sanitizeSelectedId(parsed.selectedBrainId, 'brain', adminPaidAuthorized),
      selectedImageId: sanitizeSelectedId(parsed.selectedImageId, 'image', adminPaidAuthorized),
      selectedVideoId: sanitizeSelectedId(parsed.selectedVideoId, 'video', adminPaidAuthorized),
      selectedVoiceId: sanitizeSelectedId(parsed.selectedVoiceId, 'voice', adminPaidAuthorized),
    };
  } catch {
    return DEFAULT_PROVIDER_POLICY;
  }
}

function sanitizeSelectedId(
  id: string | undefined,
  category: ProviderCategory,
  paidAllowed: boolean
): string {
  const fallback =
    PROVIDER_CATALOG.find((p) => p.category === category && p.tier === 'free')?.id ?? '';
  if (!id) return fallback;
  const match = PROVIDER_CATALOG.find((p) => p.id === id && p.category === category);
  if (!match) return fallback;
  if (match.tier === 'paid' && !paidAllowed) return fallback;
  return match.id;
}

export function saveProviderPolicy(next: ProviderPolicyState): ProviderPolicyState {
  const paidAllowed = next.adminPaidAuthorized === true;
  const safe: ProviderPolicyState = {
    strictFreeMode: !paidAllowed,
    adminPaidAuthorized: paidAllowed,
    authorizedAt: paidAllowed ? next.authorizedAt || new Date().toISOString() : null,
    selectedBrainId: sanitizeSelectedId(next.selectedBrainId, 'brain', paidAllowed),
    selectedImageId: sanitizeSelectedId(next.selectedImageId, 'image', paidAllowed),
    selectedVideoId: sanitizeSelectedId(next.selectedVideoId, 'video', paidAllowed),
    selectedVoiceId: sanitizeSelectedId(next.selectedVoiceId, 'voice', paidAllowed),
  };
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(POLICY_STORAGE_KEY, JSON.stringify(safe));
  }
  return safe;
}
