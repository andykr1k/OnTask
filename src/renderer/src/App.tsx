import { useEffect, useState, type ReactNode } from 'react';
import {
  AppSnapshot,
  DEFAULT_OPENAI_MODEL,
  type Settings,
  type Task,
  type TaskPriority,
  type ThemePreference
} from '@shared/types';
import { sortTasksForDisplay } from '@shared/utils';

type WindowKind = 'tray' | 'dashboard' | 'overlay' | 'onboarding' | 'settings';

type SettingsFormState = Pick<
  Settings,
  | 'theme'
  | 'cloudClassifierEnabled'
  | 'overlayEnabled'
  | 'samplingIntervalSec'
  | 'openAIApiKey'
  | 'openAIModel'
>;

const windowKind = (new URLSearchParams(window.location.search).get('window') ??
  'tray') as WindowKind;

const PRIORITY_LABELS: TaskPriority[] = ['high', 'medium', 'low'];
const SAMPLING_OPTIONS = [60, 120, 300];
const THEME_OPTIONS: Array<{
  value: ThemePreference;
  label: string;
  caption: string;
}> = [
  {
    value: 'system',
    label: 'System',
    caption: 'Follow your macOS or Windows appearance automatically.'
  },
  {
    value: 'light',
    label: 'Light',
    caption: 'Warm daylight surfaces with softer contrast.'
  },
  {
    value: 'dark',
    label: 'Dark',
    caption: 'Low-glare panels for late sessions and deeper focus.'
  }
];

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric'
});

const timeFormatter = new Intl.DateTimeFormat(undefined, {
  hour: 'numeric',
  minute: '2-digit'
});

const statusLabel = (value: string) => value.replace(/_/g, ' ');

const minutesLabel = (value: number) => `${value} min`;

const percentLabel = (part: number, whole: number) =>
  whole ? `${Math.round((part / whole) * 100)}%` : '0%';

const permissionTone = (value: AppSnapshot['permissions']['screenRecording']) => {
  if (value === 'granted') {
    return 'ok';
  }
  if (value === 'unsupported') {
    return 'muted';
  }
  return 'warn';
};

const hasMissingPermissions = (snapshot: AppSnapshot) =>
  snapshot.permissions.screenRecording !== 'granted' ||
  snapshot.permissions.activeWindow !== 'granted';

const permissionLabel = (value: AppSnapshot['permissions']['screenRecording']) =>
  value === 'not-determined' ? 'needs approval' : value;

const buildSettingsFormState = (settings: Settings): SettingsFormState => ({
  theme: settings.theme,
  cloudClassifierEnabled: settings.cloudClassifierEnabled,
  overlayEnabled: settings.overlayEnabled,
  samplingIntervalSec: settings.samplingIntervalSec,
  openAIApiKey: settings.openAIApiKey,
  openAIModel: settings.openAIModel
});

const settingsMatch = (left: SettingsFormState, right: SettingsFormState) =>
  left.theme === right.theme &&
  left.cloudClassifierEnabled === right.cloudClassifierEnabled &&
  left.overlayEnabled === right.overlayEnabled &&
  left.samplingIntervalSec === right.samplingIntervalSec &&
  left.openAIApiKey === right.openAIApiKey &&
  left.openAIModel === right.openAIModel;

const resolveThemePreference = (
  preference: ThemePreference,
  media: MediaQueryList | null
): 'light' | 'dark' => {
  if (preference === 'system') {
    return media?.matches ? 'dark' : 'light';
  }

  return preference;
};

const applyThemePreference = (preference: ThemePreference): (() => void) => {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const media = window.matchMedia?.('(prefers-color-scheme: dark)') ?? null;
  const updateTheme = () => {
    const nextTheme = resolveThemePreference(preference, media);
    document.documentElement.dataset.theme = nextTheme;
    document.documentElement.style.colorScheme = nextTheme;
  };

  updateTheme();

  if (preference !== 'system' || !media) {
    return () => {};
  }

  const listener = () => {
    updateTheme();
  };

  media.addEventListener('change', listener);
  return () => {
    media.removeEventListener('change', listener);
  };
};

