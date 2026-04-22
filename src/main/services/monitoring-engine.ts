import { classifyLocally } from '@shared/classifier';
import {
  AttentionSample,
  ClassificationResult,
  CloudClassifier,
  OverlayPayload,
  PlatformCollector,
  Settings,
  Task
} from '@shared/types';
interface SampleRecorder {
  listLearnedRules(): Promise<import('@shared/types').LearnedRule[]>;
  recordSample(args: {
    sessionId: string;
    appName: string;
    windowTitle: string;
    result: ClassificationResult;
    alertShown: boolean;
  }): Promise<AttentionSample>;
}

interface TickDependencies {
  collector: PlatformCollector;
  cloudClassifier: CloudClassifier;
  sampleService: SampleRecorder;
}

const shouldShowOverlay = (settings: Settings, result: ClassificationResult): boolean =>
  settings.overlayEnabled && (result.status === 'off_task' || result.status === 'uncertain');

const buildOverlayPayload = (sample: AttentionSample): OverlayPayload => ({
  sampleId: sample.id,
  status: sample.status,
  appName: sample.appName,
  windowTitle: sample.windowTitle,
  capturedAt: sample.capturedAt,
  rationale: sample.rationale
});

export const executeMonitoringTick = async (
  deps: TickDependencies,
  args: {
    sessionId: string;
    settings: Settings;
    tasks: Task[];
  }
): Promise<{ sample: AttentionSample; overlay: OverlayPayload | null }> => {
  const [screenshotBuffer, activeWindow, learnedRules] = await Promise.all([
    deps.collector.captureScreen().catch(() => Buffer.alloc(0)),
    deps.collector
      .getActiveWindow()
      .catch(() => ({ appName: 'Unknown App', windowTitle: 'Unknown window' })),
    deps.sampleService.listLearnedRules()
  ]);

  const screenshotBase64 = screenshotBuffer.length ? screenshotBuffer.toString('base64') : undefined;
  const localResult = classifyLocally({
    appName: activeWindow.appName,
    windowTitle: activeWindow.windowTitle,
    screenshotBase64,
    tasks: args.tasks,
    learnedRules
  });

  let result = localResult;

  if (localResult.status === 'uncertain' && args.settings.cloudClassifierEnabled) {
    try {
      const cloudResult = await deps.cloudClassifier.classify({
        appName: activeWindow.appName,
        windowTitle: activeWindow.windowTitle,
        screenshotBase64,
        tasks: args.tasks,
        learnedRules
      });
      if (cloudResult) {
        result = cloudResult;
      }
    } catch {
      result = localResult;
    }
  }

  const sample = await deps.sampleService.recordSample({
    sessionId: args.sessionId,
    appName: activeWindow.appName,
    windowTitle: activeWindow.windowTitle,
    result,
    alertShown: shouldShowOverlay(args.settings, result)
  });

  return {
    sample,
    overlay: shouldShowOverlay(args.settings, result) ? buildOverlayPayload(sample) : null
  };
};
