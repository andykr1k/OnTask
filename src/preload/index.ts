import { contextBridge, ipcRenderer } from 'electron';
import { IPC_CHANNELS } from '@shared/ipc';
import { AppSnapshot, SettingsPatch, TaskDraft, TaskPatch } from '@shared/types';

const api = {
  getSnapshot: (): Promise<AppSnapshot> => ipcRenderer.invoke(IPC_CHANNELS.getSnapshot),
  createTask: (draft: TaskDraft): Promise<void> => ipcRenderer.invoke(IPC_CHANNELS.createTask, draft),
  updateTask: (id: string, patch: TaskPatch): Promise<void> =>
    ipcRenderer.invoke(IPC_CHANNELS.updateTask, id, patch),
  archiveTask: (id: string): Promise<void> => ipcRenderer.invoke(IPC_CHANNELS.archiveTask, id),
  startSession: (): Promise<void> => ipcRenderer.invoke(IPC_CHANNELS.startSession),
  stopSession: (): Promise<void> => ipcRenderer.invoke(IPC_CHANNELS.stopSession),
  updateSettings: (patch: SettingsPatch): Promise<void> =>
    ipcRenderer.invoke(IPC_CHANNELS.updateSettings, patch),
  manualCategorizeSample: (sampleId: string, taskId: string): Promise<void> =>
    ipcRenderer.invoke(IPC_CHANNELS.manualCategorizeSample, sampleId, taskId),
  dismissOverlay: (sampleId: string): Promise<void> =>
    ipcRenderer.invoke(IPC_CHANNELS.dismissOverlay, sampleId),
  openDashboard: (): Promise<void> => ipcRenderer.invoke(IPC_CHANNELS.openDashboard),
  openOnboarding: (): Promise<void> => ipcRenderer.invoke(IPC_CHANNELS.openOnboarding),
  openSettings: (): Promise<void> => ipcRenderer.invoke(IPC_CHANNELS.openSettings),
  requestAccessibilityAccess: (): Promise<void> =>
    ipcRenderer.invoke(IPC_CHANNELS.requestAccessibilityAccess),
  requestScreenRecordingAccess: (): Promise<void> =>
    ipcRenderer.invoke(IPC_CHANNELS.requestScreenRecordingAccess),
  openAccessibilitySettings: (): Promise<void> =>
    ipcRenderer.invoke(IPC_CHANNELS.openAccessibilitySettings),
  openScreenRecordingSettings: (): Promise<void> =>
    ipcRenderer.invoke(IPC_CHANNELS.openScreenRecordingSettings),
  refreshPermissions: (): Promise<void> => ipcRenderer.invoke(IPC_CHANNELS.refreshPermissions),
  subscribeState: (listener: (snapshot: AppSnapshot) => void): (() => void) => {
    const wrapped = (_event: Electron.IpcRendererEvent, snapshot: AppSnapshot) => listener(snapshot);
    ipcRenderer.on(IPC_CHANNELS.subscribeState, wrapped);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.subscribeState, wrapped);
    };
  }
};

contextBridge.exposeInMainWorld('onTaskApi', api);

declare global {
  interface Window {
    onTaskApi: typeof api;
  }
}
