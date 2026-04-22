import { AttentionSample, DashboardSummary, Task } from '@shared/types';
import { sortTasksForDisplay } from '@shared/utils';

export const buildDashboardSummary = (
  tasks: Task[],
  samples: AttentionSample[]
): DashboardSummary => {
  const totals = {
    totalMinutes: samples.length,
    onTaskMinutes: samples.filter((sample) => sample.status === 'on_task').length,
    offTaskMinutes: samples.filter((sample) => sample.status === 'off_task').length,
    uncertainMinutes: samples.filter((sample) => sample.status === 'uncertain').length
  };

  const byDayMap = new Map<
    string,
    { totalMinutes: number; onTaskMinutes: number; offTaskMinutes: number; uncertainMinutes: number }
  >();

  for (const sample of samples) {
    const date = sample.capturedAt.slice(0, 10);
    const bucket =
      byDayMap.get(date) ??
      { totalMinutes: 0, onTaskMinutes: 0, offTaskMinutes: 0, uncertainMinutes: 0 };

    bucket.totalMinutes += 1;
    if (sample.status === 'on_task') {
      bucket.onTaskMinutes += 1;
    }
    if (sample.status === 'off_task') {
      bucket.offTaskMinutes += 1;
    }
    if (sample.status === 'uncertain') {
      bucket.uncertainMinutes += 1;
    }

    byDayMap.set(date, bucket);
  }

  const byTaskMap = new Map<string, number>();
  for (const sample of samples) {
    if (sample.finalTaskId) {
      byTaskMap.set(sample.finalTaskId, (byTaskMap.get(sample.finalTaskId) ?? 0) + 1);
    }
  }

  const byTask = sortTasksForDisplay(tasks)
    .map((task) => ({
      taskId: task.id,
      title: task.title,
      priority: task.priority,
      minutes: byTaskMap.get(task.id) ?? 0
    }))
    .filter((entry) => entry.minutes > 0);

  const byDay = [...byDayMap.entries()]
    .sort(([left], [right]) => right.localeCompare(left))
    .map(([date, bucket]) => ({
      date,
      ...bucket
    }));

  return {
    totals,
    byDay,
    byTask,
    recentSamples: [...samples].sort((left, right) => right.capturedAt.localeCompare(left.capturedAt)).slice(0, 20)
  };
};