const useAppSnapshot = () => {
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null);

  useEffect(() => {
    let mounted = true;

    const loadSnapshot = async () => {
      const next = await window.onTaskApi.getSnapshot();
      if (mounted) {
        setSnapshot(next);
      }
    };

    void loadSnapshot();

    const unsubscribe = window.onTaskApi.subscribeState((next) => {
      setSnapshot(next);
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  return snapshot;
};

const PriorityPicker = ({
  value,
  onChange
}: {
  value: TaskPriority;
  onChange: (priority: TaskPriority) => void;
}) => (
  <div className="priority-picker">
    {PRIORITY_LABELS.map((priority) => (
      <button
        key={priority}
        className={`priority-chip ${value === priority ? 'active' : ''}`}
        onClick={() => onChange(priority)}
        type="button"
      >
        {priority}
      </button>
    ))}
  </div>
);

const ThemePicker = ({
  value,
  onChange
}: {
  value: ThemePreference;
  onChange: (nextTheme: ThemePreference) => void;
}) => (
  <div className="theme-picker" role="radiogroup" aria-label="Theme preference">
    {THEME_OPTIONS.map((option) => (
      <button
        key={option.value}
        aria-checked={value === option.value}
        className={`theme-option ${value === option.value ? 'active' : ''}`}
        onClick={() => onChange(option.value)}
        role="radio"
        type="button"
      >
        <strong>{option.label}</strong>
        <span>{option.caption}</span>
      </button>
    ))}
  </div>
);

const SectionHeader = ({
  title,
  subtitle,
  action
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) => (
  <div className="section-header">
    <div>
      <h2>{title}</h2>
      {subtitle ? <p>{subtitle}</p> : null}
    </div>
    {action}
  </div>
);

const SurfaceMetric = ({
  label,
  value,
  tone = 'default'
}: {
  label: string;
  value: string;
  tone?: 'default' | 'strong' | 'warm';
}) => (
  <div className={`surface-metric ${tone}`}>
    <span>{label}</span>
    <strong>{value}</strong>
  </div>
);

const ProgressMeter = ({ value }: { value: number }) => (
  <div className="progress-meter" aria-hidden="true">
    <span style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
  </div>
);

const TaskRow = ({ task }: { task: Task }) => {
  const [title, setTitle] = useState(task.title);
  const [priority, setPriority] = useState<TaskPriority>(task.priority);

  useEffect(() => {
    setTitle(task.title);
    setPriority(task.priority);
  }, [task.id, task.priority, task.title]);

  const save = async () => {
    const nextTitle = title.trim();
    if (!nextTitle) {
      setTitle(task.title);
      return;
    }

    await window.onTaskApi.updateTask(task.id, {
      title: nextTitle,
      priority
    });
  };

  return (
    <div className="task-row">
      <div className="task-row-top">
        <input
          className="task-title-input"
          value={title}
          onBlur={() => void save()}
          onChange={(event) => setTitle(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              void save();
            }
          }}
        />
        <button
          className="ghost-button subtle-button"
          type="button"
          onClick={() => void window.onTaskApi.archiveTask(task.id)}
        >
          Archive
        </button>
      </div>
      <div className="task-row-bottom">
        <PriorityPicker
          value={priority}
          onChange={(nextPriority) => {
            setPriority(nextPriority);
            void window.onTaskApi.updateTask(task.id, {
              title: title.trim() || task.title,
              priority: nextPriority
            });
          }}
        />
        <span className={`priority-tag ${priority}`}>{priority} priority</span>
      </div>
    </div>
  );
};

const TrayView = ({ snapshot }: { snapshot: AppSnapshot }) => {
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');

  const canStart = snapshot.tasks.length > 0;
  const totals = snapshot.dashboard.totals;
  const focusRate = percentLabel(totals.onTaskMinutes, totals.totalMinutes);
  const activeStatus = snapshot.currentSession ? 'Session live' : 'Ready to focus';
  const latestDay = snapshot.dashboard.byDay[0];
  const topTask = snapshot.dashboard.byTask[0]?.title ?? snapshot.tasks[0]?.title ?? 'No task focus yet';
  const needsPermissions = hasMissingPermissions(snapshot);

  const createTask = async () => {
    const nextTitle = title.trim();
    if (!nextTitle) {
      return;
    }

    await window.onTaskApi.createTask({
      title: nextTitle,
      priority
    });
    setTitle('');
    setPriority('medium');
  };

  return (
    <div className="window-shell tray-shell">
      <section className="hero-card focus-hero">
        <div className="hero-topline">
          <span className="eyebrow">Focus cockpit</span>
          <span className={`status-pill ${snapshot.currentSession ? 'live' : 'idle'}`}>
            {activeStatus}
          </span>
        </div>
        <div className="hero-grid">
          <div className="hero-copy">
            <h1>Make your screen answer to your priorities.</h1>
            <p>
              Keep the task list short, start a session, and let OnTask nudge you back with
              calm pressure when your attention drifts.
            </p>
          </div>
          <div className="hero-metrics">
            <SurfaceMetric label="Focus rate" value={focusRate} tone="strong" />
            <SurfaceMetric label="Active tasks" value={`${snapshot.tasks.length}`} />
            <SurfaceMetric
              label="Best-known task"
              value={topTask.length > 22 ? `${topTask.slice(0, 22)}…` : topTask}
              tone="warm"
            />
          </div>
        </div>
        <div className="hero-actions">
          <button
            className={`primary-button ${snapshot.currentSession ? 'danger' : ''}`}
            type="button"
            disabled={!snapshot.currentSession && !canStart}
            onClick={() =>
              void (snapshot.currentSession
                ? window.onTaskApi.stopSession()
                : window.onTaskApi.startSession())
            }
          >
            {snapshot.currentSession ? 'End Focus Session' : 'Start Focus Session'}
          </button>
          <button
            className="ghost-button hero-secondary"
            type="button"
            onClick={() => void window.onTaskApi.openDashboard()}
          >
            Open Dashboard
          </button>
          <button
            className="ghost-button hero-secondary"
            type="button"
            onClick={() => void window.onTaskApi.openSettings()}
          >
            Open Settings
          </button>
        </div>
      </section>

      {needsPermissions ? (
        <section className="permission-banner">
          <div>
            <strong>Finish permission setup before tracking starts.</strong>
            <p>
              On macOS, OnTask needs both Screen Recording and Accessibility access to
              classify your current minute correctly.
            </p>
          </div>
          <div className="button-row">
            <button
              className="ghost-button"
              type="button"
              onClick={() => void window.onTaskApi.requestAccessibilityAccess()}
            >
              Request active window access
            </button>
            <button
              className="ghost-button"
              type="button"
              onClick={() => void window.onTaskApi.requestScreenRecordingAccess()}
            >
              Request screen recording
            </button>
            <button
              className="ghost-button"
              type="button"
              onClick={() => void window.onTaskApi.openOnboarding()}
            >
              Open setup guide
            </button>
          </div>
        </section>
      ) : null}

      <section className="panel panel-soft">
        <SectionHeader
          title="Task stack"
          subtitle="A small, specific list gives the classifier a better target."
          action={<span className="count-pill">{snapshot.tasks.length} active</span>}
        />
        <div className="task-creator">
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Add the work you should be focused on"
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                void createTask();
              }
            }}
          />
          <div className="task-creator-footer">
            <PriorityPicker value={priority} onChange={setPriority} />
            <button className="primary-button compact" onClick={() => void createTask()} type="button">
              Add Task
            </button>
          </div>
        </div>
        <div className="task-list">
          {snapshot.tasks.length ? (
            sortTasksForDisplay(snapshot.tasks).map((task) => <TaskRow key={task.id} task={task} />)
          ) : (
            <div className="empty-state">
              <h3>No tasks yet</h3>
              <p>Add a few current priorities before starting a session.</p>
            </div>
          )}
        </div>
      </section>

      <section className="insight-strip">
        <SurfaceMetric label="Tracked minutes" value={minutesLabel(totals.totalMinutes)} />
        <SurfaceMetric label="On task" value={minutesLabel(totals.onTaskMinutes)} tone="strong" />
        <SurfaceMetric label="Off task" value={minutesLabel(totals.offTaskMinutes)} />
        <SurfaceMetric
          label="Latest day"
          value={latestDay ? `${dateFormatter.format(new Date(latestDay.date))}` : 'No history'}
          tone="warm"
        />
      </section>

      <section className="panel panel-soft">
        <SectionHeader
          title="Monitoring"
          subtitle="Local matching runs first. Cloud vision only helps when local classification is unsure."
          action={
            <button
              className="ghost-button subtle-button"
              type="button"
              onClick={() => void window.onTaskApi.openSettings()}
            >
              More settings
            </button>
          }
        />
        <div className="toggle-card-grid">
          <label className="toggle-card">
            <div>
              <strong>Cloud vision fallback</strong>
              <p>Improve uncertain samples by analyzing the current screenshot when enabled.</p>
            </div>
            <input
              type="checkbox"
              checked={snapshot.settings.cloudClassifierEnabled}
              onChange={(event) =>
                void window.onTaskApi.updateSettings({
                  cloudClassifierEnabled: event.target.checked
                })
              }
            />
          </label>
          <label className="toggle-card">
            <div>
              <strong>Top-right overlay alert</strong>
              <p>Show a quick recategorization card when the current minute looks off task.</p>
            </div>
            <input
              type="checkbox"
              checked={snapshot.settings.overlayEnabled}
              onChange={(event) =>
                void window.onTaskApi.updateSettings({
                  overlayEnabled: event.target.checked
                })
              }
            />
          </label>
        </div>
        <div className="meta-band">
          <div className="meta-chip">
            <span>Sampling cadence</span>
            <strong>Every {snapshot.settings.samplingIntervalSec} seconds</strong>
          </div>
          <div className="meta-chip">
            <span>Current session</span>
            <strong>
              {snapshot.currentSession
                ? `Started ${timeFormatter.format(new Date(snapshot.currentSession.startedAt))}`
                : 'Not running'}
            </strong>
          </div>
        </div>
      </section>

      <section className="panel panel-soft">
        <SectionHeader
          title="Permission health"
          subtitle="Screen access and active-window visibility are the two signals that matter most."
          action={
            <button
              className="ghost-button"
              type="button"
              onClick={() => void window.onTaskApi.refreshPermissions()}
            >
              Refresh
            </button>
          }
        />
        <div className="permission-card-grid">
          <div className={`permission-card ${permissionTone(snapshot.permissions.screenRecording)}`}>
            <span>Screen recording</span>
            <strong>{permissionLabel(snapshot.permissions.screenRecording)}</strong>
          </div>
          <div className={`permission-card ${permissionTone(snapshot.permissions.activeWindow)}`}>
            <span>Active window access (Accessibility)</span>
            <strong>{permissionLabel(snapshot.permissions.activeWindow)}</strong>
          </div>
        </div>
        <div className="button-row">
          <button className="ghost-button" type="button" onClick={() => void window.onTaskApi.openOnboarding()}>
            Setup help
          </button>
          <button className="ghost-button" type="button" onClick={() => void window.onTaskApi.openDashboard()}>
            Full dashboard
          </button>
          <button className="ghost-button" type="button" onClick={() => void window.onTaskApi.openSettings()}>
            Settings
          </button>
        </div>
      </section>
    </div>
  );
};

