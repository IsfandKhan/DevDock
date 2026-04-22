# DevDeck

DevDeck is a per-project developer workspace manager for your local machine.

Each workspace represents a real project on disk. Inside a workspace you can define services, switch env profiles, stream logs, check health, inspect Docker resource usage, and control everything from the app or system tray.

Built with Electron, React, TypeScript, Tailwind, Zustand, Dockerode, xterm.js, and electron-store.

## What It Does

- Manages multiple project workspaces with name, root path, and color tag.
- Runs npm/Node services with command, working directory, and optional health port.
- Runs Docker services with image, container name, and host/container port mappings.
- Runs database services using Docker-backed Postgres and Mongo presets.
- Starts, stops, and restarts individual services.
- Starts and stops all services in the active workspace.
- Streams live per-service logs through xterm.js.
- Supports log search, clear, and verbose timestamp/stream rendering.
- Manages env profiles per workspace, such as `.env.local` and `.env.staging`.
- Activates env profiles by copying or symlinking them to `.env`.
- Runs configurable port health checks.
- Shows Docker CPU and memory stats through Dockerode.
- Lives in the system tray with active workspace switching and quick service controls.
- Keeps the renderer sandboxed; all OS, Docker, filesystem, and process operations stay in the Electron main process.

## Quick Start

```sh
npm install
npm run dev
```

If your shell has `ELECTRON_RUN_AS_NODE=1`, Electron will launch as plain Node and the app will fail to start with `electron.app` undefined. Start DevDeck with that variable unset:

```sh
env -u ELECTRON_RUN_AS_NODE npm run dev
```

## Scripts

```sh
npm run dev          # Launch Electron with hot reload
npm test             # Run focused unit tests
npm run typecheck    # Typecheck main, preload, shared, and renderer code
npm run build        # Production build into out/
npm run start        # Preview the built app
```

## Core Concepts

### Workspaces

A workspace is a project root on disk. Services and env profiles are scoped to a workspace, and the active workspace controls dashboard counts, tray actions, and service lists.

Stored fields:

- `name`
- `rootPath`
- `color`

### Services

DevDeck supports three service kinds.

`npm`

- Runs a user-authored shell command with `child_process.spawn`.
- Supports an optional `cwd`, relative to the workspace root.
- Supports an optional `healthPort` checked on `localhost`.

Example:

```txt
name: web
command: npm run dev
cwd: apps/web
healthPort: 5173
```

`docker`

- Uses Dockerode from the main process.
- Reuses a container by name if it already exists.
- Pulls the configured image if missing.
- Supports explicit host/container port mappings.

Example:

```txt
name: nginx
containerName: devdeck-nginx
image: nginx:alpine
ports: 18080:80
```

`database`

- Docker-backed preset service for local databases.
- Supports Postgres and Mongo.
- Postgres containers get local development defaults:
  `POSTGRES_USER=devdeck`, `POSTGRES_PASSWORD=devdeck`, `POSTGRES_DB=devdeck`.

Default presets:

| Engine   | Image                | Host Port | Container Port |
| :------- | :------------------- | --------: | -------------: |
| Postgres | `postgres:16-alpine` | `15432`   | `5432`         |
| Mongo    | `mongo:7`            | `27017`   | `27017`        |

### Env Profiles

Env profiles are workspace-relative files that can be activated as the workspace `.env`.

Examples:

- `.env.local`
- `.env.staging`
- `config/.env.preview`

Activation modes:

- `copy`: copies the selected profile file to `.env`.
- `symlink`: replaces `.env` with a symlink to the selected profile file.

Env profile paths must be relative to the workspace root and cannot escape it.

### Logs

Each service has its own log stream.

- stdout renders normally.
- stderr renders red.
- system messages render dimmed.
- search filters visible log chunks.
- clear removes the renderer-side visible buffer for that service.
- verbose mode prefixes lines with timestamp and stream name.

