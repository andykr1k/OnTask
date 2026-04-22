import { app } from 'electron';
import path from 'node:path';
import {
  AppSnapshot,
  DEFAULT_OPENAI_MODEL,
  OverlayPayload,
  Settings,
  SettingsPatch,
  TaskDraft,
  TaskPatch
} from '@shared/types';
import { DatabaseClient } from '@main/services/database';
import { TaskService } from '@main/services/task-service';
import { SessionService } from '@main/services/session-service';
import { SettingsService } from '@main/services/settings-service';
import { SampleService } from '@main/services/sample-service';
import { PermissionsService } from '@main/services/permissions-service';
import { createPlatformCollector } from '@main/services/platform-collector';
import { OpenAICloudClassifier } from '@main/services/cloud-classifier';
import { MonitoringService } from '@main/services/monitoring-service';
import { WindowManager } from '@main/window-manager';
import { IPC_CHANNELS } from '@shared/ipc';

export class AppController {
  private readonly database = new DatabaseClient(path.join(app.getPath('userData'), 'ontask.sqlite'));
  private readonly taskService = new TaskService(this.database);
  private readonly sessionService = new SessionService(this.database);
  private readonly settingsService = new SettingsService(this.database);
  private readonly sampleService = new SampleService(this.database);
  private readonly permissionsService = new PermissionsService();
  private readonly platformCollector = createPlatformCollector();
  private readonly cloudClassifier = new OpenAICloudClassifier();
  private readonly windowManager = new WindowManager(process.env.ELECTRON_RENDERER_URL);
  private readonly monitoring = new MonitoringService(
    {
      collector: this.platformCollector,
      cloudClassifier: this.cloudClassifier,
      sampleService: this.sampleService
    },
    {
      onTickComplete: async () => {
        await this.broadcastState();
      },
      onOverlay: async (payload) => {
        this.overlay = payload;
        if (payload) {
          this.windowManager.showOverlayWindow();
          this.scheduleOverlayHide(payload.sampleId);
        } else {
          this.windowManager.hideOverlayWindow();
        }
        await this.broadcastState();
      }
    }
  );

  private overlay: OverlayPayload | null = null;
  private overlayTimer: NodeJS.Timeout | null = null;

  async init(): Promise<void> {
    await this.database.init();
    await this.settingsService.init();
    const settings = await this.settingsService.getSettings();
    this.configureCloudClassifier(settings);

    this.windowManager.initTray({
      onClick: () => {
        this.windowManager.toggleTrayWindow();
        void this.broadcastState();
      },
      onOpenDashboard: () => {
        this.windowManager.showDashboardWindow();
        void this.broadcastState();
      },
      onOpenOnboarding: () => {
        this.windowManager.showOnboardingWindow();
        void this.broadcastState();
      },
      onOpenSettings: () => {
        this.windowManager.showSettingsWindow();
        void this.broadcastState();
      },
      onQuit: () => {
        app.quit();
      }
    });

    const session = await this.sessionService.getCurrentSession();
    if (session) {
      await this.monitoring.start(session.id, settings, () => this.taskService.listTasks());
    }

    const permissions = this.permissionsService.getStatus();
    if (!this.hasRequiredPermissions(permissions)) {
      this.windowManager.showOnboardingWindow();
    }
  }

  async shutdown(): Promise<void> {
    this.monitoring.stop();
    await this.database.close();
  }

  async getSnapshot(): Promise<AppSnapshot> {
    const tasks = await this.taskService.listTasks();
    const [currentSession, settings, dashboard] = await Promise.all([
      this.sessionService.getCurrentSession(),
      this.settingsService.getSettings(),
      this.sampleService.getDashboard(tasks)
    ]);

    return {
      tasks,
      currentSession,
      settings,
      permissions: this.permissionsService.getStatus(),
      dashboard,
      overlay: this.overlay
    };
  }

  async createTask(draft: TaskDraft): Promise<void> {
    if (!draft.title.trim()) {
      return;
    }

    await this.taskService.createTask(draft);
    await this.broadcastState();
  }

  async updateTask(id: string, patch: TaskPatch): Promise<void> {
    await this.taskService.updateTask(id, patch);
    await this.broadcastState();
  }

  async archiveTask(id: string): Promise<void> {
    await this.taskService.archiveTask(id);
    await this.broadcastState();
  }