const DashboardView = ({ snapshot }: { snapshot: AppSnapshot }) => {
  const totals = snapshot.dashboard.totals;
  const focusRate = percentLabel(totals.onTaskMinutes, totals.totalMinutes);

  return (
    <div className="window-shell dashboard-shell">
      <header className="dashboard-hero">
        <div className="dashboard-hero-copy">
          <span className="eyebrow">History dashboard</span>
          <h1>Your attention patterns, condensed.</h1>
          <p>
            Every tile here is derived from the minute-by-minute samples saved during focus
            sessions, so edits and manual confirmations stay reflected in the totals.
          </p>
          <div className="hero-actions dashboard-actions">
            <button
              className="ghost-button hero-secondary"
              type="button"
              onClick={() => void window.onTaskApi.openSettings()}
            >
              Open Settings
            </button>
            <button
              className="ghost-button hero-secondary"
              type="button"
              onClick={() => void window.onTaskApi.openOnboarding()}
            >
              Permission Setup
            </button>
          </div>
        </div>
        <div className="dashboard-side-rail">
          <SurfaceMetric label="Focus rate" value={focusRate} tone="strong" />
          <SurfaceMetric label="Tracked minutes" value={minutesLabel(totals.totalMinutes)} />
        </div>
      </header>

      <section className="summary-band">
        <SurfaceMetric label="On task" value={minutesLabel(totals.onTaskMinutes)} tone="strong" />
        <SurfaceMetric label="Off task" value={minutesLabel(totals.offTaskMinutes)} />
        <SurfaceMetric label="Uncertain" value={minutesLabel(totals.uncertainMinutes)} tone="warm" />
        <SurfaceMetric label="Assigned tasks" value={`${snapshot.dashboard.byTask.length}`} />
      </section>

      <section className="dashboard-grid">
        <div className="panel panel-soft">
          <SectionHeader title="Daily view" subtitle="Last seven days of tracked attention." />
          <div className="stack-list">
            {snapshot.dashboard.byDay.length ? (
              snapshot.dashboard.byDay.map((day) => {
                const dayFocusRate = day.totalMinutes
                  ? Math.round((day.onTaskMinutes / day.totalMinutes) * 100)
                  : 0;

                return (
                  <div className="daily-card" key={day.date}>
                    <div className="daily-card-head">
                      <div>
                        <strong>{dateFormatter.format(new Date(day.date))}</strong>
                        <p>
                          {day.onTaskMinutes} on task, {day.offTaskMinutes} off task,{' '}
                          {day.uncertainMinutes} uncertain
                        </p>
                      </div>
                      <span>{minutesLabel(day.totalMinutes)}</span>
                    </div>
                    <ProgressMeter value={dayFocusRate} />
                  </div>
                );
              })
            ) : (
              <div className="empty-state">
                <h3>No history yet</h3>
                <p>Start a focus session to populate the dashboard.</p>
              </div>
            )}
          </div>
        </div>

        <div className="panel panel-soft">
          <SectionHeader title="Task breakdown" subtitle="Where your recovered focus time is landing." />
          <div className="stack-list">
            {snapshot.dashboard.byTask.length ? (
              snapshot.dashboard.byTask.map((task) => {
                const share = totals.totalMinutes
                  ? Math.round((task.minutes / totals.totalMinutes) * 100)
                  : 0;

                return (
                  <div className="task-breakdown-card" key={task.taskId}>
                    <div className="task-breakdown-head">
                      <div>
                        <strong>{task.title}</strong>
                        <p>{task.priority} priority</p>
                      </div>
                      <span>{minutesLabel(task.minutes)}</span>
                    </div>
                    <ProgressMeter value={share} />
                  </div>
                );
              })
            ) : (
              <div className="empty-state">
                <h3>No task assignments yet</h3>
                <p>Confident matches and manual confirmations will show up here.</p>
              </div>
            )}
          </div>
        </div>

        <div className="panel panel-soft recent-panel">
          <SectionHeader title="Recent samples" subtitle="The latest saved attention events and their source." />
          <div className="sample-table">
            <div className="sample-table-header">
              <span>Time</span>
              <span>Context</span>
              <span>Status</span>
            </div>
            {snapshot.dashboard.recentSamples.length ? (
              snapshot.dashboard.recentSamples.map((sample) => (
                <div className="sample-table-row" key={sample.id}>
                  <span>{timeFormatter.format(new Date(sample.capturedAt))}</span>
                  <div className="sample-meta">
                    <strong>{sample.windowTitle}</strong>
                    <small>
                      {sample.appName} · {sample.classifierSource}
                    </small>
                  </div>
                  <span className={`status-badge ${sample.status}`}>{statusLabel(sample.status)}</span>
                </div>
              ))
            ) : (
              <div className="empty-state compact">
                <p>No samples captured yet.</p>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};

const OverlayView = ({ snapshot }: { snapshot: AppSnapshot }) => {
  if (!snapshot.overlay) {
    return <div className="overlay-root" />;
  }

  const overlay = snapshot.overlay;

  return (
    <div className="overlay-root">
      <div className="overlay-card">
        <div className="overlay-pill">Stay on task</div>
        <h1>Tag this minute before it slips.</h1>
        <p>
          We couldn&apos;t confidently tie the current screen back to one of your tasks. If
          you were on task, pick it below and we&apos;ll learn the pattern for next time.
        </p>
        <div className="overlay-context">
          <strong>{overlay.appName}</strong>
          <span>{overlay.windowTitle}</span>
        </div>
        <div className="overlay-task-list">
          {sortTasksForDisplay(snapshot.tasks).map((task) => (
            <button
              className="overlay-task-button"
              key={task.id}
              type="button"
              onClick={() => void window.onTaskApi.manualCategorizeSample(overlay.sampleId, task.id)}
            >
              <span>{task.title}</span>
              <small>{task.priority}</small>
            </button>
          ))}
        </div>
        <button
          className="ghost-button full-width"
          type="button"
          onClick={() => void window.onTaskApi.dismissOverlay(overlay.sampleId)}
        >
          Leave as is
        </button>
      </div>
    </div>
  );
};

const OnboardingView = ({ snapshot }: { snapshot: AppSnapshot }) => {
  const isReady = !hasMissingPermissions(snapshot);

  return (
    <div className="window-shell onboarding-shell">
      <section className="hero-card onboarding-hero">
        <div className="hero-topline">
          <span className="eyebrow">First-run setup</span>
          <span className={`status-pill ${isReady ? 'live' : 'idle'}`}>
            {isReady ? 'Ready to track' : 'Permissions needed'}
          </span>
        </div>
        <div className="hero-copy">
          <h1>Give OnTask just enough visibility to help.</h1>
          <p>
            On macOS, the app needs Screen Recording to inspect what is on screen and
            Accessibility access to read the active app and window title. Screenshots are
            processed in memory and discarded after analysis.
          </p>
        </div>
        <div className="hero-actions">
          <button
            className="ghost-button hero-secondary"
            type="button"
            onClick={() => void window.onTaskApi.requestAccessibilityAccess()}
          >
            Request active window access
          </button>
          <button
            className="ghost-button hero-secondary"
            type="button"
            onClick={() => void window.onTaskApi.requestScreenRecordingAccess()}
          >
            Request screen recording
          </button>
          <button
            className="ghost-button hero-secondary"
            type="button"
            onClick={() => void window.onTaskApi.openSettings()}
          >
            Open Settings
          </button>
        </div>
      </section>

      <section className="panel panel-soft">
        <SectionHeader
          title="Current status"
          subtitle="These two permissions are what let OnTask tell whether you are on task."
        />
        <div className="permission-card-grid">
          <div className={`permission-card ${permissionTone(snapshot.permissions.screenRecording)}`}>
            <span>Screen recording</span>
            <strong>{permissionLabel(snapshot.permissions.screenRecording)}</strong>
          </div>
          <div className={`permission-card ${permissionTone(snapshot.permissions.activeWindow)}`}>
            <span>Active window access (Accessibility)</span>
            <strong>{permissionLabel(snapshot.permissions.activeWindow)}</strong>
          </div>
        </div>
        <div className="setup-cta-grid">
          <button
            className="ghost-button"
            type="button"
            onClick={() => void window.onTaskApi.openScreenRecordingSettings()}
          >
            Open Screen Recording settings
          </button>
          <button
            className="ghost-button"
            type="button"
            onClick={() => void window.onTaskApi.openAccessibilitySettings()}
          >
            Open Accessibility settings
          </button>
        </div>
      </section>

      <section className="panel panel-soft">
        <SectionHeader
          title="What to do on macOS"
          subtitle="If OnTask is not listed yet, use the add button in System Settings and pick OnTask from Applications."
        />
        <div className="setup-steps">
          <div className="setup-step">
            <span>01</span>
            <div>
              <strong>Open Privacy &amp; Security &gt; Accessibility</strong>
              <p>
                Turn OnTask on there so the app can read the currently active app and window
                title. If you do not see OnTask, use the add button and select
                /Applications/OnTask.app.
              </p>
            </div>
          </div>
          <div className="setup-step">
            <span>02</span>
            <div>
              <strong>Open Privacy &amp; Security &gt; Screen &amp; System Audio Recording</strong>
              <p>
                Turn OnTask on there so it can take the once-per-minute screen sample it uses
                to determine whether you are on task.
              </p>
            </div>
          </div>
          <div className="setup-step">
            <span>03</span>
            <div>
              <strong>Refresh, then reopen if macOS still says not determined</strong>
              <p>
                macOS can be slow to update privacy state. If the toggles are on but OnTask
                still does not reflect that, refresh here and then fully quit and reopen the app.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

const SettingsView = ({ snapshot }: { snapshot: AppSnapshot }) => {
  const [formState, setFormState] = useState<SettingsFormState>(() =>
    buildSettingsFormState(snapshot.settings)
  );
  const [showApiKey, setShowApiKey] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  const serverSettings = buildSettingsFormState(snapshot.settings);
  const isDirty = !settingsMatch(formState, serverSettings);
  const permissionsReady = !hasMissingPermissions(snapshot);
  const effectiveModel = formState.openAIModel.trim() || DEFAULT_OPENAI_MODEL;
  const cloudReady = Boolean(formState.openAIApiKey.trim());

  useEffect(() => {
    if (!isDirty) {
      setFormState(buildSettingsFormState(snapshot.settings));
    }
  }, [snapshot.settings, isDirty]);

  useEffect(() => {
    if (saveState === 'saved' && isDirty) {
      setSaveState('idle');
    }
  }, [isDirty, saveState]);

  const saveSettings = async () => {
    setSaveState('saving');

    try {
      await window.onTaskApi.updateSettings({
        theme: formState.theme,
        cloudClassifierEnabled: formState.cloudClassifierEnabled,
        overlayEnabled: formState.overlayEnabled,
        samplingIntervalSec: formState.samplingIntervalSec,
        openAIApiKey: formState.openAIApiKey.trim(),
        openAIModel: effectiveModel
      });
      setSaveState('saved');
    } catch {
      setSaveState('error');
    }
  };

  const resetSettings = () => {
    setFormState(buildSettingsFormState(snapshot.settings));
    setSaveState('idle');
  };

  return (
    <div className="window-shell settings-shell">
      <section className="hero-card settings-hero">
        <div className="hero-topline">
          <span className="eyebrow">Settings</span>
          <span className={`status-pill ${isDirty ? 'idle' : 'live'}`}>
            {isDirty ? 'Unsaved changes' : 'Synced'}
          </span>
        </div>
        <div className="hero-grid">
          <div className="hero-copy">
            <h1>Tune OnTask around how you work.</h1>
            <p>
              Shape the app’s look, how often it samples your screen, and whether uncertain
              moments can use OpenAI as a fallback.
            </p>
          </div>
          <div className="hero-metrics">
            <SurfaceMetric label="Theme" value={formState.theme} tone="warm" />
            <SurfaceMetric
              label="Cloud fallback"
              value={formState.cloudClassifierEnabled ? 'Enabled' : 'Disabled'}
              tone="strong"
            />
            <SurfaceMetric
              label="Sampling cadence"
              value={`Every ${formState.samplingIntervalSec}s`}
            />
          </div>
        </div>
        <div className="hero-actions">
          <button
            className="primary-button"
            type="button"
            disabled={!isDirty || saveState === 'saving'}
            onClick={() => void saveSettings()}
          >
            {saveState === 'saving' ? 'Saving…' : 'Save Changes'}
          </button>
          <button className="ghost-button hero-secondary" type="button" onClick={resetSettings}>
            Reset Form
          </button>
          <button
            className="ghost-button hero-secondary"
            type="button"
            onClick={() => void window.onTaskApi.openDashboard()}
          >
            Open Dashboard
          </button>
        </div>
      </section>

      <section className="settings-grid">
        <div className="settings-stack">
          <section className="panel panel-soft">
            <SectionHeader
              title="Appearance"
              subtitle="Pick the theme OnTask should use across the tray, dashboard, and setup windows."
            />
            <div className="settings-form-grid">
              <div className="field-group">
                <label className="field-label">Theme</label>
                <ThemePicker
                  value={formState.theme}
                  onChange={(theme) =>
                    setFormState((current) => ({
                      ...current,
                      theme
                    }))
                  }
                />
                <p className="field-hint">
                  Save to apply the new theme everywhere. System mode follows your device
                  appearance automatically.
                </p>
              </div>
            </div>
          </section>

          <section className="panel panel-soft">
            <SectionHeader
              title="OpenAI Fallback"
              subtitle="Use cloud vision only when the local classifier cannot confidently match the current minute."
            />
            <div className="settings-form-grid">
              <label className="toggle-card">
                <div>
                  <strong>Enable cloud vision</strong>
                  <p>
                    When local matching is uncertain, OnTask can ask OpenAI to help classify
                    the screenshot and active window context.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={formState.cloudClassifierEnabled}
                  onChange={(event) =>
                    setFormState((current) => ({
                      ...current,
                      cloudClassifierEnabled: event.target.checked
                    }))
                  }
                />
              </label>

              <div className="field-group">
                <label className="field-label" htmlFor="openai-api-key">
                  OpenAI API key
                </label>
                <div className="input-with-action">
                  <input
                    id="openai-api-key"
                    type={showApiKey ? 'text' : 'password'}
                    value={formState.openAIApiKey}
                    placeholder="sk-..."
                    onChange={(event) =>
                      setFormState((current) => ({
                        ...current,
                        openAIApiKey: event.target.value
                      }))
                    }
                  />
                  <button
                    className="ghost-button subtle-button"
                    type="button"
                    onClick={() => setShowApiKey((current) => !current)}
                  >
                    {showApiKey ? 'Hide' : 'Show'}
                  </button>
                </div>
                <p className="field-hint">
                  Saved locally on this device so the app can make fallback requests without
                  relying on a terminal environment variable.
                </p>
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="openai-model">
                  Model
                </label>
                <input
                  id="openai-model"
                  value={formState.openAIModel}
                  placeholder={DEFAULT_OPENAI_MODEL}
                  onChange={(event) =>
                    setFormState((current) => ({
                      ...current,
                      openAIModel: event.target.value
                    }))
                  }
                />
                <p className="field-hint">
                  Blank falls back to <code>{DEFAULT_OPENAI_MODEL}</code>. Current choice:{' '}
                  <strong>{effectiveModel}</strong>.
                </p>
              </div>

              <div className="settings-note">
                <strong>{cloudReady ? 'Ready for cloud fallback' : 'API key still needed'}</strong>
                <p>
                  {cloudReady
                    ? 'Once saved, uncertain samples can use OpenAI whenever cloud fallback is turned on.'
                    : 'Add an API key before enabling cloud fallback if you want uncertain minutes to use OpenAI.'}
                </p>
              </div>
            </div>
          </section>
        </div>

        <div className="settings-stack">
          <section className="panel panel-soft">
            <SectionHeader
              title="Focus Behavior"
              subtitle="Control how often the app checks in and whether it nudges you with the recategorization overlay."
            />
            <div className="settings-form-grid">
              <label className="toggle-card">
                <div>
                  <strong>Top-right overlay alert</strong>
                  <p>Let OnTask surface a quick recategorization card when a minute looks off task.</p>
                </div>
                <input
                  type="checkbox"
                  checked={formState.overlayEnabled}
                  onChange={(event) =>
                    setFormState((current) => ({
                      ...current,
                      overlayEnabled: event.target.checked
                    }))
                  }
                />
              </label>

              <div className="field-group">
                <label className="field-label" htmlFor="sampling-interval">
                  Sampling interval
                </label>
                <select
                  id="sampling-interval"
                  value={String(formState.samplingIntervalSec)}
                  onChange={(event) =>
                    setFormState((current) => ({
                      ...current,
                      samplingIntervalSec: Number(event.target.value)
                    }))
                  }
                >
                  {SAMPLING_OPTIONS.map((value) => (
                    <option key={value} value={value}>
                      Every {value} seconds
                    </option>
                  ))}
                </select>
                <p className="field-hint">
                  Shorter intervals produce finer-grained time tracking. Longer intervals are
                  quieter and lighter-weight.
                </p>
              </div>

              <div className="meta-band single-column">
                <div className="meta-chip">
                  <span>Current session</span>
                  <strong>
                    {snapshot.currentSession
                      ? `Started ${timeFormatter.format(new Date(snapshot.currentSession.startedAt))}`
                      : 'Not running'}
                  </strong>
                </div>
              </div>
            </div>
          </section>

          <section className="panel panel-soft">
            <SectionHeader
              title="Permissions & Setup"
              subtitle="These controls help you finish the macOS access flow when Screen Recording or Accessibility is missing."
            />
            <div className="permission-card-grid">
              <div className={`permission-card ${permissionTone(snapshot.permissions.screenRecording)}`}>
                <span>Screen recording</span>
                <strong>{permissionLabel(snapshot.permissions.screenRecording)}</strong>
              </div>
              <div className={`permission-card ${permissionTone(snapshot.permissions.activeWindow)}`}>
                <span>Active window access (Accessibility)</span>
                <strong>{permissionLabel(snapshot.permissions.activeWindow)}</strong>
              </div>
            </div>
            <div className="setup-cta-grid">
              <button
                className="ghost-button"
                type="button"
                onClick={() => void window.onTaskApi.openOnboarding()}
              >
                Open Setup Guide
              </button>
              <button
                className="ghost-button"
                type="button"
                onClick={() => void window.onTaskApi.refreshPermissions()}
              >
                Refresh Status
              </button>
            </div>
            <div className="settings-note">
              <strong>{permissionsReady ? 'Permissions look good' : 'Setup still needs attention'}</strong>
              <p>
                Screen Recording lets OnTask inspect the current screen sample, while
                Accessibility lets it read the active app and window title.
              </p>
            </div>
          </section>
        </div>
      </section>

      <section className="settings-footer">
        <div className="settings-status">
          {saveState === 'saved' ? (
            <span>Settings saved.</span>
          ) : null}
          {saveState === 'error' ? (
            <span>We hit a problem saving your settings. Try again.</span>
          ) : null}
          {saveState === 'idle' && !isDirty ? (
            <span>Everything here matches what the app is currently using.</span>
          ) : null}
        </div>
        <div className="button-row">
          <button className="ghost-button" type="button" onClick={resetSettings}>
            Reset
          </button>
          <button
            className="primary-button"
            type="button"
            disabled={!isDirty || saveState === 'saving'}
            onClick={() => void saveSettings()}
          >
            {saveState === 'saving' ? 'Saving…' : 'Save Changes'}
          </button>
        </div>
      </section>
    </div>
  );
};

export const App = () => {
  const snapshot = useAppSnapshot();

  useEffect(() => {
    if (!snapshot) {
      return;
    }

    return applyThemePreference(snapshot.settings.theme);
  }, [snapshot?.settings.theme]);

  if (!snapshot) {
    return <div className="loading-screen">Loading OnTask…</div>;
  }

  if (windowKind === 'dashboard') {
    return <DashboardView snapshot={snapshot} />;
  }

  if (windowKind === 'overlay') {
    return <OverlayView snapshot={snapshot} />;
  }

  if (windowKind === 'onboarding') {
    return <OnboardingView snapshot={snapshot} />;
  }

  if (windowKind === 'settings') {
    return <SettingsView snapshot={snapshot} />;
  }

  return <TrayView snapshot={snapshot} />;
};
