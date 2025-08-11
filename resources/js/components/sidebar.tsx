import { Ellipsis } from "lucide-react";

export default function Sidebar() {
    return (
        <div className="w-64 bg-background border-r border-border flex flex-col">
            <div className="h-16 flex items-center px-4 border-b border-border">
                <h1 className="text-lg font-semibold text-foreground">OBJ</h1>
            </div>

            <div className="flex-1 p-2">
                <div className="space-y-1">
                    <div className="h-6 flex items-center px-2">
                        <div className="w-full h-0.5 bg-foreground rounded-full transform -rotate-2"></div>
                    </div>
                    <div className="h-6 flex items-center px-2">
                        <div className="w-3/4 h-0.5 bg-foreground rounded-full transform rotate-1"></div>
                    </div>
                    <div className="h-6 flex items-center px-2">
                        <div className="w-5/6 h-0.5 bg-foreground rounded-full transform -rotate-1"></div>
                    </div>
                    <div className="h-6 flex items-center px-2">
                        <div className="w-4/5 h-0.5 bg-foreground rounded-full transform rotate-2"></div>
                    </div>
                </div>
            </div>

            <div className="h-12 px-4 border-t border-border flex items-center justify-between">
                <div className="flex items-center space-x-2">
                    <div className="w-4 h-4 rounded-full border border-border"></div>
                    <div className="flex space-x-1"></div>
                    <div className="text-foreground">
                        <Ellipsis />
                    </div>
                </div>
            </div>
        </div>
    );
}
