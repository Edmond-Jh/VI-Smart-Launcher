# VI Smart Launcher

**A Windows desktop launcher that compares community benchmarks against the hardware on your PC.**

[راهنمای فارسی](docs/README.fa.md) · [Architecture](docs/ARCHITECTURE.md) · [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md)

![English launcher with a hardware overview and three ranked projects](docs/images/overview.png)

## Why this project exists

A project with the highest reported frame rate can also exceed the memory on your graphics card. VI Smart Launcher puts those numbers next to each other. It reads a community report, checks the selected GPU and available system memory, and shows the gap in gigabytes. A project with incomplete evidence stays visible with its missing values marked.

The launcher also opens a local GTA VI build you select. It records the file's SHA-256 fingerprint and checks it again before each launch.

## Run on Windows

Use **Releases** on the repository page. Download one executable for **Windows 10 or 11 x64** with .NET Framework 4.8 and Chrome or Edge.

| File | Purpose |
| --- | --- |
| `Setup.exe` | Install on the desktop or choose **Repair / Update**. The installer backs up a different existing executable. |
| `VI-Smart-Launcher.exe` | Run the same desktop app directly, without installation. |
| `SHA256SUMS.txt` | Compare the release hashes with `Get-FileHash .\Setup.exe -Algorithm SHA256` in PowerShell. |

The preview executables are unsigned. The app starts in Persian. Select **English** in the top bar to switch languages. The interface remembers your choice.

## Hardware recommendations

Overview lists up to three active projects with a source link, matching GPU vendor, reported memory within capacity, at least 20 total reports, measured FPS and fewer than one crash per hour. The list uses vendor FPS when present, then fewer crashes and more reports to break ties. If nothing fits, the closest comparisons show memory gaps instead of a recommendation. These measurements do not guarantee performance on an individual PC.

## Direct install

**Install** downloads only the [VODKA v0.8.1 Windows compatibility layer](https://github.com/skuza-oss/vodka/releases/tag/v0.8.1). The launcher checks the pinned archive digest, extracts into a new local directory and verifies both executables before registering the build. **Open VODKA** is a separate action. Select your own supported game folder on first use. No game files are supplied. AMD support is experimental.

Direct installation is independent of the ranking. Other projects link to their repository when listed. The package URL and hashes are fixed in the native host and cannot be changed by community reports.

## Local GTA VI builds

Open **Builds** to review possible GTA VI executables found at startup. **Rescan folders** checks fixed drive roots and common Games, Rockstar Games, Epic Games and Steam library locations for GTA VI or GTA 6 folders. It checks up to 1,024 folders per location and returns up to 64 candidates. Folder names and executable headers cannot verify authenticity. **Save path** records a trusted selection locally without starting it. Use **Add build** for custom locations or filenames. Search saved builds by name or path.

![Two example GTA VI build profiles](docs/images/library.png)

Use the sliders to name a build, choose a cover, save notes or require confirmation before launch. Pin one build to Overview for quick launch. Removing a profile leaves its files on disk. Your previous selection becomes the first profile on upgrade.

Playtime measures the selected process started through this launcher and is saved when that process exits. Selecting a bootstrapper that starts another executable may undercount playtime. A forced shutdown can lose the current session. Covers, paths and play history stay in local SQLite.

## Update the launcher

Starting with 0.4.0, **Settings → Launcher updates** checks the latest stable GitHub release at startup. Turn this off independently of benchmark refresh, or use **Check for updates** at any time. On first upgrade, the existing automatic refresh preference supplies the default.

Review the release notes before choosing **Download and open Setup**. The launcher checks the installer size, GitHub asset SHA-256 digest and embedded version. These checks rely on the GitHub repository and do not provide a publisher signature. Windows may warn about the unsigned installer. Setup asks before replacing the desktop copy and keeps a backup. Portable copies elsewhere require a separate manual download.

## Explore the tracker

The bundled snapshot covers 108 projects on 17 December 2026. Only 12 have an FPS measurement. The tracker keeps those gaps visible and distinguishes a retired project from one missing in a later report.

- **Projects** filters by status, GPU vendor, favorites and available memory. Select a project name to compare it with another.
- Choose **Measured only** to hide missing FPS values. Combine **Minimum FPS** and **Minimum reports** with the other filters. The bundled snapshot has three projects with at least 25 FPS and 100 reports.
- **Latest changes** shows which measurements, statuses and releases changed between reports.
- **My system** lets you select the GPU and drive to use for comparison.
- **File check** computes a SHA-256 hash and offers a local scan when Microsoft Defender is available.

![Project tracker with a comparison of two saved reports](docs/images/tracker.png)

Screenshots use a fixed sample PC and the bundled reports. Community FPS and memory figures describe the reported test conditions. Performance on a different PC can vary.

## Engineering decisions

| Problem | Implementation |
| --- | --- |
| Two projects share a similar name | Join benchmark and catalog rows by project ID. |
| The source times out or returns an older report | Validate before committing a replacement to SQLite. Preserve the last accepted report. |
| A repository publishes more recent code | Display its release date separately from the benchmark timestamp. |
| A selected executable changes | Check its saved fingerprint and require a new selection before launch. |
| The UI language changes | Switch text and document direction together. Keep version strings and numeric comparisons readable. |

[See the data flow, matching rules and test coverage](docs/ARCHITECTURE.md).

## Build and test

Use Windows x64, Node.js 24 with npm, the Windows .NET Framework compiler and Chrome. To use Edge for tests, set `$env:VI_BROWSER = 'msedge'` in PowerShell.

```powershell
npm ci
npm run verify
```

The build generates the artwork, type-checks the React interface, bundles the UI and embeds it into the C# launcher. It then embeds the launcher in the installer.

| Command | Result |
| --- | --- |
| `npm run build` | Compile the launcher and installer into `dist/`. |
| `npm test` | Test ranking, cache handling, checksums, the native host and installation. |
| `npm run test:ui` | Exercise English and Persian in a temporary browser profile using controlled responses. |
| `npm run test:live` | Run the native checks and report reachability of the public PortWatch endpoints. |
| `npm run release:local` | Build, test and stage the executables and checksums locally. |

[Release guide](docs/RELEASING.md) · [Windows workflow](.github/workflows/windows.yml)

## Data and privacy

The app stores preferences, the selected game path and fingerprint, and cached reports under `%LOCALAPPDATA%\VI Smart Launcher`. Hardware matching runs locally. Automatic refresh checks the [PortWatch reports](https://portwatch-vi.xyz/data/community.json), [project catalog](https://portwatch-vi.xyz/api/lab/builds) and public GitHub release metadata. You can turn it off in **Projects** or import a local report.

VI Smart Launcher is an independent community project. It includes no game files or third-party game builds. Product names and trademarks belong to their respective owners. There is no affiliation with Rockstar Games, Take-Two Interactive or PortWatch.

## License

[MIT](LICENSE) covers the original launcher code and artwork. Third-party dependencies retain their licenses. See [Third-party notices](THIRD_PARTY_NOTICES.md) for attribution and data sources.

**Designed and created by Edmond**
