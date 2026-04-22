import { PermissionStatus, PermissionState } from '@shared/types';
import { systemPreferences } from 'electron';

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
}
