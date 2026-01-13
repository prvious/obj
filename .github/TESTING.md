# Testing Guide

## E2E Tests

### Quick Start

```bash
# 1. Install tauri-driver
cargo install tauri-driver

# 2. Build the app
pnpm build
pnpm tauri build

# 3. Run tests
# Linux
xvfb-run pnpm test:e2e

# Windows
pnpm test:e2e
```

### CI Testing

E2E tests run automatically on GitHub Actions for:

- ✅ Linux (Ubuntu Latest)
- ✅ Windows (Windows Latest)

Testing on these two platforms provides sufficient coverage for macOS compatibility.

### Local Development

```bash
# Unit tests (Vitest)
pnpm test

# Unit tests with UI
pnpm test:ui

# E2E tests
pnpm test:e2e
```

See `tests/e2e/README.md` for detailed E2E testing documentation.
