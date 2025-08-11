interface StatusBarProps {
    itemsCount?: number;
    selectedCount?: number;
}

export default function StatusBar({
    itemsCount = 0,
    selectedCount = 0,
}: StatusBarProps) {
    return (
        <div className="h-8 bg-background border-t border-border flex items-center justify-between px-4 text-xs text-muted-foreground">
            <div className="flex items-center space-x-4">
                <span>{itemsCount} items</span>
                {selectedCount > 0 && <span>{selectedCount} selected</span>}
            </div>

            <div className="flex items-center space-x-2">
                <div className="w-3 h-3 rounded-full border border-border"></div>
                <div className="flex space-x-1">
                    <div className="w-3 h-0.5 bg-muted-foreground rounded-full transform"></div>
                    <div className="w-3 h-0.5 bg-muted-foreground rounded-full transform"></div>
                </div>
                <span>•••</span>
            </div>
        </div>
    );
}
