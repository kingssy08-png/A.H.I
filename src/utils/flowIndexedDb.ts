import type {
  FlowProject,
  FlowProjectBackup,
  FlowShot,
  PinSecurityState,
  StoredVideoRecord,
} from '../types/flowStudio';

const DB_NAME = 'flow_cinema_private_vault';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const STORE_VIDEOS = 'videos';
const STORE_SETTINGS = 'settings';

const PIN_KEY = 'local_pin_security';
const ACTIVE_PROJECT_KEY = 'active_project_id';
const LS_FALLBACK_PREFIX = 'flow_studio_ls_';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser context.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_VIDEOS)) {
        db.createObjectStore(STORE_VIDEOS, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
        db.createObjectStore(STORE_SETTINGS, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB.'));
  });
}

async function withStore<T>(
  storeName: string,
  mode: IDBTransactionMode,
  executor: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await openDatabase();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const req = executor(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error(`IndexedDB operation failed on ${storeName}.`));
    tx.oncomplete = () => db.close();
    tx.onerror = () => db.close();
  });
}

export function getTodayDateStamp(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function createDefaultShot(overrides?: Partial<FlowShot>): FlowShot {
  const now = Date.now();
  return {
    id: `shot-${now}-${Math.random().toString(36).slice(2, 7)}`,
    title: 'Shot 01 · Establishing Scene',
    mode: 'text',
    prompt:
      'A cinematic twilight courtyard lit by warm amber lanterns while gentle mist drifts across cobblestone steps.',
    atmosphere: 'golden-hour',
    expandedPrompt: null,
    cameraPreset: 'dolly-in',
    aspectRatio: '16:9',
    duration: 6,
    holdDuration: 6,
    fps: 24,
    seed: Math.floor(100000 + Math.random() * 899999),
    seedLocked: false,
    activeIngredientIds: [],
    startFrameUrl: '',
    endFrameUrl: '',
    speech: {
      enabled: false,
      dialogueText: '',
      voiceURI: '',
      pitch: 1.0,
      rate: 1.0,
    },
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

export function createDefaultProject(name = 'Untitled Cinema Project'): FlowProject {
  const now = Date.now();
  const initialShot = createDefaultShot();
  return {
    id: `flow-proj-${now}`,
    name,
    engineMode: 'local',
    companionModel: 'veo-3.1',
    companionWebhookUrl: '',
    dailyCreditsUsed: 0,
    dailyCreditsDate: getTodayDateStamp(),
    ingredients: [],
    timeline: [initialShot],
    activeShotId: initialShot.id,
    createdAt: now,
    updatedAt: now,
  };
}

export async function saveFlowProject(project: FlowProject): Promise<void> {
  const today = getTodayDateStamp();
  const normalized: FlowProject = {
    ...project,
    dailyCreditsUsed: project.dailyCreditsDate === today ? project.dailyCreditsUsed : 0,
    dailyCreditsDate: today,
    updatedAt: Date.now(),
  };
  try {
    await withStore(STORE_PROJECTS, 'readwrite', (store) => store.put(normalized));
    await withStore(STORE_SETTINGS, 'readwrite', (store) =>
      store.put({ key: ACTIVE_PROJECT_KEY, value: normalized.id })
    );
  } catch {
    try {
      localStorage.setItem(`${LS_FALLBACK_PREFIX}${normalized.id}`, JSON.stringify(normalized));
      localStorage.setItem(`${LS_FALLBACK_PREFIX}active`, normalized.id);
    } catch {
      // Ignore quota fallback error
    }
  }
}

export async function loadAllFlowProjects(): Promise<FlowProject[]> {
  try {
    const db = await openDatabase();
    const list = await new Promise<FlowProject[]>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const store = tx.objectStore(STORE_PROJECTS);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as FlowProject[]) ?? []);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
    const today = getTodayDateStamp();
    return list
      .map((p) => ({
        ...p,
        dailyCreditsUsed: p.dailyCreditsDate === today ? p.dailyCreditsUsed : 0,
        dailyCreditsDate: today,
      }))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    const fallbackId = localStorage.getItem(`${LS_FALLBACK_PREFIX}active`);
    if (fallbackId) {
      const raw = localStorage.getItem(`${LS_FALLBACK_PREFIX}${fallbackId}`);
      if (raw) {
        try {
          return [JSON.parse(raw) as FlowProject];
        } catch {
          return [];
        }
      }
    }
    return [];
  }
}

export async function loadActiveProjectId(): Promise<string | null> {
  try {
    const row = await withStore<{ key: string; value: string } | undefined>(
      STORE_SETTINGS,
      'readonly',
      (store) => store.get(ACTIVE_PROJECT_KEY)
    );
    return row?.value ?? null;
  } catch {
    return localStorage.getItem(`${LS_FALLBACK_PREFIX}active`);
  }
}

export async function deleteFlowProjectById(projectId: string): Promise<void> {
  try {
    await withStore(STORE_PROJECTS, 'readwrite', (store) => store.delete(projectId));
  } catch {
    localStorage.removeItem(`${LS_FALLBACK_PREFIX}${projectId}`);
  }
}

export async function saveRenderedShotVideo(
  key: string,
  blob: Blob,
  mimeType: string
): Promise<StoredVideoRecord> {
  const record: StoredVideoRecord = {
    key,
    blob,
    mimeType,
    sizeBytes: blob.size,
    createdAt: Date.now(),
  };
  try {
    await withStore(STORE_VIDEOS, 'readwrite', (store) => store.put(record));
  } catch {
    // Blob stays playable via current session object URL if IndexedDB quota is tight
  }
  return record;
}

export async function loadRenderedShotVideo(key: string): Promise<StoredVideoRecord | null> {
  try {
    const row = await withStore<StoredVideoRecord | undefined>(
      STORE_VIDEOS,
      'readonly',
      (store) => store.get(key)
    );
    return row ?? null;
  } catch {
    return null;
  }
}

export async function deleteRenderedShotVideo(key: string): Promise<void> {
  try {
    await withStore(STORE_VIDEOS, 'readwrite', (store) => store.delete(key));
  } catch {
    // No-op
  }
}

export async function clearAllPrivateVaultData(): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_PROJECTS, STORE_VIDEOS, STORE_SETTINGS], 'readwrite');
      tx.objectStore(STORE_PROJECTS).clear();
      tx.objectStore(STORE_VIDEOS).clear();
      tx.objectStore(STORE_SETTINGS).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    // Also clear localStorage fallback
  }
  Object.keys(localStorage)
    .filter((k) => k.startsWith(LS_FALLBACK_PREFIX))
    .forEach((k) => localStorage.removeItem(k));
}

