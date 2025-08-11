import { AppSidebar } from "../components/app-sidebar";
import Sidebar from "../components/sidebar";
import StatusBar from "../components/status-bar";
import { SidebarProvider, SidebarTrigger } from "../components/ui/sidebar";

interface LayoutProps {
    children: React.ReactNode;
}

export default function AppLayout({ children }: LayoutProps) {
    return (
        <SidebarProvider>
            <AppSidebar />
            <main>
                <SidebarTrigger />
                {children}
            </main>
        </SidebarProvider>
    );
}
