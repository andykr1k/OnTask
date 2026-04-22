export const IPC_CHANNELS = {
  getSnapshot: 'ontask:get-snapshot',
  createTask: 'ontask:create-task',
  updateTask: 'ontask:update-task',
  archiveTask: 'ontask:archive-task',
  startSession: 'ontask:start-session',
  stopSession: 'ontask:stop-session',
  updateSettings: 'ontask:update-settings',
  manualCategorizeSample: 'ontask:manual-categorize-sample',
  dismissOverlay: 'ontask:dismiss-overlay',
  openDashboard: 'ontask:open-dashboard',
  openOnboarding: 'ontask:open-onboarding',
  refreshPermissions: 'ontask:refresh-permissions',
  subscribeState: 'ontask:state-changed'
} as const;
