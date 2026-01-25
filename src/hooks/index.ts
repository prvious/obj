/**
 * Hooks Index
 *
 * Re-exports all custom React hooks
 */

export { useStronghold, useStrongholdReady, type StrongholdState, type UseStrongholdReturn } from './use-stronghold';

export { useAppStore, type AppStoreState, type AppStoreStatus, type AppStoreActions, type UseAppStoreReturn } from './use-app-store';

export {
    useKeyboardShortcuts,
    getModKey,
    getModKeyName,
    formatShortcut,
    SHORTCUT_KEYS,
    type KeyboardShortcut,
    type UseKeyboardShortcutsOptions,
} from './use-keyboard-shortcuts';

export {
    useNavigationState,
    type UseNavigationStateOptions,
    type UseNavigationStateReturn,
    type UseBucketPreferencesOptions,
    type UseBucketPreferencesReturn,
} from './use-navigation-state';

export { usePageJump, type UsePageJumpOptions, type UsePageJumpReturn } from './use-page-jump';