### Health

Health checks are lifecycle metadata, separate from process status.

A service can be `running` while health is `unhealthy`.

Health behavior:

- npm services check the configured `healthPort`.
- Docker services check the first configured host port.
- database services check their configured host port.
- services without a configured port show `Health unknown`.

The health interval is configurable in Settings.

### System Tray

The tray menu supports:

- show/hide DevDeck
- start all services for the active workspace
- stop all services for the active workspace
- switch active workspace
- quit with clean service shutdown

Tray icon state:

- green when active workspace services are running and healthy
- red when any active workspace service is stopped, errored, or unhealthy

Minimize-to-tray and close-to-tray are configurable in Settings.

## Settings

Settings are persisted locally through electron-store.

Available settings:

- Docker socket path
- health check interval
- log verbosity
- minimize to tray
- close to tray
- env activation mode

Leave Docker socket path blank to use Dockerode defaults.

## Architecture

DevDeck follows a strict process-boundary model:

```txt
Renderer (React)           <->   Main Process (Node)
  UI, state, views                child_process, Docker, filesystem
  no Node access                  all system operations
          |
          +---- typed IPC contract ----+
                 src/shared/ipc.ts
```

The renderer is sandboxed and talks to the main process exclusively through the preload bridge. It never imports or calls `child_process`, Dockerode, or filesystem APIs directly.

Main process owns:

- service lifecycle
- Docker operations
- env file activation
- health monitoring
- tray lifecycle
- persistence

Renderer owns:

- UI state
- page navigation
- form interactions
- log display

## Project Layout

```txt
src/
├── main/
│   ├── index.ts              Electron bootstrap and window lifecycle
│   ├── store.ts              electron-store schema and defaults
│   ├── ipc/                  IPC handlers by domain
│   │   ├── env.ts
│   │   ├── service.ts
│   │   ├── settings.ts
│   │   └── workspace.ts
│   └── services/
│       ├── DockerRunner.ts
│       ├── EnvService.ts
│       ├── HealthMonitor.ts
│       ├── LogBuffer.ts
│       ├── NpmRunner.ts
│       ├── ServiceRunner.ts
│       ├── ServiceSupervisor.ts
│       ├── TrayController.ts
│       └── settings.ts
├── preload/
│   ├── index.ts              contextBridge API
│   └── index.d.ts            window.devdeck typing
├── shared/
│   └── ipc.ts                shared domain types and IPC contract
└── renderer/
    ├── index.html
    └── src/
        ├── App.tsx
        ├── components/
        ├── pages/
        ├── store/
        └── lib/
```

## Persistence

DevDeck stores local app data with electron-store.

On macOS, the default path is:

```txt
~/Library/Application Support/devdeck/devdeck.json
```

Persisted data includes:

- workspaces
- services
- env profiles
- active workspace id
- app settings

Runtime state is not persisted:

- child processes
- Docker runtime status
- health snapshots
- logs

## Testing

Vitest covers focused main-process behavior:

- env profile path safety
- database-to-Docker config mapping
- Docker CPU percentage calculation

Run:

```sh
npm test
```

## Build Status

Completed phases:

| Phase | Scope                                                       | Status |
| :---- | :---------------------------------------------------------- | :----- |
| 1     | Scaffold, workspace CRUD, sidebar navigation                | Done   |
| 2     | npm/Node process management and live logs                   | Done   |
| 3     | Docker integration via Dockerode                            | Done   |
| 4     | Env file switcher                                           | Done   |
| 5     | Health checks and status badges                             | Done   |
| 6     | System tray integration and polish                          | Done   |
| 7     | Database kind, log tools, settings, symlink mode, tests     | Done   |

## Known Notes

- Docker must be running before starting Docker or database services.
- Postgres and Mongo service presets are designed for local development, not production hardening.
- Build and test may emit a `postcss.config.js` module type warning. It does not block the app.
