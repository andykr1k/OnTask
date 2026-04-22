import { PermissionStatus, PermissionState } from '@shared/types';
import { shell, systemPreferences } from 'electron';

const MACOS_SETTINGS_URLS = {
  accessibility: [
    'x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility',
    'x-apple.systempreferences:com.apple.settings.PrivacySecurity.extension?Privacy_Accessibility',
    'x-apple.systempreferences:com.apple.settings.PrivacySecurity.extension'
  ],
  screenRecording: [
    'x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture',
    'x-apple.systempreferences:com.apple.settings.PrivacySecurity.extension?Privacy_ScreenCapture',
    'x-apple.systempreferences:com.apple.settings.PrivacySecurity.extension'
  ]
} as const;

const normalizeScreenStatus = (value: string): PermissionState => {
  if (value === 'granted') {
    return 'granted';
  }
  if (value === 'denied' || value === 'restricted') {
    return 'denied';
  }
  return 'not-determined';
};

export class PermissionsService {
  getStatus(): PermissionStatus {
    if (process.platform === 'darwin') {
      const screenRecording = normalizeScreenStatus(
        systemPreferences.getMediaAccessStatus('screen')
      );
      const activeWindow = systemPreferences.isTrustedAccessibilityClient(false)
        ? 'granted'
        : 'not-determined';

      return {
        screenRecording,
        activeWindow
      };
    }

    if (process.platform === 'win32') {
      return {
        screenRecording: 'granted',
        activeWindow: 'granted'
      };
    }

    return {
      screenRecording: 'unsupported',
      activeWindow: 'unsupported'
    };
  }

  requestAccessibilityAccess(): boolean {
    if (process.platform !== 'darwin') {
      return true;
    }

    return systemPreferences.isTrustedAccessibilityClient(true);
  }

  async openAccessibilitySettings(): Promise<void> {
    await this.openMacSettingsPane(MACOS_SETTINGS_URLS.accessibility);
  }

  async openScreenRecordingSettings(): Promise<void> {
    await this.openMacSettingsPane(MACOS_SETTINGS_URLS.screenRecording);
  }

  private async openMacSettingsPane(urls: readonly string[]): Promise<void> {
    if (process.platform !== 'darwin') {
      return;
    }

    for (const url of urls) {
      try {
        await shell.openExternal(url);
        return;
      } catch {
        continue;
      }
    }
  }
}
