import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  deleteUser,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signOut,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import { WifiOff } from 'lucide-react';
import { AhiSplashScreen } from './components/AhiLoaders';
import {
  CurvedFrostedSidebar,
  type SidebarSectionId,
} from './components/CurvedFrostedSidebar';
import { AccountSettingsModal } from './components/InfoAndTurboModal';
import { ProfileModal } from './components/ProfileModal';
import { DEFAULT_SHOW_BIBLE, SEED_CHARACTERS, SEED_PROJECTS } from './data/seedData';
import { auth } from './firebase';
import { useOnlineStatus } from './hooks/usePWAInstall';
import {
  deleteCloudCharacter,
  deleteCloudCreation,
  deleteCloudProject,
  deleteCloudWorkspace,
  ensureUserWorkspaceProfile,
  saveCloudCharacter,
  saveCloudCreation,
  saveCloudProject,
  saveCloudShowBible,
  subscribeToCloudWorkspace,
  updateUserWorkspaceDisplayName,
} from './services/workspaceStorage';
import type {
  CharacterProfile,
  GeminiVoiceName,
  ShowBible,
  StudioCreation,
  VideoProject,
  VoiceClip,
} from './types/studio';
import {
  exportAllProjectsAsAhiFile,
  exportProjectAsAhiFile,
  parseAhiProjectFile,
} from './utils/ahiProjectFile';
import {
  loadStudioPreferences,
  saveStudioPreferences,
  type StudioPreferences,
} from './utils/studioPreferences';
import { AiDirectorView } from './views/AiDirectorView';
import { BackgroundRemoverView } from './views/BackgroundRemoverView';
import { CinemaStudioView } from './views/CinemaStudioView';
import { FlowStudioView } from './views/FlowStudioView';
import { SimpleCharactersView } from './views/SimpleCharactersView';
import {
  type CreatePresetPayload,
  SimpleCreateView,
} from './views/SimpleCreateView';
import { SimpleProjectsView } from './views/SimpleProjectsView';
import { StoryEpisodesView } from './views/StoryEpisodesView';
import { VoiceMusicStudioView } from './views/VoiceMusicStudioView';

