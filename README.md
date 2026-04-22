# OnTask

OnTask is a cross-platform `Electron + React + TypeScript` tray app that helps a single user stay focused on a short task list. During an active focus session it samples the desktop every minute, reads the active window title, classifies whether the current screen maps to one of the active tasks, and stores only the derived attention events for later reporting.

## Features

- Tray/taskbar app with task CRUD and `high | medium | low` priorities
- Explicit focus sessions with one-minute attention samples
- Local classifier with learned rules from manual confirmations
- Optional cloud vision fallback for uncertain samples
- Top-right overlay prompt for relabeling an uncertain minute
- SQLite-backed history dashboard with daily and task breakdowns

## Scripts

- `npm run dev` starts the Electron + Vite development environment
- `npm run build` produces the production bundles in `out/`
- `npm run package` produces an unpacked desktop app directory for the current platform
- `npm run dist` produces installer artifacts in `release/`
- `npm run dist:mac` produces a macOS `dmg` and `zip`
- `npm run dist:win` produces a Windows `nsis` installer
- `npm run typecheck` runs TypeScript in strict mode
- `npm test` runs the unit tests with Node's test runner

## Installers

Release artifacts are written to `release/`.

- macOS local builds currently produce unsigned artifacts, which are fine for local testing and direct sharing
- Windows packaging is configured via `electron-builder` and emits an `nsis` installer when built on a Windows-capable environment
- Build resources for the installer, including the app icon and DMG background, are generated with `npm run assets:generate`

## Optional Cloud Classifier

Cloud fallback stays off by default. To enable the built-in OpenAI adapter, set:

- `OPENAI_API_KEY`
- `OPENAI_MODEL` (optional, defaults to `gpt-4.1-mini`)

The app only calls the cloud adapter when:

1. A focus session is active
2. Local classification is uncertain
3. Cloud fallback is enabled in settings

## Notes

- Raw screenshots are processed in memory and discarded after analysis
- Historical task data remains intact because task deletion is modeled as archiving
- macOS users will usually need Screen Recording and Accessibility permissions for the best results
