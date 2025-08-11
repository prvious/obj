import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "../../components/ui/button";
import CreateCredential from "@/components/create-credential";
import { Plus } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";

interface Credential {
    id: string;
    name: string;
    region: string;
    default_bucket: string;
}

interface Props {
    credentials: Credential[];
}

export default function Index({ credentials }: Props) {
    const containerRef = useRef<HTMLDivElement>(null);
    const buttonContainerRef = useRef<HTMLDivElement>(null);
    const [scrollAreaHeight, setScrollAreaHeight] = useState(0);

    useLayoutEffect(() => {
        const calculateHeight = () => {
            if (containerRef.current && buttonContainerRef.current) {
                const containerHeight = containerRef.current.clientHeight;
                const buttonContainerHeight =
                    buttonContainerRef.current.clientHeight;

                const calculatedHeight =
                    containerHeight - buttonContainerHeight;

                setScrollAreaHeight(calculatedHeight);
            }
        };

        calculateHeight();
        window.addEventListener("resize", calculateHeight);

        return () => window.removeEventListener("resize", calculateHeight);
    }, []);

    return (
        <div className="flex flex-col gap-4 h-dvh items-center justify-center">
            <div className="flex items-center justify-center w-full md:w-96">
                <h2 className="text-3xl font-bold">Credentials</h2>
            </div>
            <div
                ref={containerRef}
                className="flex flex-col h-full ring-2 ring-border/50 shrink-0 border md:h-120 w-full md:w-96 md:rounded-2xl md:shadow-lg scroll-smooth"
            >
                <ScrollArea
                    className="p-3 w-full h-(--scroll-area-height)"
                    style={
                        {
                            "--scroll-area-height": `${scrollAreaHeight}px`,
                        } as React.CSSProperties
                    }
                >
                    <div className="space-y-2">
                        {credentials.length === 0 ? (
                            <p>No credentials found.</p>
                        ) : (
                            credentials.map((credential) => (
                                <div
                                    key={credential.id}
                                    className="p-3 border rounded-md"
                                >
                                    <div className="flex items-center justify-between">
                                        <h3 className="font-medium text-sm">
                                            {credential.name}
                                        </h3>
                                        <p className="text-xs text-muted-foreground">
                                            {credential.region}
                                        </p>
                                    </div>
                                    <p className="text-xs text-muted-foreground">
                                        Bucket:{" "}
                                        <span className="italic">
                                            {credential.default_bucket ||
                                                "None"}
                                        </span>
                                    </p>
                                </div>
                            ))
                        )}
                    </div>
                </ScrollArea>
                <div ref={buttonContainerRef} className="px-3 pb-3">
                    <CreateCredential>
                        <Button size={"icon"} className="w-full">
                            <Plus />
                        </Button>
                    </CreateCredential>
                </div>
            </div>
        </div>
    );
}
