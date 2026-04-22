import {
  ClassificationContext,
  ClassificationResult,
  LearnedRule,
  Task
} from '@shared/types';
import { comparePriority, normalizeText, splitKeywords } from '@shared/utils';

const DISTRACTION_KEYWORDS = [
  'youtube',
  'instagram',
  'reddit',
  'netflix',
  'x.com',
  'twitter',
  'tiktok',
  'discord',
  'facebook'
];

const buildSurface = (appName: string, windowTitle: string): string =>
  normalizeText(`${appName} ${windowTitle}`);

const scoreLearnedRule = (surface: string, rule: LearnedRule): number => {
  const appMatch = normalizeText(rule.appName);
  const titlePattern = normalizeText(rule.windowTitlePattern);

  let score = 0;
  if (appMatch && surface.includes(appMatch)) {
    score += 0.5;
  }
  if (titlePattern && surface.includes(titlePattern)) {
    score += 0.55;
  }
  if (titlePattern && surface === titlePattern) {
    score += 0.2;
  }

  return Math.min(score, 0.98);
};

const scoreTaskKeywords = (surface: string, task: Task): number => {
  const title = normalizeText(task.title);
  if (!title) {
    return 0;
  }

  if (surface.includes(title)) {
    return 0.92;
  }

  const keywords = splitKeywords(task.title);
  if (!keywords.length) {
    return 0;
  }

  const matches = keywords.filter((keyword) => surface.includes(keyword)).length;
  if (!matches) {
    return 0;
  }

  return Math.min(0.45 + matches / keywords.length / 2, 0.85);
};

const findRuleMatch = (
  surface: string,
  learnedRules: LearnedRule[],
  tasks: Task[]
): ClassificationResult | null => {
  const scored = learnedRules
    .map((rule) => ({
      rule,
      score: scoreLearnedRule(surface, rule),
      task: tasks.find((task) => task.id === rule.taskId) ?? null
    }))
    .filter((entry) => entry.task && entry.score >= 0.7)
    .sort((left, right) => {
      const scoreDelta = right.score - left.score;
      if (scoreDelta !== 0) {
        return scoreDelta;
      }

      return comparePriority(left.task!.priority, right.task!.priority);
    });

  if (!scored.length) {
    return null;
  }

  return {
    status: 'on_task',
    taskId: scored[0].rule.taskId,
    confidence: scored[0].score,
    rationale: 'Matched a previously confirmed app and window title pattern.',
    classifierSource: 'local'
  };
};

const findKeywordMatch = (surface: string, tasks: Task[]): ClassificationResult | null => {
  const scored = tasks
    .map((task) => ({
      task,
      score: scoreTaskKeywords(surface, task)
    }))
    .filter((entry) => entry.score >= 0.6)
    .sort((left, right) => {
      const scoreDelta = right.score - left.score;
      if (scoreDelta !== 0) {
        return scoreDelta;
      }

      return comparePriority(left.task.priority, right.task.priority);
    });

  if (!scored.length) {
    return null;
  }

  return {
    status: 'on_task',
    taskId: scored[0].task.id,
    confidence: scored[0].score,
    rationale: 'Matched task keywords in the active app or window title.',
    classifierSource: 'local'
  };
};

export const classifyLocally = (context: ClassificationContext): ClassificationResult => {
  const surface = buildSurface(context.appName, context.windowTitle);
  const activeTasks = context.tasks.filter((task) => !task.isArchived);

  if (!activeTasks.length) {
    return {
      status: 'uncertain',
      taskId: null,
      confidence: 0.2,
      rationale: 'No active tasks are available to classify against.',
      classifierSource: 'local'
    };
  }

  const ruleMatch = findRuleMatch(surface, context.learnedRules, activeTasks);
  if (ruleMatch) {
    return ruleMatch;
  }

  const keywordMatch = findKeywordMatch(surface, activeTasks);
  if (keywordMatch) {
    return keywordMatch;
  }

  if (DISTRACTION_KEYWORDS.some((keyword) => surface.includes(keyword.trim()))) {
    return {
      status: 'off_task',
      taskId: null,
      confidence: 0.72,
      rationale: 'The active window looks like a common distraction surface.',
      classifierSource: 'local'
    };
  }

  return {
    status: 'uncertain',
    taskId: null,
    confidence: 0.42,
    rationale: 'Local rules were not confident enough to map this window to a task.',
    classifierSource: 'local'
  };
};
