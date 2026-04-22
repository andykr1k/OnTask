import { randomUUID } from 'node:crypto';
import { DatabaseClient } from '@main/services/database';
import { buildDashboardSummary } from '@shared/dashboard';
import {
  AttentionSample,
  ClassificationResult,
  DashboardSummary,
  LearnedRule,
  Task
} from '@shared/types';

interface SampleRow {
  id: string;
  session_id: string;
  captured_at: string;
  app_name: string;
  window_title: string;
  classifier_source: AttentionSample['classifierSource'];
  auto_task_id: string | null;
  final_task_id: string | null;
  status: AttentionSample['status'];
  confidence: number;
  alert_shown: number;
  rationale: string;
}

interface LearnedRuleRow {
  id: string;
  task_id: string;
  app_name: string;
  window_title_pattern: string;
  created_at: string;
  last_used_at: string;
  match_count: number;
}

const mapSample = (row: SampleRow): AttentionSample => ({
  id: row.id,
  sessionId: row.session_id,
  capturedAt: row.captured_at,
  appName: row.app_name,
  windowTitle: row.window_title,
  classifierSource: row.classifier_source,
  autoTaskId: row.auto_task_id,
  finalTaskId: row.final_task_id,
  status: row.status,
  confidence: row.confidence,
  alertShown: Boolean(row.alert_shown),
  rationale: row.rationale
});

const mapLearnedRule = (row: LearnedRuleRow): LearnedRule => ({
  id: row.id,
  taskId: row.task_id,
  appName: row.app_name,
  windowTitlePattern: row.window_title_pattern,
  createdAt: row.created_at,
  lastUsedAt: row.last_used_at,
  matchCount: row.match_count
});

export class SampleService {
  constructor(private readonly db: DatabaseClient) {}

  async recordSample(args: {
    sessionId: string;
    appName: string;
    windowTitle: string;
    result: ClassificationResult;
    alertShown: boolean;
  }): Promise<AttentionSample> {
    const sample: AttentionSample = {
      id: randomUUID(),
      sessionId: args.sessionId,
      capturedAt: new Date().toISOString(),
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

    await this.db.run(
      `
        INSERT INTO attention_samples (
          id,
          session_id,
          captured_at,
          app_name,
          window_title,
          classifier_source,
          auto_task_id,
          final_task_id,
          status,
          confidence,
          alert_shown,
          rationale
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        sample.id,
        sample.sessionId,
        sample.capturedAt,
        sample.appName,
        sample.windowTitle,
        sample.classifierSource,
        sample.autoTaskId,
        sample.finalTaskId,
        sample.status,
        sample.confidence,
        sample.alertShown ? 1 : 0,
        sample.rationale
      ]
    );

    return sample;
  }

  async getSample(id: string): Promise<AttentionSample | null> {
    const row = await this.db.get<SampleRow>('SELECT * FROM attention_samples WHERE id = ?', [id]);
    return row ? mapSample(row) : null;
  }

  async listLearnedRules(): Promise<LearnedRule[]> {
    const rows = await this.db.all<LearnedRuleRow>('SELECT * FROM learned_rules');
    return rows.map(mapLearnedRule);
  }

  async learnRule(taskId: string, appName: string, windowTitle: string): Promise<void> {
    const appNameKey = appName.trim();
    const titlePattern = windowTitle.trim();
    if (!appNameKey && !titlePattern) {
      return;
    }

    const existing = await this.db.get<LearnedRuleRow>(
      `
        SELECT *
        FROM learned_rules
        WHERE task_id = ? AND app_name = ? AND window_title_pattern = ?
      `,
      [taskId, appNameKey, titlePattern]
    );

    const now = new Date().toISOString();

    if (existing) {
      await this.db.run(
        `
          UPDATE learned_rules
          SET last_used_at = ?, match_count = match_count + 1
          WHERE id = ?
        `,
        [now, existing.id]
      );
      return;
    }

    await this.db.run(
      `
        INSERT INTO learned_rules (
          id,
          task_id,
          app_name,
          window_title_pattern,
          created_at,
          last_used_at,
          match_count
        )
        VALUES (?, ?, ?, ?, ?, ?, 1)
      `,
      [randomUUID(), taskId, appNameKey, titlePattern, now, now]
    );
  }

  async manualCategorize(sampleId: string, taskId: string | null): Promise<AttentionSample | null> {
    const current = await this.getSample(sampleId);
    if (!current) {
      return null;
    }

    const status = taskId ? 'on_task' : current.status;
    const classifierSource = taskId ? 'manual' : current.classifierSource;
    const confidence = taskId ? Math.max(current.confidence, 0.98) : current.confidence;
    const rationale = taskId
      ? 'The user confirmed the task from the focus alert.'
      : current.rationale;

    await this.db.run(
      `
        UPDATE attention_samples
        SET final_task_id = ?, status = ?, classifier_source = ?, confidence = ?, rationale = ?
        WHERE id = ?
      `,
      [taskId, status, classifierSource, confidence, rationale, sampleId]
    );

    return {
      ...current,
      finalTaskId: taskId,
      status,
      classifierSource,
      confidence,
      rationale
    };
  }

  async recentSamples(limit = 500, days = 7): Promise<AttentionSample[]> {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
    const rows = await this.db.all<SampleRow>(
      `
        SELECT *
        FROM attention_samples
        WHERE captured_at >= ?
        ORDER BY captured_at DESC
        LIMIT ?
      `,
      [since, limit]
    );

    return rows.map(mapSample);
  }

  async getDashboard(tasks: Task[]): Promise<DashboardSummary> {
    const samples = await this.recentSamples(2_000, 7);
    return buildDashboardSummary(tasks, samples);
  }
}
