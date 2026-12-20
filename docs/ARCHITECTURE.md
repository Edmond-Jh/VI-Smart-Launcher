# Inside VI Smart Launcher

[Project overview](../README.md) · [Release guide](RELEASING.md)

## Desktop runtime

The Windows host opens a loopback listener on a random port and serves the bundled React interface at a per-session path. The browser sends operations to that same origin. The host checks the session path, host header, origin, custom request header and body size before dispatching a request. The session closes after three minutes without heartbeats when the host is idle.

| Component | Responsibility |
| --- | --- |
| [Launcher.cs](../native/Launcher.cs) | Start the window, serve embedded files, dispatch local operations and retrieve public metadata. |
| [Device.cs](../native/Device.cs) | Read hardware information, calculate file digests and store preferences and reports in Windows SQLite. |
| [model.ts](../app/model.ts) | Parse reports, merge rows by ID, compare snapshots and rank projects. |
| [Project.cs](../native/Project.cs) | Install the pinned Windows portable package under local application data after verifying the archive and both executables. |
| [tracker.ts](../app/tracker.ts) | Coordinate scheduled checks, release lookups, imports and cache updates. |
| [TrackerPanel.tsx](../app/TrackerPanel.tsx) | Render timestamps, status filters and changes in either language. |
| [Setup.cs](../native/Setup.cs) | Stage and verify the executable, then back up a previous version when replacing it. |

## From a report to the screen

1. Load a valid saved report or fall back to the snapshot embedded in the executable.
2. Fetch benchmark and catalog metadata concurrently. Reject invalid timestamps, older reports and large drops in report coverage.
3. Merge rows by project ID. When the catalog is unavailable, retain unmatched rows from the last successful report and exclude them from recommendations.
4. Check up to eight eligible repositories per refresh, four at a time. Prefer repositories with the oldest checks. The host accepts a validated owner and repository name and constructs the GitHub request itself.
5. Compare project status, release tag, FPS, memory, crash rate, sample count and ray tracing mode. Persist the accepted report and comparison baseline together. A failed write leaves the displayed report intact.

Automatic refresh runs on startup and every 15 minutes while visible. Importing a report pauses automatic checks. Restoring the previous report or successfully refreshing manually exits import mode.

## A concrete hardware check

One saved report lists 10.9 GB of VRAM for ReVive. With an 8 GB card, the gap is 2.9 GB. The UI displays `VRAM +2.9 GB`. This value describes the observed difference. The report cannot establish a game's minimum hardware requirements.

An Overview pick needs a repository link, testing status, matching GPU vendor evidence, measured RAM and VRAM within capacity, at least 20 total reports, a positive FPS value and a known crash rate below one per hour. Lower-bound memory figures and missing measurements prevent a positive recommendation. Vendor-specific FPS takes precedence over overall FPS. The sample count next to FPS refers to the displayed group. When no project fits, comparisons use the sum of RAM and VRAM shortfalls divided by their respective capacities. The ranking does not model exact CPU, GPU power limits, driver or thermal conditions.

The direct installer accepts only the project ID embedded in the Windows host. Downloads use the fixed GitHub release URL, a restricted redirect host, size checks and a pinned SHA-256 digest. The package is extracted into a fresh staging directory and moved into place only after both executable hashes match. Unlinking a profile preserves the downloaded directory. The launcher never automatically starts the project after installation.

## Local file handling

The host keeps the game path and fingerprint in a local database. A native file picker accepts the user's selection. The host checks the file again before starting it. A matching fingerprint only establishes equality with the previously selected bytes. It cannot establish that the original file was trustworthy.

## Verification

The [native and model tests](../tools/test.cjs) compile a small [fixture program](../tests/Fixture.cs) to exercise file changes and local launch. Installer tests use an isolated directory and check backup content. The [browser suite](../tests/ui.cjs) runs the compiled host with disposable state, controlled responses and a simulated clock. Network probes are opt-in. Passing the offline suite does not establish that the upstream services are currently reachable.
