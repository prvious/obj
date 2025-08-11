import AppLayout from "../layouts/app-layout";
import FileGrid from "../components/file-grid";
import StatusBar from "../components/status-bar";

export default function Home() {
    return (
        <AppLayout>
            <div className="flex flex-col flex-1">
                <FileGrid />
            </div>
        </AppLayout>
    );
}
