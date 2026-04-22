import activeWindow from 'active-win';
import screenshot from 'screenshot-desktop';
import { PlatformCollector } from '@shared/types';

class DesktopCollector implements PlatformCollector {
  async captureScreen(): Promise<Buffer> {
    return screenshot({ format: 'png' });
  }

  async getActiveWindow() {
    const active = await activeWindow();

    return {
      appName: active?.owner?.name ?? 'Unknown App',
      windowTitle: active?.title ?? 'Unknown window'
    };
  }
}

class MacCollector extends DesktopCollector {}
class WindowsCollector extends DesktopCollector {}

export const createPlatformCollector = (): PlatformCollector => {
  if (process.platform === 'win32') {
    return new WindowsCollector();
  }

  return new MacCollector();
};