async function hashPinWithSalt(pin: string, salt: string): Promise<string> {
  const text = `${salt}:${pin}:flow-private-vault`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const bytes = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let acc = 2166136261;
  for (let i = 0; i < text.length; i++) {
    acc ^= text.charCodeAt(i);
    acc = Math.imul(acc, 16777619);
  }
  return (acc >>> 0).toString(16);
}

export async function loadPinSecurityState(): Promise<PinSecurityState> {
  try {
    const row = await withStore<{ key: string; value: PinSecurityState } | undefined>(
      STORE_SETTINGS,
      'readonly',
      (store) => store.get(PIN_KEY)
    );
    if (row?.value) return row.value;
  } catch {
    const raw = localStorage.getItem(`${LS_FALLBACK_PREFIX}${PIN_KEY}`);
    if (raw) {
      try {
        return JSON.parse(raw) as PinSecurityState;
      } catch {
        // ignore
      }
    }
  }
  return { enabled: false, salt: '', hash: '' };
}

export async function setLocalPinLock(pin: string): Promise<PinSecurityState> {
  const clean = pin.trim();
  if (!/^\d{4,8}$/.test(clean)) {
    throw new Error('PIN must be 4 to 8 digits.');
  }
  const salt = Math.random().toString(36).slice(2, 12);
  const hash = await hashPinWithSalt(clean, salt);
  const next: PinSecurityState = { enabled: true, salt, hash };
  try {
    await withStore(STORE_SETTINGS, 'readwrite', (store) =>
      store.put({ key: PIN_KEY, value: next })
    );
  } catch {
    localStorage.setItem(`${LS_FALLBACK_PREFIX}${PIN_KEY}`, JSON.stringify(next));
  }
  return next;
}

export async function verifyLocalPin(pin: string, state: PinSecurityState): Promise<boolean> {
  if (!state.enabled) return true;
  const candidate = await hashPinWithSalt(pin.trim(), state.salt);
  return candidate === state.hash;
}

export async function disableLocalPinLock(): Promise<PinSecurityState> {
  const next: PinSecurityState = { enabled: false, salt: '', hash: '' };
  try {
    await withStore(STORE_SETTINGS, 'readwrite', (store) =>
      store.put({ key: PIN_KEY, value: next })
    );
  } catch {
    localStorage.removeItem(`${LS_FALLBACK_PREFIX}${PIN_KEY}`);
  }
  return next;
}

export function exportFlowProjectJson(project: FlowProject): void {
  const payload: FlowProjectBackup = {
    schema: 'flow-cinema-studio-v1',
    exportedAt: new Date().toISOString(),
    project,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const slug = project.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'flow-project';
  a.href = url;
  a.download = `${slug}-backup.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function parseFlowProjectJson(file: File): Promise<FlowProject> {
  const text = await file.text();
  const parsed = JSON.parse(text) as Partial<FlowProjectBackup> | Partial<FlowProject>;
  const candidate =
    'schema' in parsed && parsed.schema === 'flow-cinema-studio-v1' && parsed.project
      ? parsed.project
      : (parsed as Partial<FlowProject>);

  if (!candidate || !Array.isArray(candidate.timeline) || candidate.timeline.length === 0) {
    throw new Error('Invalid project backup JSON file.');
  }

  const now = Date.now();
  const restoredId = candidate.id || `flow-proj-${now}`;
  const timeline = candidate.timeline.map((s, idx) => ({
    ...createDefaultShot(),
    ...s,
    id: s.id || `shot-${now}-${idx}`,
    renderedVideoKey: undefined,
    renderedMimeType: undefined,
  }));

  return {
    id: restoredId,
    name: candidate.name?.trim() || 'Restored Project',
    engineMode: candidate.engineMode === 'companion' ? 'companion' : 'local',
    companionModel: candidate.companionModel === 'omni-flash-1.2' ? 'omni-flash-1.2' : 'veo-3.1',
    companionWebhookUrl: candidate.companionWebhookUrl || '',
    dailyCreditsUsed: Number(candidate.dailyCreditsUsed) || 0,
    dailyCreditsDate: getTodayDateStamp(),
    ingredients: Array.isArray(candidate.ingredients) ? candidate.ingredients : [],
    timeline,
    activeShotId: timeline.some((s) => s.id === candidate.activeShotId)
      ? (candidate.activeShotId as string)
      : timeline[0].id,
    createdAt: Number(candidate.createdAt) || now,
    updatedAt: now,
  };
}
