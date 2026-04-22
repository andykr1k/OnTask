export type TaskPriority = 'high' | 'medium' | 'low';
export type SessionStatus = 'active' | 'completed';
export type AttentionStatus = 'on_task' | 'off_task' | 'uncertain';
export type ClassifierSource = 'local' | 'cloud' | 'manual';
export type PermissionState = 'granted' | 'denied' | 'not-determined' | 'unsupported';

export interface Task {
  id: string;
  title: string;
  priority: TaskPriority;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FocusSession {
  id: string;
  startedAt: string;
  endedAt: string | null;
  status: SessionStatus;
}

export interface AttentionSample {
  id: string;
  sessionId: string;
  capturedAt: string;
  appName: string;
  windowTitle: string;
  classifierSource: ClassifierSource;
  autoTaskId: string | null;
  finalTaskId: string | null;
  status: AttentionStatus;
  confidence: number;
  alertShown: boolean;
  rationale: string;
}

export interface LearnedRule {
  id: string;
  taskId: string;
  appName: string;
  windowTitlePattern: string;
  createdAt: string;
  lastUsedAt: string;
  matchCount: number;
}

export interface PermissionStatus {
  screenRecording: PermissionState;
  activeWindow: PermissionState;
}

export interface Settings {
  cloudClassifierEnabled: boolean;
  samplingIntervalSec: number;
  overlayEnabled: boolean;
}

export interface ActiveWindowInfo {
  appName: string;
  windowTitle: string;
}

export interface ClassificationContext {
  appName: string;
  windowTitle: string;
  screenshotBase64?: string;
  tasks: Task[];
  learnedRules: LearnedRule[];
}

export interface ClassificationResult {
  status: AttentionStatus;
  taskId: string | null;
  confidence: number;
  rationale: string;
  classifierSource: Exclude<ClassifierSource, 'manual'>;
}

export interface OverlayPayload {
  sampleId: string;
  status: AttentionStatus;
  appName: string;
  windowTitle: string;
  capturedAt: string;
  rationale: string;
}

export interface DaySummary {
  date: string;
  totalMinutes: number;
  onTaskMinutes: number;
  offTaskMinutes: number;
  uncertainMinutes: number;
}

export interface TaskBreakdown {
  taskId: string;
  title: string;
  priority: TaskPriority;
  minutes: number;
}

export interface DashboardSummary {
  totals: {
    totalMinutes: number;
    onTaskMinutes: number;
    offTaskMinutes: number;
    uncertainMinutes: number;
  };
  byDay: DaySummary[];
  byTask: TaskBreakdown[];
  recentSamples: AttentionSample[];
}

export interface AppSnapshot {
  tasks: Task[];
  currentSession: FocusSession | null;
  settings: Settings;
  permissions: PermissionStatus;
  dashboard: DashboardSummary;
  overlay: OverlayPayload | null;
}

export interface TaskDraft {
  title: string;
  priority: TaskPriority;
}

export interface TaskPatch {
  title?: string;
  priority?: TaskPriority;
}

export interface SettingsPatch {
  cloudClassifierEnabled?: boolean;
  overlayEnabled?: boolean;
  samplingIntervalSec?: number;
}

export interface PlatformCollector {
  captureScreen(): Promise<Buffer>;
  getActiveWindow(): Promise<ActiveWindowInfo>;
}

export interface CloudClassifier {
  classify(context: ClassificationContext): Promise<ClassificationResult | null>;
}

export const DEFAULT_SETTINGS: Settings = {
  cloudClassifierEnabled: false,
  samplingIntervalSec: 60,
  overlayEnabled: true
};

export const PRIORITY_ORDER: TaskPriority[] = ['high', 'medium', 'low'];
