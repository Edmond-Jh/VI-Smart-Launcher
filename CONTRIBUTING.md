# Contributing

Start with the [local build instructions](README.md#build-and-test). Run `npm run verify` on Windows x64 before submitting a change.

## Working on the tracker

Keep inputs in the tests small and reproducible. Cover missing values, old timestamps and renamed projects. Match rows by ID. The source may reuse a display name for multiple projects. Treat a missing entry separately from an explicit retirement.

## Working on the interface

Update Persian and English together. Inspect both directions and check narrow screens. Run `npm run screenshots` after a build if the documented screens change. This script uses a fixed hardware fixture and a temporary profile.

## Opening a pull request

Describe the problem, how you tested it and any changes to local storage or network behavior. Keep the executable, installer, databases, dependency directories and local logs out of commits. Use small synthetic examples when reporting problems. Remove local usernames, personal paths and session URLs from screenshots.

## Release process

A maintainer can follow the [release guide](docs/RELEASING.md). Ordinary pushes and pull requests run the tests. Only a pushed version tag starts publication.
