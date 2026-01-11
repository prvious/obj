import type { S3ConnectionSanitized, S3Provider } from "../../types/connection";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Cloud,
  Trash2,
  Pencil,
  Server,
  MapPin,
  Link as LinkIcon,
  Flame,
  Database,
  ArrowRight,
} from "lucide-react";
import { Separator } from "@/components/ui/separator";

export type ConnectionAction = "edit" | "delete" | "connect";

interface ConnectionItemProps {
  connection: S3ConnectionSanitized;
  viewMode: "list" | "grid";
  onAction?: (action: ConnectionAction) => void;
}

const PROVIDER_ICONS: Record<S3Provider, React.ElementType> = {
  AWS_S3: Cloud,
  MINIO: Database,
  WASABI: Server,
  DIGITALOCEAN_SPACES: Cloud,
  BACKBLAZE: Flame,
  CUSTOM: Server,
};

const PROVIDER_LABELS: Record<S3Provider, string> = {
  AWS_S3: "Amazon S3",
  MINIO: "MinIO",
  WASABI: "Wasabi",
  DIGITALOCEAN_SPACES: "DigitalOcean Spaces",
  BACKBLAZE: "Backblaze B2",
  CUSTOM: "Custom S3",
};

export function ConnectionItem({ connection, onAction }: ConnectionItemProps) {
  const ProviderIcon = PROVIDER_ICONS[connection.provider];
  const providerLabel = PROVIDER_LABELS[connection.provider];

  return (
    <Card
      className="group relative overflow-hidden transition-all duration-200 hover:shadow-lg hover:shadow-black/5 dark:hover:shadow-black/20"
      data-testid="connection-item"
    >
      <div className="absolute left-0 top-0 h-full w-1 bg-gradient-to-b from-foreground/80 to-foreground/20 opacity-0 transition-opacity duration-200 group-hover:opacity-100" />

      <CardContent className="p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 flex-1 gap-4">
            <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl border-2 bg-muted/50 transition-all duration-200 group-hover:scale-110 group-hover:border-foreground/20 group-hover:bg-background">
              <ProviderIcon className="h-6 w-6 text-foreground/70" />
            </div>

            <div className="min-w-0 flex-1 space-y-3">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <h3 className="truncate text-lg font-semibold tracking-tight">
                    {connection.name}
                  </h3>
                </div>
                <Badge variant="outline" className="font-normal">
                  {providerLabel}
                </Badge>
              </div>

              <div className="space-y-1.5 text-sm">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <MapPin className="h-3.5 w-3.5 flex-shrink-0" />
                  <span className="truncate">{connection.region}</span>
                </div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <LinkIcon className="h-3.5 w-3.5 flex-shrink-0" />
                  <span className="truncate font-mono text-xs" title={connection.endpoint}>
                    {connection.endpoint}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-shrink-0 items-start gap-1.5">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onAction?.("edit")}
              title="Edit connection"
              aria-label={`Edit ${connection.name}`}
              data-testid="connection-edit-btn"
              className="h-9 w-9 opacity-0 transition-opacity group-hover:opacity-100"
            >
              <Pencil className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onAction?.("delete")}
              title="Delete connection"
              aria-label={`Delete ${connection.name}`}
              data-testid="connection-delete-btn"
              className="h-9 w-9 opacity-0 transition-opacity group-hover:opacity-100"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <Separator className="my-4" />

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <div className="h-2 w-2 rounded-full bg-green-500" />
            <span>Ready to connect</span>
          </div>

          <Button
            variant="default"
            size="sm"
            onClick={() => onAction?.("connect")}
            className="group/btn shadow-sm transition-all hover:shadow-md"
            title="Connect"
            aria-label={`Connect to ${connection.name}`}
            data-testid="connection-connect-btn"
          >
            <Server className="mr-2 h-4 w-4" />
            Connect
            <ArrowRight className="ml-1 h-3.5 w-3.5 transition-transform group-hover/btn:translate-x-0.5" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