const STORAGE_KEYS = {
  projects: 'ahi_studio_projects_v1',
  characters: 'ahi_studio_characters_v1',
  creations: 'ahi_studio_creations_v1',
  showBible: 'ahi_studio_show_bible_v1',
  voiceClips: 'ahi_studio_voice_clips_v1',
  activeProjectId: 'ahi_studio_active_project_v1',
} as const;

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const isOnline = useOnlineStatus();

  const [authUser, setAuthUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [displayName, setDisplayName] = useState('Creator');

  const [preferences, setPreferences] = useState<StudioPreferences>(() =>
    loadStudioPreferences()
  );
  const [splashVisible, setSplashVisible] = useState(() =>
    loadStudioPreferences().playStartupIntro
  );
  const [splashFading, setSplashFading] = useState(false);

  const [activeSection, setActiveSection] = useState<SidebarSectionId>('cinema-studio');
  const [sidebarExpanded, setSidebarExpanded] = useState(false);
  const [storyInitialStep, setStoryInitialStep] = useState<1 | 2 | 3>(1);

  const [profileOpen, setProfileOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [projects, setProjects] = useState<VideoProject[]>(() =>
    readLocalJson<VideoProject[]>(STORAGE_KEYS.projects, SEED_PROJECTS)
  );
  const [activeProjectId, setActiveProjectId] = useState<string>(() => {
    const saved = readLocalJson<string>(STORAGE_KEYS.activeProjectId, '');
    return saved || SEED_PROJECTS[0].id;
  });
  const [characters, setCharacters] = useState<CharacterProfile[]>(() =>
    readLocalJson<CharacterProfile[]>(STORAGE_KEYS.characters, SEED_CHARACTERS)
  );
  const [creations, setCreations] = useState<StudioCreation[]>(() =>
    readLocalJson<StudioCreation[]>(STORAGE_KEYS.creations, [])
  );
  const [showBible, setShowBible] = useState<ShowBible>(() =>
    readLocalJson<ShowBible>(STORAGE_KEYS.showBible, DEFAULT_SHOW_BIBLE)
  );
  const [voiceClips, setVoiceClips] = useState<VoiceClip[]>(() =>
    readLocalJson<VoiceClip[]>(STORAGE_KEYS.voiceClips, [])
  );

  const [preselectedCharacter, setPreselectedCharacter] =
    useState<CharacterProfile | null>(null);
  const [pendingCreatePreset, setPendingCreatePreset] =
    useState<CreatePresetPayload | null>(null);
  const [workspaceNotice, setWorkspaceNotice] = useState<string | null>(null);

  // Startup calligraphy reveal timer
  useEffect(() => {
    if (!splashVisible) return;
    const fadeTimer = window.setTimeout(() => setSplashFading(true), 2100);
    const hideTimer = window.setTimeout(() => {
      setSplashVisible(false);
      setSplashFading(false);
    }, 2600);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, [splashVisible]);

  // Firebase Auth & Cloud Workspace Real-Time Sync
  useEffect(() => {
    let unsubCloud: (() => void) | null = null;
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);

      if (unsubCloud) {
        unsubCloud();
        unsubCloud = null;
      }

      if (!user) {
        setDisplayName('Creator');
        return;
      }

      void ensureUserWorkspaceProfile(user)
        .then((profile) => {
          setDisplayName(profile.displayName || 'Creator');
        })
        .catch(() => {
          setDisplayName(user.displayName || user.email?.split('@')[0] || 'Creator');
        });

      unsubCloud = subscribeToCloudWorkspace(user.uid, {
        onProjects: (cloudProjects) => {
          if (cloudProjects.length > 0) {
            setProjects(cloudProjects);
            setActiveProjectId((curr) =>
              cloudProjects.some((p) => p.id === curr) ? curr : cloudProjects[0].id
            );
          }
        },
        onCharacters: (cloudChars) => {
          if (cloudChars.length > 0) {
            setCharacters(cloudChars);
          }
        },
        onCreations: (cloudCreations) => {
          setCreations(cloudCreations);
        },
        onShowBible: (cloudBible) => {
          setShowBible(cloudBible);
        },
      });
    });

    return () => {
      unsubAuth();
      if (unsubCloud) unsubCloud();
    };
  }, []);

  // Keep local fallback snapshots up to date
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.projects, JSON.stringify(projects));
    } catch {
      // ignore quota errors
    }
  }, [projects]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.activeProjectId, JSON.stringify(activeProjectId));
    } catch {
      // ignore
    }
  }, [activeProjectId]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.characters, JSON.stringify(characters));
    } catch {
      // ignore
    }
  }, [characters]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.creations, JSON.stringify(creations.slice(0, 40)));
    } catch {
      // ignore
    }
  }, [creations]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.showBible, JSON.stringify(showBible));
    } catch {
      // ignore
    }
  }, [showBible]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.voiceClips, JSON.stringify(voiceClips.slice(0, 20)));
    } catch {
      // ignore
    }
  }, [voiceClips]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? projects[0] ?? SEED_PROJECTS[0],
    [projects, activeProjectId]
  );

  const handleSelectSection = useCallback((section: SidebarSectionId) => {
    setActiveSection(section);
    if (section === 'text-to-image') {
      setPendingCreatePreset({ mode: 'image' });
    } else if (section === 'text-to-video') {
      setPendingCreatePreset({ mode: 'video' });
    } else if (section === 'image-to-video') {
      setPendingCreatePreset({ mode: 'video', openAttachPicker: true });
    }
  }, []);

  const handleUpdateProject = useCallback(
    (updated: VideoProject) => {
      setProjects((prev) =>
        prev.map((p) => (p.id === updated.id ? updated : p))
      );
      if (authUser) {
        void saveCloudProject(authUser.uid, updated, true).catch(() => undefined);
      }
    },
    [authUser]
  );

  const handleCreateProject = useCallback(
    (created: VideoProject) => {
      setProjects((prev) => [created, ...prev.filter((p) => p.id !== created.id)]);
      setActiveProjectId(created.id);
      if (authUser) {
        void saveCloudProject(authUser.uid, created, false).catch(() => undefined);
      }
    },
    [authUser]
  );

  const handleDeleteProject = useCallback(
    (projectId: string) => {
      setProjects((prev) => {
        if (prev.length <= 1) return prev;
        const remaining = prev.filter((p) => p.id !== projectId);
        if (activeProjectId === projectId && remaining[0]) {
          setActiveProjectId(remaining[0].id);
        }
        return remaining;
      });
      if (authUser) {
        void deleteCloudProject(authUser.uid, projectId).catch(() => undefined);
      }
    },
    [activeProjectId, authUser]
  );

  const handleAddCharacter = useCallback(
    (char: CharacterProfile) => {
      setCharacters((prev) => [char, ...prev.filter((c) => c.id !== char.id)]);
      if (authUser) {
        void saveCloudCharacter(authUser.uid, char, false).catch(() => undefined);
      }
    },
    [authUser]
  );

  const handleUpdateCharacter = useCallback(
    (char: CharacterProfile) => {
      setCharacters((prev) => prev.map((c) => (c.id === char.id ? char : c)));
      if (authUser) {
        void saveCloudCharacter(authUser.uid, char, true).catch(() => undefined);
      }
    },
    [authUser]
  );

  const handleDeleteCharacter = useCallback(
    (characterId: string) => {
      setCharacters((prev) => prev.filter((c) => c.id !== characterId));
      if (authUser) {
        void deleteCloudCharacter(authUser.uid, characterId).catch(() => undefined);
      }
    },
    [authUser]
  );

  const handleSaveCreation = useCallback(
    (creation: StudioCreation) => {
      setCreations((prev) => [creation, ...prev.filter((c) => c.id !== creation.id)]);
      if (authUser) {
        void saveCloudCreation(authUser.uid, creation).catch(() => undefined);
      }
    },
    [authUser]
  );

  const handleDeleteCreation = useCallback(
    (creationId: string) => {
      setCreations((prev) => prev.filter((c) => c.id !== creationId));
      if (authUser) {
        void deleteCloudCreation(authUser.uid, creationId).catch(() => undefined);
      }
    },
    [authUser]
  );

  const handleUpdateShowBible = useCallback(
    (bible: ShowBible) => {
      setShowBible(bible);
      if (authUser) {
        void saveCloudShowBible(authUser.uid, bible).catch(() => undefined);
      }
    },
    [authUser]
  );

  const handleAddClipToEpisode = useCallback(
    (clip: { videoUrl: string; prompt: string; dialogue?: string }) => {
      const nextNum = activeProject.scenes.length + 1;
      const newScene = {
        id: `scene-${Date.now()}`,
        sceneNumber: nextNum,
        title: `Scene ${nextNum} · Studio Clip`,
        durationSeconds: 6,
        cameraAngle: 'Medium Cinematic Shot',
        cameraMotion: 'Auto' as const,
        lightingMood: 'Warm atmospheric cinema lighting',
        actionDescription: clip.prompt,
        visualPrompt: clip.prompt,
        narration: clip.dialogue || '',
        dialogueLines: [],
        sfxCue: 'Ambient studio mix',
        transition: 'Smooth Cut',
        generatedVideoUrl: clip.videoUrl,
        generatedVideoMode: 'text-to-video' as const,
      };
      handleUpdateProject({
        ...activeProject,
        scenes: [...activeProject.scenes, newScene],
        updatedAt: new Date().toISOString(),
      });
      setWorkspaceNotice(`Added rendered clip as Scene ${nextNum} in "${activeProject.title}".`);
      window.setTimeout(() => setWorkspaceNotice(null), 3500);
    },
    [activeProject, handleUpdateProject]
  );

  const handleImportAhiFile = useCallback(
    (file: File) => {
      void parseAhiProjectFile(file)
        .then(({ project, castCharacters }) => {
          handleCreateProject({
            ...project,
            id: project.id || `proj-${Date.now()}`,
            updatedAt: new Date().toISOString(),
          });
          castCharacters.forEach((char) => handleAddCharacter(char));
          setActiveSection('story');
          setWorkspaceNotice(`Loaded "${project.title}" from .ahi backup.`);
          window.setTimeout(() => setWorkspaceNotice(null), 3500);
        })
        .catch((err) => {
          setWorkspaceNotice(
            err instanceof Error ? err.message : 'Could not parse .ahi project file.'
          );
          window.setTimeout(() => setWorkspaceNotice(null), 4000);
        });
    },
    [handleAddCharacter, handleCreateProject]
  );

  const handleUpdateDisplayName = useCallback(
    async (nextName: string) => {
      setDisplayName(nextName);
      if (authUser) {
        await updateProfile(authUser, { displayName: nextName }).catch(() => undefined);
        await updateUserWorkspaceDisplayName(
          authUser.uid,
          nextName,
          authUser.photoURL || ''
        );
      }
    },
    [authUser]
  );

  const handleSendPasswordReset = useCallback(async () => {
    if (!authUser?.email) {
      throw new Error('No email address is linked to this account.');
    }
    await sendPasswordResetEmail(auth, authUser.email);
    return authUser.email;
  }, [authUser]);

  const handleDownloadAllProjects = useCallback(async () => {
    exportAllProjectsAsAhiFile(projects, characters, showBible);
    return projects.length;
  }, [projects, characters, showBible]);

  const handleDeleteAccount = useCallback(async () => {
    if (!authUser) return;
    await deleteCloudWorkspace(authUser.uid);
    await deleteUser(authUser);
  }, [authUser]);

  const handleLogoutClick = useCallback(() => {
    if (authUser) {
      void signOut(auth).catch(() => undefined);
    } else {
      setProfileOpen(true);
    }
  }, [authUser]);

  const isCreateMode =
    activeSection === 'create' ||
    activeSection === 'text-to-image' ||
    activeSection === 'text-to-video' ||
    activeSection === 'image-to-video';

  return (
    <div className="min-h-screen bg-[#07090E] text-[#F8FAFC] relative overflow-x-hidden">
      <AhiSplashScreen
        visible={splashVisible}
        fadingOut={splashFading}
        statusLabel={authReady ? 'Preparing your studio workspace...' : 'Connecting workspace...'}
        onSkip={() => {
          setSplashFading(true);
          window.setTimeout(() => setSplashVisible(false), 300);
        }}
      />

      <CurvedFrostedSidebar
        activeSection={activeSection}
        authUser={authUser}
        displayName={displayName}
        turboLive={false}
        onSelectSection={handleSelectSection}
        onOpenProfile={() => setProfileOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onLogout={handleLogoutClick}
        onExpandedChange={setSidebarExpanded}
      />

      <main
        className={`transition-[padding] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] min-h-screen pt-4 sm:pt-6 pr-3 sm:pr-6 ${
          sidebarExpanded ? 'pl-[86px] md:pl-[284px]' : 'pl-[86px] sm:pl-[96px]'
        }`}
      >
        {workspaceNotice && (
          <div className="max-w-5xl mx-auto mb-4 rounded-xl bg-[rgba(17,22,33,0.88)] border border-[#2DD4BF]/40 px-4 py-2.5 text-xs text-[#F8FAFC] flex items-center justify-between gap-3">
            <span>{workspaceNotice}</span>
            <button
              type="button"
              onClick={() => setWorkspaceNotice(null)}
              className="text-[#94A3B8] hover:text-white cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {activeSection === 'cinema-studio' && (
          <CinemaStudioView sidebarExpanded={sidebarExpanded} />
        )}

        {activeSection === 'director' && (
          <AiDirectorView
            activeProject={activeProject}
            characters={characters}
            creations={creations}
            showBible={showBible}
            onAddCharacter={handleAddCharacter}
            onUpdateProject={handleUpdateProject}
            onCreateProject={handleCreateProject}
            onLaunchCreate={(preset, targetSection) => {
              setPendingCreatePreset(preset);
              setActiveSection(targetSection ?? 'create');
            }}
            onNavigateSection={(section) => handleSelectSection(section)}
            onExportBackup={() => exportAllProjectsAsAhiFile(projects, characters, showBible)}
          />
        )}

        {isCreateMode && (
          <SimpleCreateView
            characters={characters}
            creations={creations}
            preselectedCharacter={preselectedCharacter}
            onClearPreselectedCharacter={() => setPreselectedCharacter(null)}
            pendingPreset={pendingCreatePreset}
            onClearPendingPreset={() => setPendingCreatePreset(null)}
            onSaveCreation={handleSaveCreation}
            onAddClipToEpisode={handleAddClipToEpisode}
            sidebarExpanded={sidebarExpanded}
            defaultAspectRatio={preferences.defaultAspectRatio}
          />
        )}

        {activeSection === 'background-remover' && (
          <BackgroundRemoverView
            onSendToImageGenerator={(payload) => {
              setPendingCreatePreset({
                mode: 'image',
                aspectRatio: payload.aspectRatio === '9:16' ? '9:16' : payload.aspectRatio === '1:1' ? '1:1' : '16:9',
                referenceItem: {
                  id: `bgrem-${Date.now()}`,
                  imageUrl: payload.imageUrl,
                  originalImageUrl: payload.originalImageUrl,
                  label: payload.label,
                  role: 'Character',
                  backgroundRemoved: true,
                },
              });
              setActiveSection('text-to-image');
            }}
            onSendToVideoGenerator={(payload) => {
              setPendingCreatePreset({
                mode: 'video',
                aspectRatio: payload.aspectRatio === '9:16' ? '9:16' : payload.aspectRatio === '1:1' ? '1:1' : '16:9',
                referenceItem: {
                  id: `bgrem-${Date.now()}`,
                  imageUrl: payload.imageUrl,
                  originalImageUrl: payload.originalImageUrl,
                  label: payload.label,
                  role: 'Character',
                  backgroundRemoved: true,
                },
              });
              setActiveSection('image-to-video');
            }}
          />
        )}

        {activeSection === 'story' && (
          <StoryEpisodesView
            activeProject={activeProject}
            projects={projects}
            characters={characters}
            showBible={showBible}
            initialStep={storyInitialStep}
            defaultAspectRatio={preferences.defaultAspectRatio}
            onUpdateProject={handleUpdateProject}
            onCreateProject={handleCreateProject}
            onSelectProject={setActiveProjectId}
            onUpdateShowBible={handleUpdateShowBible}
          />
        )}

        {activeSection === 'flow-scenebuilder' && <FlowStudioView embedded />}

        {activeSection === 'characters' && (
          <SimpleCharactersView
            characters={characters}
            onAddCharacter={handleAddCharacter}
            onUpdateCharacter={handleUpdateCharacter}
            onDeleteCharacter={handleDeleteCharacter}
            onUseInCreate={(char) => {
              setPreselectedCharacter(char);
              setActiveSection('create');
            }}
          />
        )}

        {activeSection === 'voice' && (
          <VoiceMusicStudioView
            activeProject={activeProject}
            characters={characters}
            voiceClips={voiceClips}
            onAddVoiceClip={(clip) => setVoiceClips((prev) => [clip, ...prev])}
            onAttachVoiceToScene={(
              sceneId: string,
              audioBase64: string,
              voiceName: GeminiVoiceName
            ) => {
              handleUpdateProject({
                ...activeProject,
                scenes: activeProject.scenes.map((s) =>
                  s.id === sceneId
                    ? { ...s, voiceAudioBase64: audioBase64, voiceName }
                    : s
                ),
                updatedAt: new Date().toISOString(),
              });
            }}
            onUpdateProject={handleUpdateProject}
          />
        )}

        {activeSection === 'projects' && (
          <SimpleProjectsView
            projects={projects}
            creations={creations}
            activeProjectId={activeProject.id}
            onOpenStory={(projectId, step) => {
              setActiveProjectId(projectId);
              setStoryInitialStep(step ?? 1);
              setActiveSection('story');
            }}
            onCreateNewStory={() => {
              setStoryInitialStep(1);
              setActiveSection('story');
            }}
            onDeleteProject={handleDeleteProject}
            onExportAhiProject={(projectId) => {
              const target = projects.find((p) => p.id === projectId);
              if (target) exportProjectAsAhiFile(target, characters);
            }}
            onImportAhiFile={handleImportAhiFile}
            onOpenCreationInCreate={(creation) => {
              setPendingCreatePreset({
                mode: creation.mode,
                prompt: creation.prompt,
                style: creation.style,
                aspectRatio: creation.aspectRatio,
                resultUrl: creation.mediaUrl,
              });
              setActiveSection('create');
            }}
            onDeleteCreation={handleDeleteCreation}
          />
        )}
      </main>

      <ProfileModal
        isOpen={profileOpen}
        authUser={authUser}
        displayName={displayName}
        projectCount={projects.length}
        characterCount={characters.length}
        creationCount={creations.length}
        onClose={() => setProfileOpen(false)}
        onUpdateDisplayName={handleUpdateDisplayName}
        onExportBackup={() => exportAllProjectsAsAhiFile(projects, characters, showBible)}
        onImportBackup={handleImportAhiFile}
      />

      <AccountSettingsModal
        isOpen={settingsOpen}
        authUser={authUser}
        displayName={displayName}
        preferences={preferences}
        projectCount={projects.length}
        onClose={() => setSettingsOpen(false)}
        onUpdateDisplayName={handleUpdateDisplayName}
        onSendPasswordReset={handleSendPasswordReset}
        onUpdatePreferences={(next) => {
          setPreferences(next);
          saveStudioPreferences(next);
        }}
        onDownloadAllProjects={handleDownloadAllProjects}
        onDeleteAccount={handleDeleteAccount}
      />

      {!isOnline && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-xl bg-[#0C1018] border border-amber-400/40 px-3.5 py-2 text-xs font-medium text-amber-200"
        >
          <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>Offline Mode — Local Engine &amp; Saved Projects active</span>
        </div>
      )}
    </div>
  );
}
