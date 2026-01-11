import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ConnectionManager } from "@/components/connection-manager";
import type { S3ConnectionSanitized } from "@/types/connection";
import { getConnections } from "@/lib/route-guards";

export const Route = createFileRoute("/")({
  component: ConnectionsPage,
});

function ConnectionsPage() {
  const navigate = useNavigate();
  const [connections, setConnections] = useState<S3ConnectionSanitized[]>(getConnections);

  const handleConnectionsChange = (newConnections: S3ConnectionSanitized[]) => {
    setConnections(newConnections);
  };

  const handleConnect = (connection: S3ConnectionSanitized) => {
    navigate({
      to: "/$connectionId/buckets",
      params: { connectionId: connection.id },
    });
  };

  return (
    <main className="flex flex-1 flex-col p-4 overflow-auto">
      <ConnectionManager
        connections={connections}
        onConnectionsChange={handleConnectionsChange}
        onConnect={handleConnect}
      />
    </main>
  );
}
