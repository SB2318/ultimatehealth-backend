# Changelog

## [1.8.0] - 2026-12-17

### Added
- **GitHub Actions CI/CD & Quality Workflows** (`.github/workflows/`):
  - `backend-ci.yml`: Automated dependency installation (`npm ci`), syntax verification, and full Jest test suite execution on `push` and `pull_request` to `main` and `development`.
  - `security-audit.yml`: Automated `npm audit --audit-level=high` and Gitleaks secret scanning.
  - `codeql.yml`: CodeQL static security analysis for JavaScript/TypeScript.
  - `test-coverage.yml`: Jest coverage reporting and artifact upload.
  - `dependency-review.yml`: Pull request dependency vulnerability and license checks.
  - `scheduled-audit.yml`: Weekly backend health, dependency freshness, and security audit.
- **CI/CD Documentation**: Added [docs/github-actions/README.md](docs/github-actions/README.md) with workflow triggers, permissions, and branch protection recommendations.
- **README Badges**: Added GitHub Actions workflow status badges to [README.md](README.md).

### Fixed
- **Glossary Model (`models/Glossary.js`)**: Fixed `reviewerId` Mongoose `ref` from `'Admin'` to `'admin'` to match `models/admin/adminModel.js`, resolving `MissingSchemaError` on `GET /api/glossary/:slug`.
- **Test Suite Isolation & Reliability**:
  - Mocked Redis in `tests/setup.js` to prevent connection timeouts in isolated test environments.
  - Made `tests/wellness.test.js`, `tests/glossary.test.js`, and `tests/userDelete.test.js` self-contained per test case (`beforeEach` setup), bringing all 10 test suites (74 tests) to passing.
