import { createFileRoute, redirect } from "@tanstack/react-router";
import { validateConnection } from "@/lib/route-guards";
import { FolderOpen, File, Upload, FolderPlus } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/(app)/$connectionId/buckets/$bucketName")({
  beforeLoad: ({ params }) => {
    const connection = validateConnection(params.connectionId);
    if (!connection) {
      // Connection not found - redirect to connections page
      throw redirect({
        to: "/",
      });
    }
    return { connection };
  },
  component: BucketViewPage,
});

function BucketViewPage() {
  const { connectionId, bucketName } = Route.useParams();
  const { connection } = Route.useRouteContext();

  // Dummy data for placeholder
  const dummyObjects = [
    { name: "documents/", type: "folder", size: "-", modified: "2024-01-15" },
    { name: "images/", type: "folder", size: "-", modified: "2024-01-14" },
    {
      name: "report.pdf",
      type: "file",
      size: "2.4 MB",
      modified: "2024-01-16",
    },
    { name: "data.csv", type: "file", size: "856 KB", modified: "2024-01-15" },
    {
      name: "presentation.pptx",
      type: "file",
      size: "5.2 MB",
      modified: "2024-01-13",
    },
  ];

  return (
    <div className="space-y-4" data-testid="bucket-view-page">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">{bucketName}</h2>
          <p className="text-sm text-muted-foreground">
            Connection: {connection.name} • {connectionId}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm">
            <Upload className="size-4 mr-2" />
            Upload
          </Button>
          <Button variant="outline" size="sm">
            <FolderPlus className="size-4 mr-2" />
            Create Folder
          </Button>
        </div>
      </div>

      {/* Object List (Placeholder) */}
      <div className="border rounded-lg overflow-hidden">
        <table className="w-full">
          <thead className="bg-muted">
            <tr className="border-b">
              <th className="p-3 text-left font-medium">Name</th>
              <th className="p-3 text-left font-medium">Size</th>
              <th className="p-3 text-left font-medium">Modified</th>
            </tr>
          </thead>
          <tbody>
            {dummyObjects.map((obj) => (
              <tr
                key={obj.name}
                className="border-b hover:bg-muted/50 cursor-pointer transition-colors"
              >
                <td className="p-3">
                  <div className="flex items-center gap-2">
                    {obj.type === "folder" ? (
                      <FolderOpen className="size-4 text-blue-500" />
                    ) : (
                      <File className="size-4 text-gray-500" />
                    )}
                    <span>{obj.name}</span>
                  </div>
                </td>
                <td className="p-3 text-muted-foreground">{obj.size}</td>
                <td className="p-3 text-muted-foreground">{obj.modified}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Placeholder Notice */}
      <div className="flex items-center justify-center p-8 border rounded-lg bg-muted/30">
        <p className="text-sm text-muted-foreground italic text-center">
          <strong>Note:</strong> This is placeholder data with dummy objects.
          <br />
          Object listing functionality will be implemented in a future update.
        </p>
      </div>
    </div>
  );
}
