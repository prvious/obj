import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
} from "@/components/ui/command";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover";
import { useForm, usePage } from "@inertiajs/react";
import { useState } from "react";
import { store } from "@/actions/App/Http/Controllers/CredentialController";
import FormErrors from "./form-errors";
import { Check, ChevronsUpDown, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
    children: React.ReactNode;
}

export default function CreateCredential({ children }: Props) {
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [isRegionOpen, setIsRegionOpen] = useState(false);
    const { errors, regions } = usePage<{ regions: string[] }>().props;

    const form = useForm({
        name: "",
        access_key_id: "",
        secret_access_key: "",
        region: "us-east-1",
    });

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        form.submit(store());
    };

    return (
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>{children}</DialogTrigger>
            <DialogContent className="sm:max-w-[425px]">
                <DialogHeader>
                    <DialogTitle>Add Credential</DialogTitle>
                    <DialogDescription>
                        Enter your AWS credentials to access S3 buckets.
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleSubmit}>
                    <div className="grid gap-4 py-4">
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="name" className="text-right">
                                Name
                            </Label>
                            <div className="col-span-3">
                                <Input
                                    id="name"
                                    name="name"
                                    value={form.data.name}
                                    onChange={(e) => form.setData("name", e.target.value)}
                                    className="text-xs placeholder:text-xs"
                                    placeholder="Name"
                                />
                                {errors.name && (
                                    <FormErrors errors={errors.name} />
                                )}
                            </div>
                        </div>
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="access_key" className="text-right">
                                Access Key
                            </Label>
                            <div className="col-span-3">
                                <Input
                                    id="access_key"
                                    name="access_key_id"
                                    value={form.data.access_key_id}
                                    onChange={(e) => form.setData("access_key_id", e.target.value)}
                                    className="text-xs placeholder:text-xs"
                                    placeholder="AKIAIOSFODNN7EXAMPLE"
                                />
                                {errors.access_key_id && (
                                    <FormErrors errors={errors.access_key_id} />
                                )}
                            </div>
                        </div>
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="secret_key" className="text-right">
                                Secret Key
                            </Label>
                            <div className="col-span-3">
                                <Input
                                    id="secret_key"
                                    name="secret_access_key"
                                    value={form.data.secret_access_key}
                                    onChange={(e) => form.setData("secret_access_key", e.target.value)}
                                    className="text-xs placeholder:text-xs"
                                    type="password"
                                    placeholder="wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY"
                                />
                                {errors.secret_access_key && (
                                    <FormErrors
                                        errors={errors.secret_access_key}
                                    />
                                )}
                            </div>
                        </div>
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="region" className="text-right">
                                Region
                            </Label>
                            <div className="col-span-3">
                                <Popover
                                    open={isRegionOpen}
                                    onOpenChange={setIsRegionOpen}
                                >
                                    <PopoverTrigger asChild>
                                        <Button
                                            variant="outline"
                                            role="combobox"
                                            aria-expanded={isRegionOpen}
                                            className="w-full justify-between text-xs"
                                        >
                                            {form.data.region
                                                ? regions?.find(
                                                      (region) =>
                                                          region ===
                                                          form.data.region
                                                  )
                                                : "Select region..."}
                                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-full p-0">
                                        <Command>
                                            <CommandInput
                                                placeholder="Search region..."
                                                className="h-9"
                                            />
                                            <CommandList>
                                                <CommandEmpty>
                                                    No region found.
                                                </CommandEmpty>
                                                <CommandGroup>
                                                    {regions?.map((region) => (
                                                        <CommandItem
                                                            key={region}
                                                            value={region}
                                                            onSelect={(
                                                                currentValue
                                                            ) => {
                                                                form.setData(
                                                                    "region",
                                                                    currentValue ===
                                                                        form
                                                                            .data
                                                                            .region
                                                                        ? ""
                                                                        : currentValue
                                                                );
                                                                setIsRegionOpen(
                                                                    false
                                                                );
                                                            }}
                                                        >
                                                            {region}
                                                            <Check
                                                                className={cn(
                                                                    "ml-auto h-4 w-4",
                                                                    form.data
                                                                        .region ===
                                                                        region
                                                                        ? "opacity-100"
                                                                        : "opacity-0"
                                                                )}
                                                            />
                                                        </CommandItem>
                                                    ))}
                                                </CommandGroup>
                                            </CommandList>
                                        </Command>
                                    </PopoverContent>
                                </Popover>
                                {errors.region && (
                                    <FormErrors errors={errors.region} />
                                )}
                            </div>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button 
                            type="submit" 
                            disabled={form.processing}
                            data-loading={form.processing}
                        >
                            Save Credential
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
