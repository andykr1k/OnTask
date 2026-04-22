import { randomUUID } from 'node:crypto';
import { DatabaseClient } from '@main/services/database';
import { Task, TaskDraft, TaskPatch } from '@shared/types';
import { sortTasksForDisplay } from '@shared/utils';

interface TaskRow {
  id: string;
  title: string;
  priority: Task['priority'];
  is_archived: number;
  created_at: string;
  updated_at: string;
}

const mapTask = (row: TaskRow): Task => ({
  id: row.id,
  title: row.title,
  priority: row.priority,
  isArchived: Boolean(row.is_archived),
  createdAt: row.created_at,
  updatedAt: row.updated_at
});

export class TaskService {
  constructor(private readonly db: DatabaseClient) {}

  async listTasks(includeArchived = false): Promise<Task[]> {
    const rows = await this.db.all<TaskRow>(
      `
        SELECT *
        FROM tasks
        ${includeArchived ? '' : 'WHERE is_archived = 0'}
      `
    );

    return sortTasksForDisplay(rows.map(mapTask));
  }

  async getTask(id: string): Promise<Task | null> {
    const row = await this.db.get<TaskRow>('SELECT * FROM tasks WHERE id = ?', [id]);
    return row ? mapTask(row) : null;
  }

  async createTask(draft: TaskDraft): Promise<Task> {
    const now = new Date().toISOString();
    const task: Task = {
      id: randomUUID(),
      title: draft.title.trim(),
      priority: draft.priority,
      isArchived: false,
      createdAt: now,
      updatedAt: now
    };

    await this.db.run(
      `
        INSERT INTO tasks (id, title, priority, is_archived, created_at, updated_at)
        VALUES (?, ?, ?, 0, ?, ?)
      `,
      [task.id, task.title, task.priority, task.createdAt, task.updatedAt]
    );

    return task;
  }

  async updateTask(id: string, patch: TaskPatch): Promise<Task | null> {
    const current = await this.getTask(id);
    if (!current) {
      return null;
    }

    const updated: Task = {
      ...current,
      title: patch.title?.trim() || current.title,
      priority: patch.priority ?? current.priority,
      updatedAt: new Date().toISOString()
    };

    await this.db.run(
      `
        UPDATE tasks
        SET title = ?, priority = ?, updated_at = ?
        WHERE id = ?
      `,
      [updated.title, updated.priority, updated.updatedAt, id]
    );

    return updated;
  }

  async archiveTask(id: string): Promise<void> {
    await this.db.run(
      `
        UPDATE tasks
        SET is_archived = 1, updated_at = ?
        WHERE id = ?
      `,
      [new Date().toISOString(), id]
    );
  }

  async hasActiveTasks(): Promise<boolean> {
    const row = await this.db.get<{ count: number }>(
      'SELECT COUNT(*) AS count FROM tasks WHERE is_archived = 0'
    );
    return Boolean(row?.count);
  }
}
