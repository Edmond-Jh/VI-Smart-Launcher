# Publishing a Windows release

[Project overview](../README.md) · [Workflow](../.github/workflows/windows.yml)

## Local verification

From the repository root on Windows x64, run the following commands in PowerShell.

```powershell
npm ci
npm run release:local
```

The local command creates `dist/release/v<version>/` with `Setup.exe`, `VI-Smart-Launcher.exe` and `SHA256SUMS.txt`. It never pushes to GitHub. Both Windows file versions are checked against `package.json` before packaging. The executables are unsigned.

## First release

Push the source to the repository's `main` branch and confirm the Windows build passes. From the clean commit you intend to release, run these commands to create and push the initial tag.

```powershell
$tag = node tools/version.cjs
git tag -a $tag -m "VI Smart Launcher $tag"
git push origin $tag
```

Pushing a matching version tag triggers publication. The workflow rejects mismatched tags. A test failure stops the release. The publish job downloads only the build artifact, checks both SHA-256 digests and publishes the files to GitHub Releases. The build job has read-only repository access. Only the publish job receives permission to write release assets.

## Subsequent releases

Commit the finished changes and update [the changelog](../CHANGELOG.md). Start from a clean working tree on `main`. Choose `patch` for a fix or `minor` for a feature.

```powershell
npm version patch --no-git-tag-version
npm run release:local
```

If the tests pass, review the changes and publish the release commit and its tag.

```powershell
$tag = node tools/version.cjs
git add package.json package-lock.json
git commit -m "Release $tag"
git tag -a $tag -m "VI Smart Launcher $tag"
git push origin main
git push origin $tag
```

Open the release and verify that both executables and the checksum file are present. Download the installer and compare its hash with the checksum published in that same release. Separate builds can have different hashes. Use a new version for corrections to a published release.

If an automatic release cannot run, use GitHub's release editor and attach the three files from a single verified local build. Upload the source tree separately as the repository contents. Keep test state, local credentials and generated build directories out of commits.
