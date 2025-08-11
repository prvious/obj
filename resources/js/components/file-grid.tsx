interface FileGridProps {
    files?: Array<{
        id: string;
        name: string;
        type: 'file' | 'folder';
        selected?: boolean;
    }>;
}

export default function FileGrid({ files = [] }: FileGridProps) {
    // Mock data for demonstration
    const mockFiles = files.length > 0 ? files : [
        { id: '1', name: 'Document 1', type: 'file' as const },
        { id: '2', name: 'Folder 1', type: 'folder' as const },
        { id: '3', name: 'Document 2', type: 'file' as const },
        { id: '4', name: 'Folder 2', type: 'folder' as const },
        { id: '5', name: 'Document 3', type: 'file' as const },
        { id: '6', name: 'Folder 3', type: 'folder' as const },
        { id: '7', name: 'Document 4', type: 'file' as const },
        { id: '8', name: 'Folder 4', type: 'folder' as const },
        { id: '9', name: 'Document 5', type: 'file' as const, selected: true },
    ];

    return (
        <div className="flex-1 p-6">
            <div className="grid grid-cols-5 gap-4 auto-rows-max">
                {mockFiles.map((file) => (
                    <div
                        key={file.id}
                        className={`
                            aspect-square border rounded-lg p-4 flex flex-col items-center justify-center
                            hover:bg-muted transition-colors cursor-pointer
                            ${file.selected 
                                ? 'border-blue-500 bg-blue-50' 
                                : 'border-border bg-background'
                            }
                        `}
                    >
                        {/* File/Folder Icon Placeholder */}
                        <div className="w-8 h-8 mb-2 border border-border rounded"></div>
                        
                        {/* File/Folder Name */}
                        <span className="text-xs text-center text-muted-foreground truncate w-full">
                            {file.name}
                        </span>
                    </div>
                ))}
            </div>
        </div>
    );
}