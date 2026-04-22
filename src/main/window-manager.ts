import { BrowserWindow, Menu, Tray, nativeImage, screen } from 'electron';
import path from 'node:path';

type WindowKind = 'tray' | 'dashboard' | 'overlay' | 'onboarding' | 'settings';

const TRAY_WIDTH = 430;
const TRAY_HEIGHT = 740;
const DASHBOARD_WIDTH = 1240;
const DASHBOARD_HEIGHT = 860;
const OVERLAY_WIDTH = 396;
const OVERLAY_HEIGHT = 320;
const ONBOARDING_WIDTH = 760;
const ONBOARDING_HEIGHT = 820;
const SETTINGS_WIDTH = 980;
const SETTINGS_HEIGHT = 860;

const trayIconSvg = encodeURIComponent(`
  <svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
    <rect x="8" y="10" width="48" height="44" rx="12" fill="#102b2a"/>
    <rect x="16" y="18" width="32" height="6" rx="3" fill="#f5f0dd"/>
    <rect x="16" y="30" width="20" height="6" rx="3" fill="#f0b45f"/>
    <path d="M24 44l6 6 14-16" fill="none" stroke="#71d2a2" stroke-linecap="round" stroke-linejoin="round" stroke-width="5"/>
  </svg>
`);

const trayTemplateSvg = encodeURIComponent(`
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 18 18">
    <rect x="2.25" y="2.75" width="13.5" height="12" rx="3.2" fill="none" stroke="#000000" stroke-width="1.7"/>
    <path d="M5.4 6.2h7.2" fill="none" stroke="#000000" stroke-linecap="round" stroke-width="1.5"/>
    <path d="M5.4 9h4.4" fill="none" stroke="#000000" stroke-linecap="round" stroke-width="1.5"/>
    <path d="M6.1 12.1l1.7 1.8 4-4.7" fill="none" stroke="#000000" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6"/>
  </svg>
`);

const createIcon = () => {
  if (process.platform === 'darwin') {
    const image = nativeImage
      .createFromDataURL(`data:image/svg+xml;charset=utf-8,${trayTemplateSvg}`)
      .resize({ width: 18, height: 18 });
    image.setTemplateImage(true);
    return image;
  }

  return nativeImage.createFromDataURL(`data:image/svg+xml;charset=utf-8,${trayIconSvg}`);
};

export class WindowManager {
  private tray: Tray | null = null;
  private trayWindow: BrowserWindow | null = null;
  private dashboardWindow: BrowserWindow | null = null;
  private overlayWindow: BrowserWindow | null = null;
  private onboardingWindow: BrowserWindow | null = null;
  private settingsWindow: BrowserWindow | null = null;

  constructor(private readonly devServerUrl: string | undefined) {}

  initTray(handlers: {
    onClick: () => void;
    onOpenDashboard: () => void;
    onOpenOnboarding: () => void;
    onOpenSettings: () => void;
    onQuit: () => void;
  }): void {
    if (this.tray) {
      return;
    }

    this.tray = new Tray(createIcon());
    this.tray.setToolTip('OnTask');
    this.tray.on('click', handlers.onClick);
    this.tray.setContextMenu(
      Menu.buildFromTemplate([
        {
          label: 'Open Focus Panel',
          click: handlers.onClick
        },
        {
          label: 'Open Dashboard',
          click: handlers.onOpenDashboard
        },
        {
          label: 'Settings',
          click: handlers.onOpenSettings
        },
        {
          label: 'Setup Permissions',
          click: handlers.onOpenOnboarding
        },
        { type: 'separator' },
        {
          label: 'Quit OnTask',
          click: handlers.onQuit
        }
      ])
    );
  }

  toggleTrayWindow(): BrowserWindow {
    const window = this.ensureTrayWindow();

    if (window.isVisible()) {
      window.hide();
      return window;
    }

    this.positionTrayWindow(window);
    window.show();
    window.focus();
    return window;
  }

  showDashboardWindow(): BrowserWindow {
    const window = this.ensureDashboardWindow();
    window.show();
    window.focus();
    return window;
  }

  showOnboardingWindow(): BrowserWindow {
    const window = this.ensureOnboardingWindow();
    window.show();
    window.focus();
    return window;
  }

  showSettingsWindow(): BrowserWindow {
    const window = this.ensureSettingsWindow();
    window.show();
    window.focus();
    return window;
  }

  showOverlayWindow(): BrowserWindow {
    const window = this.ensureOverlayWindow();
    this.positionOverlayWindow(window);
    window.showInactive();
    return window;
  }

