import { MoreHorizontal } from "lucide-react";
import { cn } from "../../lib/utils";

const Ellipsis = ({ className, ...props }: React.ComponentProps<"span">) => {
    return (
        <span
            data-slot="ellipsis"
            role="presentation"
            aria-hidden="true"
            className={cn("flex size-9 items-center justify-center", className)}
            {...props}
        >
            <MoreHorizontal className="size-4" />
            <span className="sr-only">More</span>
        </span>
    );
};

export default Ellipsis;
