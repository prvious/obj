import { useState, useMemo } from "react";
import type { S3ConnectionSanitized, S3Provider } from "../../types/connection";
import { ConnectionItem, ConnectionAction } from "./ConnectionItem";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Plus, Search, LayoutList, LayoutGrid, ArrowUpDown, Database } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";

type ViewMode = "list" | "grid";
type SortField = "name" | "provider" | "region";
type SortDirection = "asc" | "desc";

interface SortConfig {
  field: SortField;
  direction: SortDirection;
}

interface FilterConfig {
  searchText: string;
  provider?: S3Provider;
}

interface ConnectionListProps {
  connections: S3ConnectionSanitized[];
  loading?: boolean;
  error?: string | null;
  onConnectionAction?: (connection: S3ConnectionSanitized, action: ConnectionAction) => void;
  onAddNew?: () => void;
}

const PROVIDER_LABELS: Record<S3Provider, string> = {
  AWS_S3: "Amazon S3",
  MINIO: "MinIO",
  WASABI: "Wasabi",
  DIGITALOCEAN_SPACES: "DigitalOcean Spaces",
  BACKBLAZE: "Backblaze B2",
  CUSTOM: "Custom S3",
};

export function ConnectionList({
  connections,
  loading = false,
  error = null,
  onConnectionAction,
  onAddNew,
}: ConnectionListProps) {
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [sortConfig, setSortConfig] = useState<SortConfig>({
    field: "name",
    direction: "asc",
  });
  const [filterConfig, setFilterConfig] = useState<FilterConfig>({
    searchText: "",
  });

  const filteredAndSortedConnections = useMemo(() => {
    let result = [...connections];

    if (filterConfig.searchText) {
      const searchLower = filterConfig.searchText.toLowerCase();
      result = result.filter(
        (conn) =>
          conn.name.toLowerCase().includes(searchLower) ||
          conn.endpoint.toLowerCase().includes(searchLower) ||
          conn.region.toLowerCase().includes(searchLower),
      );
    }

    if (filterConfig.provider) {
      result = result.filter((conn) => conn.provider === filterConfig.provider);
    }

    result.sort((a, b) => {
      let comparison = 0;

      switch (sortConfig.field) {
        case "name":
          comparison = a.name.localeCompare(b.name);
          break;
        case "provider":
          comparison = a.provider.localeCompare(b.provider);
          break;
        case "region":
          comparison = a.region.localeCompare(b.region);
          break;
      }

      return sortConfig.direction === "asc" ? comparison : -comparison;
    });

    return result;
  }, [connections, filterConfig, sortConfig]);

  const uniqueProviders = useMemo(() => {
    const providers = new Set<S3Provider>();
    connections.forEach((conn) => {
      providers.add(conn.provider);
    });
    return Array.from(providers).sort();
  }, [connections]);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="relative">
            <div className="h-16 w-16 animate-spin rounded-full border-4 border-border border-t-foreground" />
            <Database className="absolute left-1/2 top-1/2 h-8 w-8 -translate-x-1/2 -translate-y-1/2 text-muted-foreground" />
          </div>
          <div className="flex flex-col items-center gap-1">
            <span className="text-sm font-medium">Loading connections</span>
            <span className="text-xs text-muted-foreground">Please wait...</span>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex max-w-md flex-col items-center gap-4 rounded-lg border border-destructive/20 bg-destructive/5 p-8 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10">
            <span className="text-2xl">⚠</span>
          </div>
          <div className="flex flex-col gap-1">
            <span className="font-medium text-destructive">Error Loading Connections</span>
            <span className="text-sm text-muted-foreground">{error}</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col" data-testid="connection-list">
      <div className="space-y-6 p-8">
        <div className="flex items-start justify-between">
          <div className="space-y-1">
            <h1 className="text-3xl font-bold tracking-tight">S3 Connections</h1>
            <p className="text-sm text-muted-foreground">
              Manage your S3-compatible storage connections
              {connections.length > 0 &&
                ` · ${connections.length} ${connections.length === 1 ? "connection" : "connections"}`}
            </p>
          </div>
          {onAddNew && (
            <Button
              onClick={onAddNew}
              size="lg"
              data-testid="add-connection-btn"
              className="shadow-sm"
            >
              <Plus className="mr-2 h-4 w-4" />
              Add Connection
            </Button>
          )}
        </div>

        <Separator />

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Search by name, endpoint, or region..."
              value={filterConfig.searchText}
              onChange={(e) =>
                setFilterConfig((prev) => ({
                  ...prev,
                  searchText: e.target.value,
                }))
              }
              className="h-11 pl-10 shadow-sm"
              aria-label="Search connections"
              data-testid="connection-search-input"
            />
          </div>

          <div className="flex items-center gap-2">
            {uniqueProviders.length > 1 && (
              <Select
                value={filterConfig.provider || "all"}
                onValueChange={(value) =>
                  setFilterConfig((prev) => ({
                    ...prev,
                    provider: value === "all" ? undefined : (value as S3Provider),
                  }))
                }
              >
                <SelectTrigger
                  className="h-11 w-[200px] shadow-sm"
                  data-testid="connection-provider-filter"
                >
                  <SelectValue placeholder="All providers" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All providers</SelectItem>
                  {uniqueProviders.map((provider) => (
                    <SelectItem key={provider} value={provider}>
                      {PROVIDER_LABELS[provider]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            <Select
              value={`${sortConfig.field}-${sortConfig.direction}`}
              onValueChange={(value: string) => {
                const [field, direction] = value.split("-") as [SortField, SortDirection];
                setSortConfig({ field, direction });
              }}
            >
              <SelectTrigger className="h-11 w-[180px] shadow-sm">
                <ArrowUpDown className="mr-2 h-4 w-4" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="name-asc">Name (A-Z)</SelectItem>
                <SelectItem value="name-desc">Name (Z-A)</SelectItem>
                <SelectItem value="provider-asc">Provider (A-Z)</SelectItem>
                <SelectItem value="provider-desc">Provider (Z-A)</SelectItem>
                <SelectItem value="region-asc">Region (A-Z)</SelectItem>
                <SelectItem value="region-desc">Region (Z-A)</SelectItem>
              </SelectContent>
            </Select>

            <div className="flex overflow-hidden rounded-lg border shadow-sm">
              <Button
                variant={viewMode === "list" ? "secondary" : "ghost"}
                size="sm"
                onClick={() => setViewMode("list")}
                aria-label="List view"
                title="List view"
                className="h-11 rounded-none border-r px-4"
              >
                <LayoutList className="h-4 w-4" />
              </Button>
              <Button
                variant={viewMode === "grid" ? "secondary" : "ghost"}
                size="sm"
                onClick={() => setViewMode("grid")}
                aria-label="Grid view"
                title="Grid view"
                className="h-11 rounded-none px-4"
              >
                <LayoutGrid className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-auto px-8 pb-8">
        {filteredAndSortedConnections.length === 0 ? (
          <div className="flex h-full min-h-[400px] items-center justify-center">
            <div className="flex max-w-md flex-col items-center gap-6 text-center">
              {filterConfig.searchText || filterConfig.provider ? (
                <>
                  <div className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-dashed border-muted-foreground/20">
                    <Search className="h-10 w-10 text-muted-foreground/40" />
                  </div>
                  <div className="space-y-2">
                    <p className="text-lg font-medium">No matches found</p>
                    <p className="text-sm text-muted-foreground">
                      Try adjusting your search or filter criteria
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex h-24 w-24 items-center justify-center rounded-full border-2 border-dashed border-muted-foreground/20 bg-muted/20">
                    <Database className="h-12 w-12 text-muted-foreground/40" />
                  </div>
                  <div className="space-y-2">
                    <p className="text-xl font-semibold">No connections yet</p>
                    <p className="text-sm text-muted-foreground">
                      Get started by adding your first S3 storage connection
                    </p>
                  </div>
                  {onAddNew && (
                    <Button
                      onClick={onAddNew}
                      size="lg"
                      data-testid="add-first-connection-btn"
                      className="mt-2"
                    >
                      <Plus className="mr-2 h-4 w-4" />
                      Add Your First Connection
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>
        ) : (
          <div
            className={
              viewMode === "grid"
                ? "grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4"
                : "flex flex-col gap-3"
            }
          >
            {filteredAndSortedConnections.map((connection, index) => (
              <div
                key={connection.id}
                className="animate-in fade-in slide-in-from-bottom-2"
                style={{
                  animationDelay: `${index * 50}ms`,
                  animationFillMode: "both",
                }}
              >
                <ConnectionItem
                  connection={connection}
                  viewMode={viewMode}
                  onAction={(action) => onConnectionAction?.(connection, action)}
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
