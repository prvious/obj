---
name: file-double-click-preview
description: Add double-click functionality to open file previews
depends_on: null
---

## Feature Description

Enable users to open file previews by double-clicking on files in the bucket file list, providing a more intuitive and faster alternative to the existing context menu approach. This feature enhances the user experience by following standard desktop file manager conventions where double-clicking a file opens it for viewing.

Currently, users can only preview files through the context menu (right-click → Preview). This feature adds double-click support as an additional, more direct method while maintaining all existing preview functionality.

## Implementation Plan

### Frontend Components

**Modified Components:**

- `src/routes/(app)/$connectionId/buckets/$bucketName.tsx` - Add `onDoubleClick` handler to file rows
    - The file already has `handlePreview()` function for opening the file preview dialog
    - The file already uses `useFilePreview()` hook which manages preview state
    - Need to add a new `handleDoubleClick` handler that:
        - Checks if the item is a file (not a folder)
        - Prevents double-click on folders (folders already have single-click navigation)
        - Calls the existing `openPreview()` function from the `useFilePreview` hook
    - Update the `TableRow` component for files to include `onDoubleClick` event handler
    - Ensure double-click doesn't interfere with existing single-click selection behavior

**No New Components Required:**

- The file preview system already exists via `FilePreviewDialog` and `useFilePreview` hook
- Preview dialogs for different file types are already implemented

**State Management:**

- No new state needed - use existing `useFilePreview` hook which provides:
    - `isOpen` - Preview dialog open state
    - `item` - Currently previewed item
    - `openPreview(item)` - Function to open preview
    - `closePreview()` - Function to close preview

### User Interaction Flow

1. User views bucket contents with file list displayed in table
2. User double-clicks on any file row
3. Double-click handler:
    - Checks if item is a file (type === 'file')
    - If file: Opens the appropriate preview dialog based on file type
    - If folder: No action (folders use single-click for navigation)
4. Preview dialog opens with the same behavior as context menu preview
5. User can close preview and continue browsing

### Edge Cases & Considerations

1. **Folder double-click prevention:**
    - Folders should NOT open preview on double-click
    - Folders use single-click for navigation - double-click should be ignored or treated as two separate clicks

2. **Selection interaction:**
    - Single-click on files triggers selection behavior (with shift/ctrl modifiers)
    - Double-click should open preview WITHOUT clearing selection
    - Double-click timing should not interfere with shift-range or ctrl-toggle selection

3. **Performance:**
    - Double-click handler should be debounced or use React's built-in `onDoubleClick` to prevent multiple invocations
    - Preview dialog already handles loading states

4. **Accessibility:**
    - Maintain keyboard navigation (Enter/Space for file actions)
    - Double-click is an enhancement, not a replacement for existing access methods
    - Context menu preview option remains available

## Acceptance Criteria

- [ ] Double-clicking a file in the bucket list opens the file preview dialog
- [ ] Double-clicking a folder does NOT open preview and preserves folder navigation behavior
- [ ] Double-click preview uses the same file type detection as context menu preview (images, text, PDF, documents, media, unsupported)
- [ ] Single-click selection behavior remains unchanged (shift for range, ctrl/cmd for toggle)
- [ ] Double-click does not interfere with row selection state
- [ ] Context menu preview option continues to work as before
- [ ] Preview dialog shows correct file content and metadata
- [ ] All existing file preview functionality works identically whether triggered by double-click or context menu
- [ ] Code is formatted according to project standards (oxfmt)
- [ ] All tests pass

## Testing Strategy

### Unit Tests

**Test file location:** `tests/unit/file-double-click-preview.test.tsx`

**Key test cases:**

- Test double-click on file row calls `openPreview()` with correct item
- Test double-click on folder row does NOT call `openPreview()`
- Test double-click opens preview dialog (verify `isOpen` becomes true)
- Test double-click preserves file selection state
- Test preview dialog receives correct props (bucketName, connectionId, objectKey, displayName)

**Testing approach:**

- Use Vitest with React Testing Library
- Mock Tauri IPC calls using `@tauri-apps/api/mocks`
- Mock the `FilePreviewDialog` component to verify it receives correct props
- Simulate double-click events on `TableRow` elements
- Verify state changes and function calls

Example test structure:

```typescript
import { render, screen, fireEvent } from '@testing-library/react';
import { vi, test, expect, beforeAll } from 'vitest';
import { mockIPC } from '@tauri-apps/api/mocks';

test('double-clicking file row opens preview', () => {
    // Setup: render bucket view with file list
    // Action: fireEvent.doubleClick on file TableRow
    // Assert: verify FilePreviewDialog is open with correct props
});

test('double-clicking folder row does not open preview', () => {
    // Setup: render bucket view with folder in list
    // Action: fireEvent.doubleClick on folder TableRow
    // Assert: verify FilePreviewDialog remains closed
});
```

### Feature Tests

**Test file location:** `tests/feature/file-double-click-preview.feature.ts`

**Key test cases:**

- Full user flow: navigate to bucket → double-click file → verify preview opens → close preview
- Test with different file types (image, text, PDF, video, audio, unsupported)
- Verify preview content loads correctly for each file type
- Test interaction between double-click and existing selection features

**Testing approach:**

- Create full integration test simulating user workflow
- Mock S3 bucket data with various file types
- Verify preview dialog appearance and content
- Test cleanup on dialog close

## Code Formatting

Format all code using: **oxfmt**

Command to run: `pnpm format`

## Additional Notes

### Implementation Strategy

1. **Locate the TableRow for files** in `src/routes/(app)/$connectionId/buckets/$bucketName.tsx` (around line 1846-1848)
2. **Add onDoubleClick handler** to the TableRow component:
    ```tsx
    <TableRow
      className={...}
      onClick={...}
      onDoubleClick={(e) => {
        if (item.type === 'file') {
          e.stopPropagation();
          openPreview(item);
        }
      }}
    >
    ```
3. **Test the implementation** with various file types
4. **Verify no regression** in existing single-click and context menu behaviors

### Type Safety

- The `BucketItem` type is already defined in `src/components/file-preview-dialog.tsx`
- The `useFilePreview` hook is already imported and used in the bucket view component
- No new types needed for this feature

### Performance Considerations

- React's `onDoubleClick` event is natively debounced and won't trigger on single clicks
- The preview dialog already has loading states and error handling
- No additional performance optimization needed

### Browser Compatibility

- `onDoubleClick` is a standard React event supported in all browsers
- Tauri desktop app uses modern browser engine (WebKit on macOS, WebView2 on Windows)
- No compatibility concerns

### Security Considerations

- No new security concerns - uses existing preview system
- Preview dialogs already handle file content safely
- No new API calls or data exposure
