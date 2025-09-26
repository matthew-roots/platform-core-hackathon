# Dev Container Quickstart

This guide makes it easy for Windows developers to bootstrap the platform inside the VS Code dev container and launch the frontend with minimal steps.

## Prerequisites

- Docker Desktop with the WSL2 backend enabled.
- VS Code with the *Dev Containers* extension (or GitHub Codespaces).
- At least 4 CPU cores and 8 GB RAM allocated to the container for smooth builds.

## First-Time Setup

1. Open the repository in VS Code and run **Dev Containers: Reopen in Container**.
2. Wait for the container to finish provisioning. The integrated terminal prompt should look like `roots ➜` and the workspace root should be `/workspaces/platform-core`.
3. The container bootstrap runs `pnpm install` across the workspace. If you ever need to run it manually, execute `pnpm install` from the repository root.

## Starting the Frontend

```bash
cd frontend
pnpm dev
```

- VS Code automatically forwards port `5173`, and the Vite config binds to `0.0.0.0` so Windows machines can reach the dev server without extra flags.
- The dev server becomes available at [http://localhost:5173](http://localhost:5173).

## Troubleshooting

- **Browser spins forever** – confirm the dev server is running and that VS Code shows the forwarded port.
- **Terminal or UI feels frozen** – open the Command Palette and run **Developer: Reload Window**. This restarts a busy extension host without rebuilding the container.
- **High CPU usage** – check the *Processes* panel in VS Code or run `top` inside the container. Extension processes using 90%+ CPU often settle after a window reload.
- **Dev tools request 404s** – Chrome may request `/.well-known/appspecific/com.chrome.devtools.json` and `/favicon.ico`. Add placeholder files under `frontend/public/` if you want to silence the log noise.

## Useful Commands

- `pnpm test` – run the full test suite inside the container.
- `pnpm lint` – lint the monorepo.
- `cd services && make dev` – start the full backend stack if you need API support.

Refer back to the main `README.md` for deeper workflows and service-specific instructions.
