import { useState } from 'react';
import {
  Download,
  FolderOpen,
  Lock,
  Plus,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import type { FlowProject, PinSecurityState } from '../types/flowStudio';

interface PinLockGateProps {
  pinState: PinSecurityState;
  onVerify: (pin: string) => Promise<boolean>;
  onResetVault: () => Promise<void>;
}

export function PinLockGate({ pinState, onVerify, onResetVault }: PinLockGateProps) {
  const [pinInput, setPinInput] = useState('');
  const [error, setError] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const ok = await onVerify(pinInput);
    if (!ok) {
      setError('Incorrect PIN. Please try again.');
      setPinInput('');
    }
  };

  if (!pinState.enabled) return null;

  return (
    <div className="fixed inset-0 z-50 bg-[#05070B]/95 backdrop-blur-xl flex items-center justify-center p-4">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-sm bg-[#0C1018] border border-white/15 rounded-2xl p-6 space-y-4"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-400/15 border border-cyan-400/40 flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5 text-cyan-300" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-100">Private Studio Locked</h2>
            <p className="text-xs text-slate-400">
              Enter your local PIN to unlock on-device projects.
            </p>
          </div>
        </div>

        <input
          type="password"
          inputMode="numeric"
          autoFocus
          maxLength={8}
          value={pinInput}
          onChange={(e) => setPinInput(e.target.value.replace(/[^0-9]/g, ''))}
          placeholder="Enter 4-8 digit PIN"
          className="w-full min-h-[46px] bg-[#07090E] border border-white/15 focus:border-cyan-400 rounded-xl px-4 text-center text-base font-mono tracking-[0.35em] text-slate-100 focus:outline-none"
        />

        {error && <p className="text-xs text-red-300">{error}</p>}

        <button
          type="submit"
          className="w-full min-h-[46px] rounded-xl bg-cyan-400 hover:bg-cyan-300 text-[#07090E] text-xs font-bold cursor-pointer"
        >
          Unlock Studio
        </button>

        <div className="pt-2 border-t border-white/10">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="w-full text-xs text-slate-500 hover:text-slate-300 cursor-pointer py-1"
            >
              Forgot PIN? Erase local vault &amp; reset
            </button>
          ) : (
            <div className="space-y-2 text-xs">
              <p className="text-amber-300">
                This clears all local IndexedDB projects and removes the PIN.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[38px] rounded-lg bg-[#07090E] border border-white/10 text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void onResetVault()}
                  className="min-h-[38px] rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold cursor-pointer"
                >
                  Erase &amp; Reset
                </button>
              </div>
            </div>
          )}
        </div>
      </form>
    </div>
  );
}

interface VaultAndPinModalProps {
  isOpen: boolean;
  onClose: () => void;
  projects: FlowProject[];
  activeProject: FlowProject;
  pinState: PinSecurityState;
  onSelectProject: (id: string) => void;
  onCreateProject: () => void;
  onDeleteProject: (id: string) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onEnablePin: (pin: string) => Promise<void>;
  onDisablePin: () => Promise<void>;
  onLockNow: () => void;
}

export function VaultAndPinModal({
  isOpen,
  onClose,
  projects,
  activeProject,
  pinState,
  onSelectProject,
  onCreateProject,
  onDeleteProject,
  onExportBackup,
  onImportBackup,
  onEnablePin,
  onDisablePin,
  onLockNow,
}: VaultAndPinModalProps) {
  const [newPin, setNewPin] = useState('');
  const [pinMsg, setPinMsg] = useState('');

  if (!isOpen) return null;

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinMsg('');
    try {
      await onEnablePin(newPin);
      setNewPin('');
      setPinMsg('Local PIN enabled on this device.');
    } catch (err) {
      setPinMsg(err instanceof Error ? err.message : 'Enter 4-8 digits.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl bg-[#0C1018] border border-white/15 rounded-2xl overflow-hidden max-h-[88vh] flex flex-col">
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Private Device Vault &amp; Security
            </h2>
            <p className="text-xs text-slate-400">
              All media stays in IndexedDB on this browser with zero cloud uploads.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close vault modal"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-6 text-xs">
          {/* Backup & Restore */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-200">
              JSON Project Backup &amp; Restore
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onExportBackup}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-[#07090E] font-bold cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Export Active Project JSON</span>
              </button>

              <label className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#07090E] border border-white/15 hover:border-cyan-400/50 text-slate-200 font-semibold cursor-pointer">
                <Upload className="w-4 h-4 text-cyan-300" />
                <span>Restore Backup JSON</span>
                <input
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onImportBackup(file);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>

          {/* Local Projects List */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-200">
                On-Device Projects ({projects.length})
              </h3>
              <button
                type="button"
                onClick={onCreateProject}
                className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#07090E] border border-cyan-400/40 text-cyan-300 font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Project</span>
              </button>
            </div>

            <div className="space-y-2">
              {projects.map((proj) => {
                const isCurrent = proj.id === activeProject.id;
                return (
                  <div
                    key={proj.id}
                    className={`flex items-center justify-between gap-3 p-3 rounded-xl border ${
                      isCurrent
                        ? 'bg-[#111927] border-cyan-400/55'
                        : 'bg-[#07090E] border-white/10'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectProject(proj.id);
                        onClose();
                      }}
                      className="flex-1 text-left min-w-0 cursor-pointer"
                    >
                      <div className="font-semibold text-slate-100 truncate flex items-center gap-2">
                        <FolderOpen className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                        <span className="truncate">{proj.name}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 font-mono tabular-nums">
                        {proj.timeline.length} shots · {proj.ingredients.length} ingredients
                      </div>
                    </button>

                    {projects.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteProject(proj.id)}
                        aria-label={`Delete ${proj.name}`}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Optional Local PIN Lock */}
          <div className="pt-4 border-t border-white/10 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {pinState.enabled ? (
                  <Lock className="w-4 h-4 text-emerald-400" />
                ) : (
                  <Unlock className="w-4 h-4 text-slate-400" />
                )}
                <span className="font-semibold text-slate-200">
                  Optional Local PIN Lock ({pinState.enabled ? 'Enabled' : 'Off'})
                </span>
              </div>
              {pinState.enabled && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onLockNow}
                    className="min-h-[36px] px-3 py-1 rounded-lg bg-[#07090E] border border-cyan-400/40 text-cyan-300 font-semibold cursor-pointer"
                  >
                    Lock Now
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void onDisablePin().then(() => setPinMsg('Local PIN removed.'));
                    }}
                    className="min-h-[36px] px-3 py-1 rounded-lg bg-[#07090E] border border-red-500/40 text-red-300 cursor-pointer"
                  >
                    Remove PIN
                  </button>
                </div>
              )}
            </div>

            <form onSubmit={(e) => void handleSavePin(e)} className="flex items-center gap-2">
              <input
                type="password"
                inputMode="numeric"
                maxLength={8}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder={pinState.enabled ? 'Set new 4-8 digit PIN' : 'Create 4-8 digit PIN'}
                className="flex-1 min-h-[42px] bg-[#07090E] border border-white/15 focus:border-cyan-400 rounded-xl px-3 text-xs font-mono text-slate-100 focus:outline-none"
              />
              <button
                type="submit"
                className="min-h-[42px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-slate-100 font-semibold cursor-pointer"
              >
                {pinState.enabled ? 'Update PIN' : 'Enable PIN'}
              </button>
            </form>
            {pinMsg && <p className="text-[11px] text-emerald-300">{pinMsg}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
