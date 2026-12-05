import { clsx } from "clsx";
import { Sparkles, type LucideIcon } from "@/components/ui/sketch-icons";

export function Card({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <section className={clsx("app-card rounded-xl border border-line bg-white p-5", className)}>
      {children}
    </section>
  );
}

export function PageTitle({ title, description, eyebrow = "FORGEPILOT WORKSPACE", icon: Icon = Sparkles }: { title: string; description: string; eyebrow?: string; icon?: LucideIcon }) {
  return (
    <header className="app-page-heading">
      <span className="app-page-heading__icon"><Icon size={24} aria-hidden="true" /></span>
      <div><span className="app-page-heading__eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>
    </header>
  );
}

export function PrimaryButton({ children, className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={clsx(
        "app-primary inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60",
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function GhostButton({ children, className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={clsx(
        "app-ghost w-full rounded-md border border-line bg-white px-3 py-2 text-left text-sm text-slate-700 transition hover:border-teal-200 hover:bg-teal-50/70 hover:text-teal-900",
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}
