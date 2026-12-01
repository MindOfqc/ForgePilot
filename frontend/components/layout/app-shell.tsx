"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, ChartNoAxesCombined, ClipboardList, Database, FileText, FolderGit2, LayoutGrid, Network, Workflow, MessagesSquare, ShieldCheck } from "@/components/ui/sketch-icons";
import { AccountGate, useAccount } from "@/components/account";

const navItems = [
  { href: "/", label: "Workspace", icon: LayoutGrid },
  { href: "/community", label: "交流室", icon: MessagesSquare },
  { href: "/knowledge", label: "项目知识", icon: BookOpen },
  { href: "/rag", label: "RAG 工作室", icon: Database },
  { href: "/repos", label: "Repos", icon: FolderGit2 },
  { href: "/action-drafts", label: "Drafts", icon: ClipboardList },
  { href: "/workflow-runs", label: "Runs", icon: Workflow },
  { href: "/workspaces", label: "Reports", icon: FileText },
  { href: "/code-graph", label: "Code Graph", icon: Network },
  { href: "/evals", label: "Evals", icon: ChartNoAxesCombined }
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
          {[...navItems, ...(account?.is_admin ? [{ href: "/admin", label: "管理面板", icon: ShieldCheck }] : [])].map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname === href || (href !== "/" && pathname.startsWith(`${href}/`)) ? "page" : undefined}
            >
              <Icon size={21} aria-hidden="true" />
              <span>{label}</span>
            </Link>
          ))}
        </nav>
      </header>
      <main className={pathname === "/" ? "min-w-0" : "w-full p-3"}>{children}</main>
    </>
  );
}