  async startSession(): Promise<void> {
    const hasTasks = await this.taskService.hasActiveTasks();
    if (!hasTasks) {
      return;
    }

    const permissions = this.permissionsService.getStatus();
    if (!this.hasRequiredPermissions(permissions)) {
      this.windowManager.showOnboardingWindow();
      await this.broadcastState();
      return;
    }

    const session = await this.sessionService.startSession();
    const settings = await this.settingsService.getSettings();
    await this.monitoring.start(session.id, settings, () => this.taskService.listTasks());
    await this.broadcastState();
  }

  async stopSession(): Promise<void> {
    await this.sessionService.stopCurrentSession();
    this.monitoring.stop();
    this.clearOverlay();
    await this.broadcastState();
  }

  async updateSettings(patch: SettingsPatch): Promise<void> {
    const settings = await this.settingsService.updateSettings(patch);
    this.configureCloudClassifier(settings);
    await this.monitoring.reconfigure(settings);
    await this.broadcastState();
  }

  async manualCategorizeSample(sampleId: string, taskId: string): Promise<void> {
    const sample = await this.sampleService.manualCategorize(sampleId, taskId);
    if (sample) {
      await this.sampleService.learnRule(taskId, sample.appName, sample.windowTitle);
    }
    this.clearOverlay(sampleId);
    await this.broadcastState();
  }

  async dismissOverlay(sampleId: string): Promise<void> {
    this.clearOverlay(sampleId);
    await this.broadcastState();
  }

  async openDashboard(): Promise<void> {
    this.windowManager.showDashboardWindow();
    await this.broadcastState();
  }

  async openOnboarding(): Promise<void> {
    this.windowManager.showOnboardingWindow();
    await this.broadcastState();
  }

  async openSettings(): Promise<void> {
    this.windowManager.showSettingsWindow();
    await this.broadcastState();
  }

  async requestAccessibilityAccess(): Promise<void> {
    const granted = this.permissionsService.requestAccessibilityAccess();
    if (!granted) {
      await this.permissionsService.openAccessibilitySettings();
    }
    await this.broadcastState();
  }

  async requestScreenRecordingAccess(): Promise<void> {
    try {
      await this.platformCollector.captureScreen();
    } catch {
      // A failed capture still helps surface the macOS permission state.
    }

    const permissions = this.permissionsService.getStatus();
    if (permissions.screenRecording !== 'granted') {
      await this.permissionsService.openScreenRecordingSettings();
    }
    await this.broadcastState();
  }

  async openAccessibilitySettings(): Promise<void> {
    await this.permissionsService.openAccessibilitySettings();
    await this.broadcastState();
  }

  async openScreenRecordingSettings(): Promise<void> {
    await this.permissionsService.openScreenRecordingSettings();
    await this.broadcastState();
  }

  async refreshPermissions(): Promise<void> {
    await this.broadcastState();
  }

  private async broadcastState(): Promise<void> {
    const snapshot = await this.getSnapshot();
    for (const window of this.windowManager.getWindows()) {
      if (!window.isDestroyed()) {
        window.webContents.send(IPC_CHANNELS.subscribeState, snapshot);
      }
    }
  }

  private scheduleOverlayHide(sampleId: string): void {
    if (this.overlayTimer) {
      clearTimeout(this.overlayTimer);
    }

    this.overlayTimer = setTimeout(() => {
      this.clearOverlay(sampleId);
      void this.broadcastState();
    }, 15_000);
  }

  private clearOverlay(sampleId?: string): void {
    if (sampleId && this.overlay?.sampleId !== sampleId) {
      return;
    }

    if (this.overlayTimer) {
      clearTimeout(this.overlayTimer);
      this.overlayTimer = null;
    }

    this.overlay = null;
    this.windowManager.hideOverlayWindow();
  }

  private configureCloudClassifier(settings: Settings): void {
    this.cloudClassifier.updateConfig({
      apiKey: settings.openAIApiKey || process.env.OPENAI_API_KEY,
      model: settings.openAIModel || process.env.OPENAI_MODEL || DEFAULT_OPENAI_MODEL
    });
  }

  private hasRequiredPermissions(permissions: AppSnapshot['permissions']): boolean {
    return permissions.screenRecording === 'granted' && permissions.activeWindow === 'granted';
  }
}
