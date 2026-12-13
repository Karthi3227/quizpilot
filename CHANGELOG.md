# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased] — Phase 1: Foundation

### Added

- Repository initialized with `.gitignore`, `.gitattributes`, MIT license, README, phase tracker and changelog.
- Tooling: React 19, TypeScript 6 (strict), Vite 8, Tailwind CSS 4, ESLint 10 (typescript-eslint, react-hooks, no-eval rules), Prettier, Vitest 5 with jsdom and Testing Library.
- Shared constants and a scoped logger (`src/shared/constants.ts`, `src/utils/logger.ts`).
- Manifest V3 (`manifest.json`) with minimal permissions: `storage`, `sidePanel`, `activeTab`, `scripting`; no host permissions, no static content scripts.
- Vite multi-entry build (popup, side panel, module service worker) plus a separate IIFE build for the on-demand content script.
- Dependency-free icon generator (`scripts/generate-icons.mjs`) and generated icons.
- Build validator (`scripts/validate-manifest.mjs`): MV3 shape, permission allow-list, CSP, referenced files, import-free content script.
