# GitHub Actions CI/CD & Quality Workflows

This document describes the automated CI, security, code quality, and scheduled health audit workflows configured in `.github/workflows/`.

## Workflow Overview

| Workflow | File | Triggers | Purpose |
| --- | --- | --- | --- |
| **Backend CI** | `backend-ci.yml` | `push` / `pull_request` (`main`, `development`) | `npm ci`, optional lint/format checks, syntax check, `npm test` |
| **Security Audit** | `security-audit.yml` | `push` / `pull_request` (`main`, `development`) | `npm audit --audit-level=high` + Gitleaks secret scan |
| **CodeQL Analysis** | `codeql.yml` | `push` / `pull_request` (`main`), weekly `schedule` | Static security analysis for JavaScript/TypeScript |
| **Test Coverage** | `test-coverage.yml` | `push` / `pull_request` (`main`, `development`) | Runs Jest with `--coverage` and uploads coverage artifacts |
| **API Quality Checks** | `api-quality.yml` | `push` / `pull_request` (`main`, `development`) | Runs Express API integration, auth, validation, and status code tests |
| **Dependency Review** | `dependency-review.yml` | `pull_request` (`main`, `development`) | Blocks PRs introducing `high`+ severity vulnerabilities or denied licenses |
| **Scheduled Backend Health Audit** | `scheduled-audit.yml` | Weekly `schedule` (Monday 04:00 UTC), `workflow_dispatch` | Config consistency, full test suite, `npm audit`, and `npm outdated` reports |

## Required Repository Secrets

- **None required.** All workflows use the built-in `GITHUB_TOKEN` and isolated test environment variables (`NODE_ENV=test` with `mongodb-memory-server` and mocked Redis/Firebase/Kafka).
- Never store production credentials or `.env` secrets in workflow files.

## Required GitHub Permissions

All workflows follow least-privilege `GITHUB_TOKEN` permissions:
- `contents: read` (all workflows)
- `security-events: write` (`codeql.yml` only, to upload SARIF results)
- `pull-requests: read` (`dependency-review.yml` only)

Ensure **Settings → Code security and analysis → Dependency graph** is enabled for `dependency-review.yml` and **Code scanning** is enabled for `codeql.yml`.

## How to Run Each Workflow

- **Automatic**: Open or update a Pull Request targeting `main` or `development`, or push to those branches.
- **Manual**: `scheduled-audit.yml` supports `workflow_dispatch` and can be triggered from the **Actions** tab in GitHub.

## Known Limitations

- **ESLint / Prettier**: `package.json` does not currently define `lint` or `format:check` scripts, so `backend-ci.yml` skips them gracefully until configured.
- **Coverage Thresholds**: `test-coverage.yml` generates and uploads coverage artifacts without enforcing hard percentage thresholds yet; thresholds should be added once a baseline is established.
- **Database & Redis**: Integration tests run against `mongodb-memory-server` with Redis/Firebase/Kafka mocked in `tests/setup.js`.

## Recommended Required PR Status Checks

Configure the following checks as required under **Settings → Branches → Branch protection rules** for `main` and `development`:
- `Build, Syntax & Test` (`backend-ci.yml`)
- `Express API Integration & Validation` (`api-quality.yml`)
- `Dependency Review` (`dependency-review.yml`)
- `Analyze JavaScript / TypeScript` (`codeql.yml`)
