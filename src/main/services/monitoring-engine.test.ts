import assert from 'node:assert/strict';
import test from 'node:test';
import { executeMonitoringTick } from '@main/services/monitoring-engine';
import { AttentionSample, ClassificationResult, LearnedRule, Settings, Task } from '@shared/types';

const tasks: Task[] = [
  {
    id: 'task-1',
    title: 'Prepare product brief',
    priority: 'high',
    isArchived: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z'
  }
];

const settings: Settings = {
  theme: 'system',
  openAIApiKey: '',
  openAIModel: 'gpt-4.1-mini',
  cloudClassifierEnabled: true,
  overlayEnabled: true,
  samplingIntervalSec: 60
};

test('monitoring tick falls back to cloud classification when local result is uncertain', async () => {
  let recordedClassifierSource: ClassificationResult['classifierSource'] | null = null;
  let cloudCalls = 0;

  const sampleService = {
    async listLearnedRules(): Promise<LearnedRule[]> {
      return [];
    },
    async recordSample(args: {
      sessionId: string;
      appName: string;
      windowTitle: string;
      result: ClassificationResult;
      alertShown: boolean;
    }): Promise<AttentionSample> {
      recordedClassifierSource = args.result.classifierSource;
      return {
        id: 'sample-1',
        sessionId: args.sessionId,
        capturedAt: '2026-04-22T10:00:00.000Z',
        appName: args.appName,
        windowTitle: args.windowTitle,
        classifierSource: args.result.classifierSource,
        autoTaskId: args.result.taskId,
        finalTaskId: args.result.taskId,
        status: args.result.status,
        confidence: args.result.confidence,
        alertShown: args.alertShown,
        rationale: args.result.rationale
      };
    }
  };

  const outcome = await executeMonitoringTick(
    {
      collector: {
        async captureScreen() {
          return Buffer.from('image-bytes');
        },
        async getActiveWindow() {
          return {
            appName: 'Google Chrome',
            windowTitle: 'Work board | Linear'
          };
        }
      },
      cloudClassifier: {
        async classify() {
          cloudCalls += 1;
          return {
            status: 'on_task',
            taskId: 'task-1',
            confidence: 0.91,
            rationale: 'Screenshot matched the product brief workspace.',
            classifierSource: 'cloud'
          };
        }
      },
      sampleService
    },
    {
      sessionId: 'session-1',
      settings,
      tasks
    }
  );

  assert.equal(cloudCalls, 1);
  assert.equal(recordedClassifierSource, 'cloud');
  assert.equal(outcome.sample.finalTaskId, 'task-1');
  assert.equal(outcome.overlay, null);
});
