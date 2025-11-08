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

    public private(set) string $prefix;

    #[Computed()]
    public function activeBucket(): ?string
    {
        return Settings::get('active-bucket');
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

        return S3Object::forBucket($credential, $this->activeBucket)->simplePaginate(15);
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
