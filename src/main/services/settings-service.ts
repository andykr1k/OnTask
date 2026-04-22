import { DatabaseClient } from '@main/services/database';
import { DEFAULT_SETTINGS, Settings, SettingsPatch } from '@shared/types';

interface SettingRow {
  key: keyof Settings;
  value: string;
}

export class SettingsService {
  constructor(private readonly db: DatabaseClient) {}

  async init(): Promise<void> {
    const current = await this.getSettings();

    for (const [key, value] of Object.entries(DEFAULT_SETTINGS) as [keyof Settings, Settings[keyof Settings]][]) {
      if (current[key] === undefined) {
        await this.db.run('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [
          key,
          JSON.stringify(value)
        ]);
      }
    }
  }

  async getSettings(): Promise<Settings> {
    const rows = await this.db.all<SettingRow>('SELECT * FROM settings');
    const settings: Settings = { ...DEFAULT_SETTINGS };

    for (const row of rows) {
      settings[row.key] = JSON.parse(row.value) as never;
    }

    return settings;
  }

  async updateSettings(patch: SettingsPatch): Promise<Settings> {
    const current = await this.getSettings();
    const next = { ...current, ...patch };

    for (const [key, value] of Object.entries(next) as [keyof Settings, Settings[keyof Settings]][]) {
      await this.db.run('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [
        key,
        JSON.stringify(value)
      ]);
    }

    return next;
  }
}
