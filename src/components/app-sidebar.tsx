import { Link, useParams } from "@tanstack/react-router";
import {
  HardDrive,
  FolderOpen,
  ChevronRight,
  Plus,
  RefreshCw,
  Command,
  MoreHorizontal,
  ChevronsUpDown,
  Trash2,
  Sun,
  Moon,
  Monitor,
  LogOut,
  Edit2,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import type { CreateBucketInput } from "@/types";
import { cn } from "@/lib/utils";

import { CreateBucketDialog } from "@/components/create-bucket-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuLabel,
  DropdownMenuGroup,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Skeleton } from "@/components/ui/skeleton";
import { useBuckets, useCreateBucket } from "@/hooks/queries";
import { getConnections } from "@/lib/route-guards";
import { useTheme } from "@/lib/theme-provider";

// Navigation items for the inset sidebar
export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const params = useParams({ strict: false });

  // Extract connectionId from params (works for both bucket list and bucket view routes)
  const connectionId = (params as { connectionId?: string }).connectionId;

  // Get the current bucket name if we're on a bucket view page
  const currentBucketName = (params as { bucketName?: string }).bucketName;

  const [showCreateDialog, setShowCreateDialog] = useState(false);

  // Get connection info
  const connections = getConnections();
  const connection = connectionId
    ? connections.find((c) => c.id === connectionId)
    : null;
  const { setTheme } = useTheme();

  // Fetch buckets using TanStack Query
  const {
    data: buckets = [],
    isLoading: loading,
    error,
    refetch: fetchBuckets,
  } = useBuckets(connectionId);

  // Create bucket mutation
  const createBucketMutation = useCreateBucket();

  const handleCreateBucket = async (
    input: CreateBucketInput,
  ): Promise<void> => {
    try {
      await createBucketMutation.mutateAsync(input);
      toast.success(`Bucket "${input.bucketName}" created successfully`);
      setShowCreateDialog(false);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      toast.error("Failed to create bucket", {
        description: errorMessage,
      });
      throw err;
    }
  };

  return (
    <Sidebar variant="inset" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              className="flex items-center justify-center gap-2"
            >
              <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                <Command className="size-4" />
              </div>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-semibold">Obj</span>
                <span className="truncate text-xs">S3 Manager</span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {/* Buckets Group with Tree Structure */}
        {connectionId && (
          <SidebarGroup>
            <SidebarGroupLabel>Buckets</SidebarGroupLabel>
            <DropdownMenu>
              <DropdownMenuTrigger className="absolute top-3.5 right-3 flex aspect-square w-5 items-center justify-center rounded-md p-0 text-sidebar-foreground ring-sidebar-ring outline-hidden transition-transform group-data-[collapsible=icon]:hidden after:absolute after:-inset-2 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 md:after:hidden [&>svg]:size-4 [&>svg]:shrink-0">
                <MoreHorizontal />
                <span className="sr-only">Bucket Actions</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="right" align="start">
                <DropdownMenuItem onClick={() => setShowCreateDialog(true)}>
                  <Plus className="mr-2 size-4" />
                  <span>New Bucket</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => fetchBuckets()}>
                  <RefreshCw
                    className={cn("mr-2 size-4", loading && "animate-spin")}
                  />
                  <span>Refresh</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <SidebarMenu>
              {/* Loading State */}
              {loading && (
                <div className="space-y-1 px-2 py-1">
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                </div>
              )}

              {/* Error State */}
              {error && !loading && (
                <div className="px-2 py-2 text-xs text-destructive">
                  <p className="mb-2">Failed to load buckets</p>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => fetchBuckets()}
                    className="h-7 w-full"
                  >
                    Retry
                  </Button>
                </div>
              )}

              {/* Empty State */}
              {!loading && !error && buckets.length === 0 && (
                <div className="px-4 py-8 text-center text-xs text-muted-foreground">
                  <p>No buckets found</p>
                </div>
              )}

              {/* Buckets Tree */}
              {!loading && !error && buckets.length > 0 && (
                <Collapsible defaultOpen className="group/collapsible">
                  <SidebarMenuItem>
                    <CollapsibleTrigger>
                      <SidebarMenuButton>
                        <HardDrive className="size-4" />
                        <span>{connection?.name || "Connection"}</span>
                        <ChevronRight className="ml-auto transition-transform group-data-[state=open]/collapsible:rotate-90" />
                      </SidebarMenuButton>
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <SidebarMenuSub>
                        {buckets.map((bucket) => {
                          const isActive = currentBucketName === bucket.name;
                          return (
                            <SidebarMenuSubItem key={bucket.name}>
                              <SidebarMenuSubButton asChild isActive={isActive}>
                                <Link
                                  to="/$connectionId/buckets/$bucketName"
                                  params={{
                                    connectionId: connectionId,
                                    bucketName: bucket.name,
                                  }}
                                >
                                  <FolderOpen className="size-4" />
                                  <span>{bucket.name}</span>
                                </Link>
                              </SidebarMenuSubButton>
                            </SidebarMenuSubItem>
                          );
                        })}
                      </SidebarMenuSub>
                    </CollapsibleContent>
                  </SidebarMenuItem>
                </Collapsible>
              )}
            </SidebarMenu>
          </SidebarGroup>
        )}
      </SidebarContent>

      <SidebarFooter>
        {connectionId && connection && (
          <SidebarMenu>
            <SidebarMenuItem>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <SidebarMenuButton
                    size="lg"
                    className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
                  >
                    <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                      {/* Initials or Icon */}
                      <span className="font-semibold uppercase">
                        {connection.name.slice(0, 2)}
                      </span>
                    </div>
                    <div className="grid flex-1 text-left text-sm leading-tight">
                      <span className="truncate font-semibold">
                        {connection.name}
                      </span>
                      <span className="truncate text-xs">
                        {connection.endpoint}
                      </span>
                    </div>
                    <ChevronsUpDown className="ml-auto size-4" />
                  </SidebarMenuButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                className="w-[--radix-dropdown-menu-trigger-width] min-w-56 rounded-lg"
                side="bottom"
                align="end"
                sideOffset={4}
              >
                <DropdownMenuLabel className="p-0 font-normal">
                  <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                    <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                      <span className="font-semibold uppercase">
                        {connection.name.slice(0, 2)}
                      </span>
                    </div>
                    <div className="grid flex-1 text-left text-sm leading-tight">
                      <span className="truncate font-semibold">
                        {connection.name}
                      </span>
                      <span className="truncate text-xs">
                        {connection.endpoint}
                      </span>
                    </div>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Switch Account</DropdownMenuLabel>
                  {connections.map((c) => (
                    <DropdownMenuItem key={c.id} asChild>
                      <Link
                        to="/$connectionId/buckets"
                        params={{ connectionId: c.id }}
                        className="flex w-full cursor-pointer items-center gap-2"
                      >
                        <div className="flex size-6 items-center justify-center rounded-sm border">
                          <span className="text-xs uppercase">
                            {c.name.slice(0, 1)}
                          </span>
                        </div>
                        <span className="truncate">{c.name}</span>
                      </Link>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem>
                    <Edit2 className="mr-2 size-4" />
                    Edit Connection
                  </DropdownMenuItem>
                  <DropdownMenuItem className="text-destructive focus:text-destructive">
                    <Trash2 className="mr-2 size-4" />
                    Delete Connection
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Theme</DropdownMenuLabel>
                  <DropdownMenuItem onClick={() => setTheme("light")}>
                    <Sun className="mr-2 size-4" />
                    Light
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setTheme("dark")}>
                    <Moon className="mr-2 size-4" />
                    Dark
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setTheme("system")}>
                    <Monitor className="mr-2 size-4" />
                    System
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem>
                  <LogOut className="mr-2 size-4" />
                  Log out
                </DropdownMenuItem>
              </DropdownMenuContent>
              </DropdownMenu>
            </SidebarMenuItem>
          </SidebarMenu>
        )}
      </SidebarFooter>
      <SidebarRail />

      {/* Create Bucket Dialog */}
      {connectionId && (
        <CreateBucketDialog
          isOpen={showCreateDialog}
          connectionId={connectionId}
          onClose={() => setShowCreateDialog(false)}
          onCreateBucket={handleCreateBucket}
        />
      )}
    </Sidebar>
  );
}
