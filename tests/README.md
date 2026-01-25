# E2E Tests

This directory contains Playwright end-to-end tests for the OBJ application.

## Running Tests

### Prerequisites

1. Make sure dependencies are installed:

    ```bash
    pnpm install
    ```

2. Install Playwright browsers (first time only):
    ```bash
    pnpm exec playwright install
    ```

### Commands

```bash
# Run all E2E tests
pnpm test:e2e

# Run tests with UI mode (interactive)
pnpm test:e2e:ui

# Run tests in headed browser (visible browser window)
pnpm test:e2e:headed

# Run a specific test file
pnpm exec playwright test tests/pagination.spec.ts

# Run tests matching a pattern
pnpm exec playwright test -g "pagination"
```

## Test Structure

### `pagination.spec.ts`

Tests for the length-aware pagination feature in the bucket view:

- **Pagination Controls Rendering**: Verifies that pagination elements render correctly
- **Navigation**: Tests prev/next navigation and direct page navigation
- **Page Size**: Tests page size selector functionality
- **Ellipsis Display**: Verifies ellipsis appears for large page ranges
- **Loading States**: Tests behavior during loading
- **Empty States**: Tests display when no items exist
- **Accessibility**: Verifies ARIA labels and accessibility features
- **Page Jump**: Tests direct page jump feature for length-aware pagination

### Fixtures

Located in `tests/fixtures/`:

- `pagination-fixture.ts`: Reusable `PaginationControls` helper class for interacting with pagination components

## Writing Tests

### Test Environment

Tests run against the development server (started automatically by Playwright):

- Base URL: `http://localhost:1420`
- Browser: Chromium (by default)

### Best Practices

1. **Use data-testid attributes**: All pagination controls use `data-testid` for reliable selection
2. **Wait for network idle**: Use `page.waitForLoadState('networkidle')` after navigation
3. **Handle conditional states**: Tests should handle cases where pagination may not be visible
4. **Use the PaginationControls helper**: Import from fixtures for consistent element selection

### Example Test

```typescript
import { test, expect } from '@playwright/test';
import { PaginationControls } from './fixtures/pagination-fixture';

test('should navigate to next page', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    const pagination = new PaginationControls(page);

    if (await pagination.exists()) {
        const nextEnabled = await pagination.nextButton.isEnabled();

        if (nextEnabled) {
            await pagination.goToNextPage();
            await page.waitForLoadState('networkidle');

            // Verify navigation
            await expect(pagination.prevButton).toBeEnabled();
        }
    }
});
```

## Configuration

See `playwright.config.ts` in the project root for configuration options:

- Test directory: `./tests`
- Base URL: `http://localhost:1420`
- Retry on CI: 2 retries
- HTML reporter enabled

## Notes

- Tests require the application to be running (Playwright starts the dev server automatically)
- For Tauri integration tests, the application needs to be built and running as a desktop app
- Some tests may be skipped if the application state doesn't meet prerequisites (e.g., no connections configured)
