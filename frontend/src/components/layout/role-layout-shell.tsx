"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/auth-provider";
import type { NavItemConfig, UserProfile, UserRole } from "@/types/navigation";
import { AppSidebar } from "./app-sidebar";
import { AppHeader } from "./app-header";
import { MobileSidebar } from "./mobile-sidebar";

interface RoleLayoutShellProps {
  items: NavItemConfig[];
  role: UserRole;
  children: ReactNode;
  mainClassName?: string;
}

export function RoleLayoutShell({
  items,
  role,
  children,
  mainClassName,
}: RoleLayoutShellProps) {
  const router = useRouter();
  const { user: authUser, isLoading: isAuthLoading, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  useEffect(() => {
    if (isAuthLoading) return;

    if (!authUser) {
      router.replace("/login?reason=unauthorized");
      return;
    }

    const expectedRole = authUser.role === "ADMIN" ? "admin" : "evaluator";
    if (expectedRole !== role) {
      router.replace(
        authUser.role === "ADMIN"
          ? "/admin/scholarship-rounds"
          : "/evaluator/rounds",
      );
    }
  }, [isAuthLoading, authUser, role, router]);

  const activeUser: UserProfile = authUser
    ? {
        id: String(authUser.id),
        name: authUser.name,
        email: authUser.email,
        role: authUser.role === "ADMIN" ? "admin" : "evaluator",
      }
    : {
        id: "",
        name: "",
        email: "",
        role,
      };

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50/60 text-slate-800">
      {/* Desktop & Tablet Sidebar (Persistent - Toggleable between 260px and 68px) */}
      <AppSidebar
        items={items}
        role={activeUser.role}
        user={activeUser}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
        onLogout={() => void logout()}
        className="hidden md:flex"
      />

      {/* Mobile Drawer (< 768px) */}
      <MobileSidebar
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        items={items}
        role={activeUser.role}
        user={activeUser}
        onLogout={() => void logout()}
      />

      {/* Main Content Area */}
      <div className="flex flex-col flex-1 min-w-0 h-full overflow-hidden">
        {/* Top Header */}
        <AppHeader
          user={activeUser}
          onMenuToggle={() => setMobileMenuOpen(true)}
        />

        {/* Dynamic Route Content */}
        <main
          className={`flex-1 min-h-0 overflow-y-auto bg-slate-50/50 flex flex-col ${
            mainClassName ?? "p-3 sm:p-4 lg:p-6"
          }`}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
