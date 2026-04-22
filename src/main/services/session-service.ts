import { randomUUID } from 'node:crypto';
import { DatabaseClient } from '@main/services/database';
import { FocusSession } from '@shared/types';

interface SessionRow {
  id: string;
  started_at: string;
  ended_at: string | null;
  status: FocusSession['status'];
}

const mapSession = (row: SessionRow): FocusSession => ({
  id: row.id,
  startedAt: row.started_at,
  endedAt: row.ended_at,
  status: row.status
});

export class SessionService {
  constructor(private readonly db: DatabaseClient) {}

  async getCurrentSession(): Promise<FocusSession | null> {
    const row = await this.db.get<SessionRow>(
      `
        SELECT *
        FROM focus_sessions
        WHERE status = 'active'
        ORDER BY started_at DESC
        LIMIT 1
      `
    );

    return row ? mapSession(row) : null;
  }

  async startSession(): Promise<FocusSession> {
    const current = await this.getCurrentSession();
    if (current) {
      return current;
    }

    const session: FocusSession = {
      id: randomUUID(),
      startedAt: new Date().toISOString(),
      endedAt: null,
      status: 'active'
    };

    await this.db.run(
      `
        INSERT INTO focus_sessions (id, started_at, ended_at, status)
        VALUES (?, ?, NULL, 'active')
      `,
      [session.id, session.startedAt]
    );

    return session;
  }

  async stopCurrentSession(): Promise<FocusSession | null> {
    const current = await this.getCurrentSession();
    if (!current) {
      return null;
    }

    const endedAt = new Date().toISOString();

    await this.db.run(
      `
        UPDATE focus_sessions
        SET ended_at = ?, status = 'completed'
        WHERE id = ?
      `,
      [endedAt, current.id]
    );

    return {
      ...current,
      endedAt,
      status: 'completed'
    };
  }
}
