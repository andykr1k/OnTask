import { executeMonitoringTick } from '@main/services/monitoring-engine';
import { CloudClassifier, OverlayPayload, Settings, Task } from '@shared/types';
import { PlatformCollector } from '@shared/types';
import { SampleService } from '@main/services/sample-service';

interface MonitoringCallbacks {
  onTickComplete(): Promise<void>;
  onOverlay(payload: OverlayPayload | null): Promise<void>;
}

export class MonitoringService {
  private intervalId: NodeJS.Timeout | null = null;
  private runningTick = false;
  private sessionId: string | null = null;
  private settings: Settings | null = null;
  private getTasks: (() => Promise<Task[]>) | null = null;

  constructor(
    private readonly deps: {
      collector: PlatformCollector;
      cloudClassifier: CloudClassifier;
      sampleService: SampleService;
    },
    private readonly callbacks: MonitoringCallbacks
  ) {}

  async start(
    sessionId: string,
    settings: Settings,
    getTasks: () => Promise<Task[]>
  ): Promise<void> {
    this.stop();
    this.sessionId = sessionId;
    this.settings = settings;
    this.getTasks = getTasks;

    this.intervalId = setInterval(() => {
      void this.tick();
    }, settings.samplingIntervalSec * 1000);
  }

  async reconfigure(settings: Settings): Promise<void> {
    this.settings = settings;
    if (!this.sessionId || !this.getTasks) {
      return;
    }

    await this.start(this.sessionId, settings, this.getTasks);
  }

  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.runningTick = false;
    this.sessionId = null;
    this.getTasks = null;
  }

  private async tick(): Promise<void> {
    if (this.runningTick || !this.sessionId || !this.settings || !this.getTasks) {
      return;
    }

    this.runningTick = true;
    try {
      const tasks = await this.getTasks();
      if (!tasks.length) {
        await this.callbacks.onOverlay(null);
        return;
      }

      const outcome = await executeMonitoringTick(this.deps, {
        sessionId: this.sessionId,
        settings: this.settings,
        tasks
      });

      await this.callbacks.onOverlay(outcome.overlay);
      await this.callbacks.onTickComplete();
    } finally {
      this.runningTick = false;
    }
  }
}
