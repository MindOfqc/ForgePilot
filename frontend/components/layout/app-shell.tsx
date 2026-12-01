"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AccountGate, useAccount } from "@/components/account";

const navItems = [
  { href: "/", label: "Workspace" },
  { href: "/knowledge", label: "项目知识" },
  { href: "/rag", label: "RAG 工作室" },
  { href: "/repos", label: "Repos" },
  { href: "/action-drafts", label: "Drafts" },
  { href: "/workflow-runs", label: "Runs" },
  { href: "/workspaces", label: "Reports" },
  { href: "/code-graph", label: "Code Graph" },
  { href: "/evals", label: "Evals" },
  { href: "/community", label: "交流室" }
];

export function AppShell({ children }: { children: React.ReactNode }) {
  return <AccountGate><ShellContent>{children}</ShellContent></AccountGate>;
}

function ShellContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const account = useAccount();

  return (
    <>
      <header className="app-header">
        <Link href="/" className="app-brand">ForgePilot AI</Link>
        <nav className="app-navigation" aria-label="主导航">
          {[...navItems, ...(account?.is_admin ? [{ href: "/admin", label: "管理面板" }] : [])].map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname === href || (href !== "/" && pathname.startsWith(`${href}/`)) ? "page" : undefined}
            >
              {label}
            </Link>
          ))}
        </nav>
      </header>
      <main className={pathname === "/" ? "min-w-0" : "w-full p-3"}>{children}</main>
    </>
  );
}
