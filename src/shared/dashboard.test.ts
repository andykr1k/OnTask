import assert from 'node:assert/strict';
import test from 'node:test';
import { buildDashboardSummary } from '@shared/dashboard';
import { AttentionSample, Task } from '@shared/types';

const tasks: Task[] = [
  {
    id: 'task-1',
    title: 'Write docs',
    priority: 'high',
    isArchived: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z'
  },
  {
    id: 'task-2',
    title: 'Fix bugs',
    priority: 'low',
    isArchived: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z'
  }
];

const samples: AttentionSample[] = [
  {
    id: 'sample-1',
    sessionId: 'session-1',
    capturedAt: '2026-04-21T09:00:00.000Z',
    appName: 'Notion',
    windowTitle: 'Write docs outline',
    classifierSource: 'local',
    autoTaskId: 'task-1',
    finalTaskId: 'task-1',
    status: 'on_task',
    confidence: 0.8,
    alertShown: false,
    rationale: 'keyword match'
  },
  {
    id: 'sample-2',
    sessionId: 'session-1',
    capturedAt: '2026-04-21T09:01:00.000Z',
    appName: 'Safari',
    windowTitle: 'Random browsing',
    classifierSource: 'local',
    autoTaskId: null,
    finalTaskId: null,
    status: 'off_task',
    confidence: 0.8,
    alertShown: true,
    rationale: 'distraction'
  },
  {
    id: 'sample-3',
    sessionId: 'session-2',
    capturedAt: '2026-04-20T09:01:00.000Z',
    appName: 'VS Code',
    windowTitle: 'Fix bugs',
    classifierSource: 'manual',
    autoTaskId: null,
    finalTaskId: 'task-2',
    status: 'on_task',
    confidence: 0.99,
    alertShown: true,
    rationale: 'manual'
  }
];

test('dashboard summary aggregates totals by day and task', () => {
  const summary = buildDashboardSummary(tasks, samples);

  assert.equal(summary.totals.totalMinutes, 3);
  assert.equal(summary.totals.onTaskMinutes, 2);
  assert.equal(summary.totals.offTaskMinutes, 1);
  assert.equal(summary.byDay.length, 2);
  assert.equal(summary.byTask[0].taskId, 'task-1');
  assert.equal(summary.byTask[0].minutes, 1);
  assert.equal(summary.byTask[1].taskId, 'task-2');
  assert.equal(summary.byTask[1].minutes, 1);
});
