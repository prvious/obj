<?php

namespace App\Livewire;

use App\Models\Credential;
use App\Queries\Aws\S3\S3Object;
use Livewire\Attributes\Computed;
use Livewire\Component;
use Livewire\WithPagination;
use Native\Desktop\Facades\Settings;

class ObjectExplorer extends Component
{
    use WithPagination;

    protected $listeners = [
        "bucket-selected" => '$refresh',
    ];

    public string $currentPrefix = '';

    public array $breadcrumbs = [];

    #[Computed()]
    public function activeBucket(): ?string
    {
        return Settings::get('active-bucket');
    }

    public function mount(): void
    {
        $this->updateBreadcrumbs();
    }

    public function navigateToFolder(string $prefix): void
    {
        $this->currentPrefix = $prefix;
        $this->updateBreadcrumbs();
        $this->resetPage();
    }

    public function navigateUp(): void
    {
        if ($this->currentPrefix) {
            // Remove the last folder from the prefix
            $segments = explode('/', trim($this->currentPrefix, '/'));
            array_pop($segments);
            $this->currentPrefix = ! empty($segments) ? implode('/', $segments).'/' : '';
            $this->updateBreadcrumbs();
            $this->resetPage();
        }
    }

    public function goToRoot(): void
    {
        $this->currentPrefix = '';
        $this->updateBreadcrumbs();
        $this->resetPage();
    }

    protected function updateBreadcrumbs(): void
    {
        $this->breadcrumbs = [];

        if ($this->currentPrefix) {
            $segments = explode('/', trim($this->currentPrefix, '/'));
            $path = '';

            foreach ($segments as $segment) {
                $path .= $segment.'/';
                $this->breadcrumbs[] = [
                    'name' => $segment,
                    'prefix' => $path,
                ];
            }
        }
    }

    #[Computed]
    public function objects()
    {
        $activeCredential = Settings::get('active-account');

        if (! $activeCredential) {
            return collect();
        }

        $credential = Credential::find($activeCredential);

        if (! $credential) {
            return collect();
        }

        return S3Object::forBucket($credential, $this->activeBucket, $this->currentPrefix)->simplePaginate(15);
    }

    protected function getFileIcon(string $fileName, bool $isFolder): string
    {
        if ($isFolder) {
            return 'lucide-folder';
        }

        $extension = strtolower(pathinfo($fileName, PATHINFO_EXTENSION));

        return match ($extension) {
            'jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp' => 'lucide-image',
            'pdf' => 'lucide-file-text',
            'doc', 'docx', 'txt', 'rtf' => 'lucide-file-text',
            'xls', 'xlsx', 'csv' => 'lucide-file-spreadsheet',
            'ppt', 'pptx' => 'lucide-presentation',
            'mp4', 'avi', 'mov', 'wmv', 'flv', 'webm' => 'lucide-video',
            'mp3', 'wav', 'flac', 'aac', 'ogg' => 'lucide-volume-2',
            'zip', 'rar', '7z', 'tar', 'gz' => 'lucide-archive',
            'json', 'xml', 'yaml', 'yml' => 'lucide-code',
            'js', 'html', 'css', 'php', 'py', 'java', 'cpp', 'cs' => 'lucide-code',
            default => 'lucide-file',
        };
    }

    public function render()
    {
        return view('livewire.object-explorer');
    }
}
