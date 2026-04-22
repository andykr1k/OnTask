import { useEffect, useState, type ReactNode } from 'react';
import { AppSnapshot, Task, TaskPriority } from '@shared/types';
import { sortTasksForDisplay } from '@shared/utils';

type WindowKind = 'tray' | 'dashboard' | 'overlay' | 'onboarding';

const windowKind = (new URLSearchParams(window.location.search).get('window') ??
  'tray') as WindowKind;

const PRIORITY_LABELS: TaskPriority[] = ['high', 'medium', 'low'];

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
          onChange={(event) => setTitle(event.target.value)}
          onBlur={() => void save()}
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
        </div>
      </section>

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
            <strong>{snapshot.permissions.screenRecording}</strong>
          </div>
          <div className={`permission-card ${permissionTone(snapshot.permissions.activeWindow)}`}>
            <span>Active window access</span>
            <strong>{snapshot.permissions.activeWindow}</strong>
          </div>
        </div>
        <div className="button-row">
          <button className="ghost-button" type="button" onClick={() => void window.onTaskApi.openOnboarding()}>
            Setup help
          </button>
          <button className="ghost-button" type="button" onClick={() => void window.onTaskApi.openDashboard()}>
            Full dashboard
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

const OnboardingView = ({ snapshot }: { snapshot: AppSnapshot }) => (
  <div className="window-shell onboarding-shell">
    <section className="hero-card onboarding-hero">
      <div className="hero-topline">
        <span className="eyebrow">First-run setup</span>
        <span className="status-pill idle">Privacy-first by default</span>
      </div>
      <div className="hero-copy">
        <h1>Give OnTask just enough visibility to help.</h1>
        <p>
          Screenshots are processed in memory and then discarded. The app only keeps the
          derived attention events that power focus history and reclassification.
        </p>
      </div>
      <div className="hero-actions">
        <button
          className="ghost-button hero-secondary"
          type="button"
          onClick={() => void window.onTaskApi.refreshPermissions()}
        >
          Refresh status
        </button>
      </div>
    </section>

    <section className="panel panel-soft">
      <SectionHeader title="Current status" subtitle="A quick readiness check for focus tracking." />
      <div className="permission-card-grid">
        <div className={`permission-card ${permissionTone(snapshot.permissions.screenRecording)}`}>
          <span>Screen recording</span>
          <strong>{snapshot.permissions.screenRecording}</strong>
        </div>
        <div className={`permission-card ${permissionTone(snapshot.permissions.activeWindow)}`}>
          <span>Active window access</span>
          <strong>{snapshot.permissions.activeWindow}</strong>
        </div>
      </div>
    </section>

    <section className="panel panel-soft">
      <SectionHeader
        title="Enable access"
        subtitle="The exact labels vary by OS, but these are the important doors to open."
      />
      <div className="setup-steps">
        <div className="setup-step">
          <span>01</span>
          <div>
            <strong>macOS: Privacy & Security</strong>
            <p>
              Open System Settings and review Screen Recording plus Accessibility. Add
              OnTask, then relaunch if macOS asks you to.
            </p>
          </div>
        </div>
        <div className="setup-step">
          <span>02</span>
          <div>
            <strong>Windows: standard desktop permissions</strong>
            <p>
              Most setups work immediately. If window titles look empty, confirm focus-related
              privacy settings and run the app normally from your desktop session.
            </p>
          </div>
        </div>
        <div className="setup-step">
          <span>03</span>
          <div>
            <strong>Start small</strong>
            <p>
              Add only a few active tasks at first. The classifier performs better when the
              choices are short, specific, and current.
            </p>
          </div>
        </div>
      </div>
      <div className="button-row">
        <button className="ghost-button" type="button" onClick={() => void window.onTaskApi.openDashboard()}>
          Open dashboard
        </button>
      </div>
    </section>
  </div>
);

export const App = () => {
  const snapshot = useAppSnapshot();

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

  return <TrayView snapshot={snapshot} />;
};
