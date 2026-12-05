"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { BookOpen, ChartNoAxesCombined, ClipboardList, Database, FileText, FolderGit2, LayoutGrid, Network, Workflow, MessagesSquare, ShieldCheck } from "@/components/ui/sketch-icons";
import { ForgeMark } from "./forge-mark";
import { AccountGate, useAccount } from "@/components/account";

const navItems = [
  { href: "/", label: "工作台", icon: LayoutGrid },
  { href: "/community", label: "交流室", icon: MessagesSquare },
  { href: "/knowledge", label: "项目知识", icon: BookOpen },
  { href: "/rag", label: "RAG 工作室", icon: Database },
  { href: "/repos", label: "仓库", icon: FolderGit2 },
  { href: "/action-drafts", label: "草稿", icon: ClipboardList },
  { href: "/workflow-runs", label: "运行", icon: Workflow },
  { href: "/workspaces", label: "报告", icon: FileText },
  { href: "/code-graph", label: "代码图谱", icon: Network },
  { href: "/evals", label: "评估", icon: ChartNoAxesCombined }
];

export function AppShell({ children }: { children: React.ReactNode }) {
  return <AccountGate><ShellContent>{children}</ShellContent></AccountGate>;
}

function ShellContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const account = useAccount();
  const navigationRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const navigation = navigationRef.current;
    const activeLink = navigation?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!navigation || !activeLink) return;

    const keepActiveVisible = () => {
      const navigationBounds = navigation.getBoundingClientRect();
      const linkBounds = activeLink.getBoundingClientRect();
      const inset = 4;
      if (linkBounds.left < navigationBounds.left + inset) {
        navigation.scrollLeft += linkBounds.left - navigationBounds.left - inset;
      } else if (linkBounds.right > navigationBounds.right - inset) {
        navigation.scrollLeft += linkBounds.right - navigationBounds.right + inset;
      }
    };

    keepActiveVisible();
    const observer = new ResizeObserver(keepActiveVisible);
    observer.observe(navigation);
    const frame = requestAnimationFrame(keepActiveVisible);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [pathname, account?.is_admin]);

  return (
    <>
      <header className="app-header">
        <Link href="/" className="app-brand">
          <ForgeMark />
          <span>ForgePilot <span className="app-brand-ai">AI</span></span>
        </Link>
        <nav ref={navigationRef} className="app-navigation" aria-label="主导航">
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
      <main className={pathname === "/" ? "min-w-0" : "app-subpage"}>{children}</main>
    </>
  );
}