  hideOverlayWindow(): void {
    this.overlayWindow?.hide();
  }

  getWindows(): BrowserWindow[] {
    return [
      this.trayWindow,
      this.dashboardWindow,
      this.overlayWindow,
      this.onboardingWindow,
      this.settingsWindow
    ].filter(Boolean) as BrowserWindow[];
  }

  private ensureTrayWindow(): BrowserWindow {
    if (!this.trayWindow) {
      this.trayWindow = this.createWindow('tray', {
        width: TRAY_WIDTH,
        height: TRAY_HEIGHT,
        show: false,
        frame: false,
        resizable: false,
        maximizable: false,
        fullscreenable: false,
        transparent: true,
        vibrancy: process.platform === 'darwin' ? 'under-window' : undefined,
        skipTaskbar: true,
        alwaysOnTop: true
      });

      this.trayWindow.on('blur', () => {
        this.trayWindow?.hide();
      });
    }

    return this.trayWindow;
  }

  private ensureDashboardWindow(): BrowserWindow {
    if (!this.dashboardWindow) {
      this.dashboardWindow = this.createWindow('dashboard', {
        width: DASHBOARD_WIDTH,
        height: DASHBOARD_HEIGHT,
        minWidth: 1040,
        minHeight: 720,
        show: false,
        title: 'OnTask Dashboard'
      });
    }

    return this.dashboardWindow;
  }

  private ensureOverlayWindow(): BrowserWindow {
    if (!this.overlayWindow) {
      this.overlayWindow = this.createWindow('overlay', {
        width: OVERLAY_WIDTH,
        height: OVERLAY_HEIGHT,
        frame: false,
        resizable: false,
        maximizable: false,
        minimizable: false,
        fullscreenable: false,
        transparent: true,
        show: false,
        skipTaskbar: true,
        alwaysOnTop: true,
        focusable: true
      });
    }

    return this.overlayWindow;
  }

  private ensureOnboardingWindow(): BrowserWindow {
    if (!this.onboardingWindow) {
      this.onboardingWindow = this.createWindow('onboarding', {
        width: ONBOARDING_WIDTH,
        height: ONBOARDING_HEIGHT,
        minWidth: 680,
        minHeight: 740,
        show: false,
        title: 'OnTask Setup'
      });
    }

    return this.onboardingWindow;
  }

  private ensureSettingsWindow(): BrowserWindow {
    if (!this.settingsWindow) {
      this.settingsWindow = this.createWindow('settings', {
        width: SETTINGS_WIDTH,
        height: SETTINGS_HEIGHT,
        minWidth: 860,
        minHeight: 760,
        show: false,
        title: 'OnTask Settings'
      });
    }

    return this.settingsWindow;
  }

  private createWindow(
    kind: WindowKind,
    options: ConstructorParameters<typeof BrowserWindow>[0]
  ): BrowserWindow {
    const window = new BrowserWindow({
      backgroundColor: kind === 'overlay' ? '#00000000' : '#ecdfc7',
      autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(__dirname, '../preload/index.mjs'),
        sandbox: false
      },
      ...options
    });

    void this.loadWindow(window, kind);
    return window;
  }

  private async loadWindow(window: BrowserWindow, kind: WindowKind): Promise<void> {
    if (this.devServerUrl) {
      await window.loadURL(`${this.devServerUrl}?window=${kind}`);
      return;
    }

    await window.loadFile(path.join(__dirname, '../renderer/index.html'), {
      query: { window: kind }
    });
  }

  private positionTrayWindow(window: BrowserWindow): void {
    const trayBounds = this.tray?.getBounds();
    const display = trayBounds
      ? screen.getDisplayNearestPoint({
          x: trayBounds.x + Math.round(trayBounds.width / 2),
          y: trayBounds.y + Math.round(trayBounds.height / 2)
        })
      : screen.getPrimaryDisplay();
    const { x, y, width } = display.workArea;
    const trayX = trayBounds
      ? Math.min(Math.max(trayBounds.x + Math.round(trayBounds.width / 2) - TRAY_WIDTH / 2, x + 12), x + width - TRAY_WIDTH - 12)
      : x + width - TRAY_WIDTH - 16;

    const trayY = process.platform === 'darwin' ? y + 24 : y + 56;
    window.setPosition(Math.round(trayX), Math.round(trayY), false);
  }

  private positionOverlayWindow(window: BrowserWindow): void {
    const display = screen.getPrimaryDisplay();
    const { x, y, width } = display.workArea;
    window.setPosition(x + width - OVERLAY_WIDTH - 24, y + 24, false);
  }
}
