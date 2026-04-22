import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyLocally } from '@shared/classifier';
import { LearnedRule, Task } from '@shared/types';

const tasks: Task[] = [
  {
    id: 'task-1',
    title: 'Write investor update',
    priority: 'high',
    isArchived: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z'
  },
  {
    id: 'task-2',
    title: 'Build reporting dashboard',
    priority: 'medium',
    isArchived: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z'
  }
];

test('local classifier prefers confirmed learned rules', () => {
  const learnedRules: LearnedRule[] = [
    {
      id: 'rule-1',
      taskId: 'task-1',
      appName: 'Notion',
      windowTitlePattern: 'Investor update draft',
      createdAt: '2026-01-01T00:00:00.000Z',
      lastUsedAt: '2026-01-02T00:00:00.000Z',
      matchCount: 2
    }
  ];

  const result = classifyLocally({
    appName: 'Notion',
    windowTitle: 'Investor update draft',
    tasks,
    learnedRules
  });

  assert.equal(result.status, 'on_task');
  assert.equal(result.taskId, 'task-1');
  assert.equal(result.classifierSource, 'local');
  assert.ok(result.confidence >= 0.7);
});

test('local classifier uses task keywords when no learned rule exists', () => {
  const result = classifyLocally({
    appName: 'Figma',
    windowTitle: 'Build reporting dashboard wireframes',
    tasks,
    learnedRules: []
  });

  assert.equal(result.status, 'on_task');
  assert.equal(result.taskId, 'task-2');
});

test('local classifier marks common distraction surfaces as off task', () => {
  const result = classifyLocally({
    appName: 'Google Chrome',
    windowTitle: 'YouTube - lo-fi mix',
    tasks,
    learnedRules: []
  });

  assert.equal(result.status, 'off_task');
  assert.equal(result.taskId, null);
});
