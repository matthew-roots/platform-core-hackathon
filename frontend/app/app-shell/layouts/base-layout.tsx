import { Outlet } from "react-router";
import { SidebarSectionDividersDemo } from "@/components/application/sidebar-nav/sidebar-nav";

export default function BaseLayout() {
  return (
    <div className="flex h-screen bg-background">
      <SidebarSectionDividersDemo />
      <main className="flex-1 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  );
}
