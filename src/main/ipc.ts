import { ipcMain } from 'electron';
import { AppController } from '@main/app-controller';
import { IPC_CHANNELS } from '@shared/ipc';

export const registerIpc = (controller: AppController): void => {
  ipcMain.handle(IPC_CHANNELS.getSnapshot, () => controller.getSnapshot());
  ipcMain.handle(IPC_CHANNELS.createTask, (_event, draft) => controller.createTask(draft));
  ipcMain.handle(IPC_CHANNELS.updateTask, (_event, id, patch) => controller.updateTask(id, patch));
  ipcMain.handle(IPC_CHANNELS.archiveTask, (_event, id) => controller.archiveTask(id));
  ipcMain.handle(IPC_CHANNELS.startSession, () => controller.startSession());
  ipcMain.handle(IPC_CHANNELS.stopSession, () => controller.stopSession());
  ipcMain.handle(IPC_CHANNELS.updateSettings, (_event, patch) => controller.updateSettings(patch));
  ipcMain.handle(IPC_CHANNELS.manualCategorizeSample, (_event, sampleId, taskId) =>
    controller.manualCategorizeSample(sampleId, taskId)
  );
  ipcMain.handle(IPC_CHANNELS.dismissOverlay, (_event, sampleId) =>
    controller.dismissOverlay(sampleId)
  );
  ipcMain.handle(IPC_CHANNELS.openDashboard, () => controller.openDashboard());
  ipcMain.handle(IPC_CHANNELS.openOnboarding, () => controller.openOnboarding());
  ipcMain.handle(IPC_CHANNELS.openSettings, () => controller.openSettings());
  ipcMain.handle(IPC_CHANNELS.requestAccessibilityAccess, () =>
    controller.requestAccessibilityAccess()
  );
  ipcMain.handle(IPC_CHANNELS.requestScreenRecordingAccess, () =>
    controller.requestScreenRecordingAccess()
  );
  ipcMain.handle(IPC_CHANNELS.openAccessibilitySettings, () =>
    controller.openAccessibilitySettings()
  );
  ipcMain.handle(IPC_CHANNELS.openScreenRecordingSettings, () =>
    controller.openScreenRecordingSettings()
  );
  ipcMain.handle(IPC_CHANNELS.refreshPermissions, () => controller.refreshPermissions());
};
