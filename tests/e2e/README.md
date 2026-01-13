# E2E Tests with WebdriverIO and Tauri Driver

This directory contains end-to-end tests for the Obj application using WebdriverIO and tauri-driver.

## Prerequisites

### All Platforms

- Node.js 20+
- pnpm
- Rust toolchain
- tauri-driver: `cargo install tauri-driver`

### Linux

- WebKit2GTK dependencies
- webkit2gtk-driver
- Xvfb (for headless testing)

```bash
sudo apt-get update
sudo apt-get install -y \
  libwebkit2gtk-4.1-dev \
  libgtk-3-dev \
  libayatana-appindicator3-dev \
  librsvg2-dev \
  libssl-dev \
  libsoup-3.0-dev \
  libjavascriptcoregtk-4.1-dev \
  webkit2gtk-driver \
  xvfb
```

### Windows

- WebView2 (usually pre-installed on Windows 10/11)

## Running Tests Locally

### 1. Build the Application

```bash
# Install dependencies
pnpm install

# Build frontend
pnpm build

# Build Tauri app
pnpm tauri build
```

### 2. Run Tests

**Linux (with Xvfb):**

```bash
xvfb-run pnpm test:e2e
```

**Windows:**

```bash
pnpm test:e2e
```

**macOS:**

```bash
# tauri-driver is not supported on macOS
# Use the CI pipeline to test on Linux/Windows instead
```

## CI/CD

Tests run automatically on GitHub Actions for every push and pull request on:

- **Ubuntu Latest** (using Xvfb for headless testing)
- **Windows Latest** (native WebView2)

See `.github/workflows/e2e-tests.yml` for the complete CI configuration.

## Test Structure

```
tests/e2e/
├── specs/          # Test specifications
│   ├── app-launch.e2e.ts
│   └── connection.e2e.ts
└── utils/          # Test utilities and helpers
    └── tauri-driver.ts
```

## Configuration

The WebdriverIO configuration is in `wdio.conf.ts` at the project root. Key settings:

- **TAURI_APP_PATH**: Path to the built Tauri binary
- **TAURI_DRIVER_PORT**: Port for tauri-driver (default: 4444)
- **SPAWN_TAURI_DRIVER**: Whether to auto-spawn tauri-driver (default: true)

### Environment Variables

```bash
# Custom binary path
export TAURI_APP_PATH=/path/to/your/binary

# Custom port
export TAURI_DRIVER_PORT=5555

# Disable auto-spawning (if managing tauri-driver separately)
export SPAWN_TAURI_DRIVER=false
```

## Troubleshooting

### Linux: Tests fail with display errors

Make sure you're running with `xvfb-run`:

```bash
xvfb-run pnpm test:e2e
```

### Windows: WebView2 not found

Install WebView2 Runtime:
https://developer.microsoft.com/en-us/microsoft-edge/webview2/

### Binary not found

Ensure you've built the application first:

```bash
pnpm build
pnpm tauri build
```

### Port already in use

Change the port or kill the process using port 4444:

```bash
# Linux/macOS
lsof -ti:4444 | xargs kill -9

# Windows
netstat -ano | findstr :4444
taskkill /PID <PID> /F
```

## Writing New Tests

1. Create a new file in `tests/e2e/specs/` with the `.e2e.ts` extension
2. Use the utilities from `tests/e2e/utils/tauri-driver.ts`
3. Follow the existing test patterns

Example:

```typescript
import { browser } from '@wdio/globals';

describe('My Feature', () => {
    it('should work correctly', async () => {
        const element = await browser.$('#my-element');
        await expect(element).toBeDisplayed();
    });
});
```

## Resources

- [Tauri WebDriver Testing Guide](https://tauri.app/develop/tests/webdriver/)
- [WebdriverIO Documentation](https://webdriver.io/)
- [tauri-driver Repository](https://github.com/tauri-apps/tauri/tree/dev/crates/tauri-driver)
