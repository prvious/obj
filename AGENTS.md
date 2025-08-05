# S3 Browser Project Development Rules

This document outlines the development rules and patterns for the S3 browser application built with Laravel and NativePHP.

## Project Overview

This is an S3 (cloud object storage) browser application similar to [S3 Browser](https://s3browser.com/). Users can add their AWS credentials and browse, upload, edit, move, and manage files in their S3 buckets.

## Architecture Patterns

### Actions Pattern

All business logic operations MUST be extracted into the `App\Actions` namespace following these rules:

- Each action MUST be a single class describing the operation (e.g., `App\Actions\DeleteFile`, `App\Actions\UploadFile`)
- Each action MUST have a single public `handle()` method
- Actions MAY accept parameters in the `handle()` method as needed
- Service container dependencies MUST use the `app()` helper function
- Actions SHOULD be focused on a single responsibility

**Example Action Structure:**
```php
namespace App\Actions;

class DeleteFile
{
    public function handle(string $bucket, string $key): bool
    {
        $s3Client = app('s3-client');
        // implementation
    }
}
```

## Technology Stack

### Frontend
- **CSS Framework**: Tailwind CSS (required for ALL styling)
- **JavaScript Framework**: React (functional components with hooks)
- **Laravel Integration**: Inertia.js for seamless Laravel-React integration
- **UI Components**: shadcn/ui for consistent design system

### Backend
- **Framework**: Laravel
- **Desktop App**: NativePHP for cross-platform desktop application

## Development Rules

### Frontend Rules
- ALL styling MUST use Tailwind CSS classes
- NO custom CSS files unless absolutely necessary
- UI components SHOULD use shadcn/ui when available
- React components MUST follow functional component pattern with hooks
- Use TypeScript for React components when possible

### Backend Rules
- Controllers SHOULD be thin - delegate business logic to Actions
- All S3 operations MUST go through Actions
- Use Laravel's built-in validation for request handling
- Database migrations MUST be version controlled

### Security Rules
- User credentials MUST be encrypted in storage
- S3 operations MUST validate user permissions
- File operations MUST include proper error handling
- Never log or expose AWS credentials in logs or error messages

## Code Organization

### Namespace Structure
```
App\Actions\
├── Auth\
│   ├── StoreCredentials
│   └── ValidateCredentials
├── Files\
│   ├── UploadFile
│   ├── DeleteFile
│   ├── RenameFile
│   ├── MoveFile
│   └── DownloadFile
└── Buckets\
    ├── ListBuckets
    ├── ListObjects
    └── CreateFolder
```

### File Naming Conventions
- Action classes: PascalCase describing the action (`DeleteFile`, `UploadFile`)
- React components: PascalCase (`FileManager`, `BucketList`)
- Routes: kebab-case (`/bucket-contents`, `/upload-file`)

## Core Features

### Must Implement
- User credential management (key/secret storage)
- Bucket browsing and navigation
- File upload functionality
- File/folder renaming
- File/folder moving
- File deletion
- File download

### Future Features
- File previews
- Batch operations
- File sharing/permissions
- Sync capabilities

## Quality Standards

### Code Quality
- All Actions MUST have corresponding tests
- React components SHOULD have basic rendering tests
- Use Laravel Pint for code formatting
- Follow PSR-12 coding standards

### Error Handling
- Actions MUST handle AWS S3 exceptions gracefully
- Frontend MUST display user-friendly error messages
- Log all S3 operation errors for debugging (without exposing credentials)

### Performance
- Implement pagination for large object listings
- Use lazy loading for file previews
- Cache bucket and object listings appropriately
- Optimize bundle size for the desktop application

## Commands

### Development
- `composer native:dev` - Start development server with hot reload
- `composer test` - Run test suite
- `php artisan pint` - Format code

### Testing
All new Actions must include unit tests. Use the following pattern:
```php
// tests/Unit/Actions/DeleteFileTest.php
class DeleteFileTest extends TestCase
{
    public function test_can_delete_file()
    {
        // Arrange
        // Act  
        // Assert
    }
}
```

## Best Practices

1. **Single Responsibility**: Each Action should do one thing well
2. **Dependency Injection**: Use `app()` helper for service container access
3. **Error Handling**: Always handle AWS SDK exceptions
4. **Testing**: Write tests for all Actions before implementation
5. **Security**: Encrypt sensitive data, validate all inputs
6. **Performance**: Consider caching and pagination for large datasets
7. **User Experience**: Provide clear feedback for all operations