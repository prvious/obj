# AGENTS.md - S3 Browser Development Guide

## Commands

-   **Development**: `composer native:dev` (desktop app with hot reload)
-   **Build**: `npm run build` (frontend assets), `php artisan config:cache` (Laravel optimization)
-   **Testing**: `composer test` (all tests), `php artisan test --filter=ClassName` (single test)
-   **Linting**: `./vendor/bin/pint` (PHP code formatting)

## Technology Stack

-   **Backend**: Laravel 12 + NativePHP (desktop app)
-   **Frontend**: Tailwind CSS v4 + Vite + Typescript + React + Inertia.js
-   **Testing**: Pest PHP (preferred test framework)
-   **Database**: SQLite (development)

## Code Style & Architecture

-   **Actions Pattern**: All business logic goes in `App\Actions\{Category}\{ActionName}` with single `handle()` method
-   **PHP Standards**: PSR-12, 4-space indentation, use `app()` helper for dependencies
-   **Frontend**: Shadcn, Tailwind CSS ONLY (no custom CSS), functional components with hooks for React
-   **Naming**: Actions=PascalCase (`DeleteFile`), Routes=kebab-case (`/bucket-contents`)
-   **Testing**: Pest syntax preferred, all Actions must have tests in `tests/Unit/Actions/`
-   **Migrations**: No down() method. if there's a migration that already has a down() method, remove it

## React/Frontend Rules

-   **File Structure**: ALL React files/folders MUST use kebab-case (`user-profile.tsx`, `file-upload/`, `bucket-list.tsx`)
-   **Component Names**: Export as PascalCase but files are kebab-case (`export default function UserProfile()` in `user-profile.tsx`)
-   **Design System**: Strict black/white theme with red for destructive actions
-   **CSS Classes**: Use shadcn semantic classes ONLY (`bg-background`, `text-foreground`, `border-border`, `text-destructive`) - NO direct color utilities
-   **Color Palette**: `background` (white), `foreground` (black), `muted`/`muted-foreground` (grays), `destructive` (red)

## Development Rules

-   Business logic MUST go through Actions (not directly in controllers)
-   Use `php artisan test --filter=TestClassName` to run single test classes
-   AWS credentials MUST be encrypted, never logged
-   Handle S3 exceptions gracefully in all Actions
