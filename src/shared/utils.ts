import { PRIORITY_ORDER, Task, TaskPriority } from '@shared/types';

export const normalizeText = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export const splitKeywords = (value: string): string[] =>
  normalizeText(value)
    .split(' ')
    .filter((token) => token.length >= 3);

export const comparePriority = (a: TaskPriority, b: TaskPriority): number =>
  PRIORITY_ORDER.indexOf(a) - PRIORITY_ORDER.indexOf(b);

export const sortTasksForDisplay = (tasks: Task[]): Task[] =>
  [...tasks].sort((left, right) => {
    const priorityDelta = comparePriority(left.priority, right.priority);
    if (priorityDelta !== 0) {
      return priorityDelta;
    }

    return left.title.localeCompare(right.title);
  });
