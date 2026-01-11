import { Link, useParams } from "@tanstack/react-router";
import { HardDrive, FolderOpen, Settings, ArrowLeft, Plus, RefreshCw } from "lucide-react";
import { useState, useEffect, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { toast } from "sonner";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CreateBucketDialog } from "@/components/create-bucket-dialog";
import { getConnections } from "@/lib/route-guards";
import type { CreateBucketInput } from "@/types";

/** Response from list_buckets Tauri command */
interface S3BucketInfo {
  name: string;
  createdAt: string;
  region?: string;
}

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const params = useParams({ strict: false });

  // Extract connectionId from params (works for both bucket list and bucket view routes)
  const connectionId = (params as { connectionId?: string }).connectionId;

  // Get the current bucket name if we're on a bucket view page
  const currentBucketName = (params as { bucketName?: string }).bucketName;

  const [buckets, setBuckets] = useState<S3BucketInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreateDialog, setShowCreateDialog] = useState(false);

  // Get connection info
  const connection = connectionId ? getConnections().find((c) => c.id === connectionId) : null;

  // Fetch buckets from the active connection
  const fetchBuckets = useCallback(async () => {
    if (!connectionId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const result = await invoke<S3BucketInfo[]>("list_buckets", {
        connectionId,
      });
      setBuckets(result);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      setError(errorMessage);
      toast.error("Failed to load buckets", {
        description: errorMessage,
        action: {
          label: "Retry",
          onClick: () => fetchBuckets(),
        },
      });
      console.error("Failed to fetch buckets:", err);
    } finally {
      setLoading(false);
    }
  }, [connectionId]);

  // Auto-fetch buckets when connectionId changes
  useEffect(() => {
    fetchBuckets();
  }, [fetchBuckets]);

  const handleCreateBucket = async (input: CreateBucketInput): Promise<void> => {
    try {
      await invoke("create_bucket", { input });
      toast.success(`Bucket "${input.bucketName}" created successfully`);
      // Refresh the bucket list
      await fetchBuckets();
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
    <Sidebar variant="floating" collapsible="icon" {...props}>
      {/* Header: Branding + Connection + Back */}
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <div className="flex flex-col gap-2 w-full">
                <div className="flex items-center gap-2">
                  <div className="bg-sidebar-primary text-sidebar-primary-foreground flex aspect-square size-8 items-center justify-center rounded-lg">
                    <HardDrive className="size-4" />
                  </div>
                  <div className="flex flex-col gap-0.5 leading-none">
                    <span className="font-semibold">Obj</span>
                    <span className="text-xs text-sidebar-foreground/70">S3 Storage Manager</span>
                  </div>
                </div>

                {/* Connection info + Back button */}
                {connection && (
                  <div className="flex items-center justify-between w-full pl-1 pt-2 border-t">
                    <div className="flex flex-col gap-0.5 flex-1 min-w-0">
                      <span className="text-xs font-medium truncate">{connection.name}</span>
                      <span className="text-xs text-sidebar-foreground/50 truncate">
                        {connection.provider}
                      </span>
                    </div>
                    <Link to="/">
                      <Button variant="ghost" size="sm" className="h-7 px-2">
                        <ArrowLeft className="size-3" />
                      </Button>
                    </Link>
                  </div>
                )}
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      {/* Content: Actions + Bucket List */}
      <SidebarContent>
        {/* Action Buttons */}
        <SidebarGroup>
          <SidebarGroupLabel>Actions</SidebarGroupLabel>
          <SidebarGroupContent>
            <div className="flex gap-2 px-2 pb-2">
              <Button
                size="sm"
                onClick={() => setShowCreateDialog(true)}
                className="flex-1"
                disabled={!connectionId}
              >
                <Plus className="size-4 mr-1" />
                Create
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={fetchBuckets}
                disabled={!connectionId || loading}
              >
                <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
              </Button>
            </div>
          </SidebarGroupContent>
        </SidebarGroup>

        {/* Bucket List */}
        <SidebarGroup>
          <SidebarGroupLabel>Buckets</SidebarGroupLabel>
          <SidebarGroupContent>
            {loading && (
              // Skeleton loaders
              <div className="space-y-2 px-2">
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
              </div>
            )}

            {error && !loading && (
              <div className="px-2 space-y-2">
                <p className="text-sm text-destructive">{error}</p>
                <Button size="sm" variant="outline" onClick={fetchBuckets} className="w-full">
                  <RefreshCw className="size-4 mr-2" />
                  Retry
                </Button>
              </div>
            )}

            {!loading && !error && buckets.length === 0 && (
              <div className="px-2 py-4 text-center">
                <p className="text-sm text-muted-foreground">No buckets found</p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setShowCreateDialog(true)}
                  className="mt-2"
                >
                  <Plus className="size-4 mr-2" />
                  Create your first bucket
                </Button>
              </div>
            )}

            {!loading && !error && buckets.length > 0 && (
              <SidebarMenu>
                {buckets.map((bucket) => {
                  const isActive = currentBucketName === bucket.name;
                  return (
                    <SidebarMenuItem key={bucket.name}>
                      <SidebarMenuButton asChild isActive={isActive} tooltip={bucket.name}>
                        <Link
                          to="/$connectionId/buckets/$bucketName"
                          params={{
                            connectionId: connectionId!,
                            bucketName: bucket.name,
                          }}
                        >
                          <FolderOpen className="size-4" />
                          <span className="truncate">{bucket.name}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            )}
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      {/* Footer: Settings */}
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild tooltip="Settings">
              <button
                type="button"
                onClick={() => {
                  // Settings functionality can be added later
                  console.log("Settings clicked");
                  toast.info("Settings", {
                    description: "Settings panel coming soon",
                  });
                }}
              >
                <Settings className="size-4" />
                <span>Settings</span>
              </button>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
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
