"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAccount } from "@/components/account";
import { ChartNoAxesCombined, Clock3, LogIn, MapPin, RefreshCw, Search, ShieldCheck, UserRound, Users, type LucideIcon } from "@/components/ui/sketch-icons";
import { apiGet } from "@/lib/api";
import "./admin.css";

type LoginEvent = { email: string; ip: string | null; location: string | null; created_at: string };
type Stats = { users: number; logins: number; active_users: number; events: LoginEvent[] };

function dayKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function StatCard({ icon: Icon, label, value, note, tone }: { icon: LucideIcon; label: string; value: number; note: string; tone: string }) {
  return <div className="admin-stat"><span className={`admin-stat__icon ${tone}`}><Icon size={25} aria-hidden="true" /></span><div><strong>{value.toLocaleString("zh-CN")}</strong><span>{label}</span><small>{note}</small></div></div>;
}

export default function AdminPage() {
  const account = useAccount();
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try { setStats(await apiGet<Stats>("/api/account/admin/stats")); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "暂时无法读取管理数据"); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { if (account?.is_admin) void refresh(); }, [account?.is_admin, refresh]);

  const trend = useMemo(() => {
    const today = new Date();
    const days = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (6 - index));
      return { key: dayKey(date), label: `${date.getMonth() + 1}/${date.getDate()}`, count: 0 };
    });
    const counts = new Map(days.map((day) => [day.key, day]));
    for (const event of stats?.events ?? []) {
      const date = new Date(event.created_at);
      if (!Number.isNaN(date.getTime())) {
        const day = counts.get(dayKey(date));
        if (day) day.count += 1;
      }
    }
    return days;
  }, [stats]);

  const locations = useMemo(() => {
    const counts = new Map<string, number>();
    for (const event of stats?.events ?? []) {
      const location = event.location?.trim() || "未知";
      counts.set(location, (counts.get(location) || 0) + 1);
    }
    return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [stats]);
  const filtered = (stats?.events ?? []).filter((event) => `${event.email} ${event.ip || ""} ${event.location || ""}`.toLowerCase().includes(query.trim().toLowerCase()));
  const maxDay = Math.max(1, ...trend.map((day) => day.count));
  const maxLocation = Math.max(1, ...locations.map(([, count]) => count));

  if (!account?.is_admin) return <div className="admin-denied app-panel">仅管理员可查看此页面。</div>;

  return <div className="admin-page">
    <header className="admin-heading">
      <div className="admin-heading__title"><span className="admin-heading__icon"><ChartNoAxesCombined size={27} aria-hidden="true" /></span><div><span>FORGEPILOT ADMIN</span><h1>管理面板</h1><p>查看账号活跃情况与最近登录记录</p></div></div>
      <button type="button" className="admin-refresh" onClick={() => void refresh()} disabled={loading}><RefreshCw size={18} aria-hidden="true" />{loading ? "刷新中…" : "刷新数据"}</button>
    </header>

    {error && <div className="admin-error" role="alert">{error} <button type="button" onClick={() => void refresh()}>重试</button></div>}
    {!stats ? <div className="admin-loading app-panel" role="status">{loading ? "正在汇总账号数据…" : "暂无可显示的数据"}</div> : <>
      <section className="admin-stats" aria-label="账号统计">
        <StatCard icon={Users} label="注册用户" value={stats.users} note="已注册的账号总数" tone="is-coral" />
        <StatCard icon={LogIn} label="累计登录" value={stats.logins} note="已记录的登录次数" tone="is-mint" />
        <StatCard icon={UserRound} label="近 7 天活跃用户" value={stats.active_users} note="近 7 天有登录记录" tone="is-yellow" />
        <StatCard icon={Clock3} label="最近登录记录" value={stats.events.length} note="最多展示最近 100 条" tone="is-blue" />
      </section>

      <div className="admin-insights">
        <section className="admin-panel admin-trend">
          <div className="admin-panel__heading"><div><h2>近 7 天登录</h2><span>LOGIN ACTIVITY</span></div><small>按最近 100 条记录统计</small></div>
          <div className="admin-chart" role="img" aria-label={`近七天登录记录：${trend.map((day) => `${day.label} ${day.count}次`).join("，")}`}>
            {trend.map((day) => <div className="admin-chart__column" key={day.key}><strong>{day.count}</strong><span className="admin-chart__track"><span className="admin-chart__bar" style={{ height: `${day.count / maxDay * 100}%` }} /></span><small>{day.label}</small></div>)}
          </div>
          <p className="admin-panel__footnote">仅统计已展示的最近登录记录，超过 100 条时数据可能不完整。</p>
        </section>
        <section className="admin-panel admin-locations">
          <div className="admin-panel__heading"><div><h2>登录地点分布</h2><span>LOCATIONS</span></div><small>按最近 100 条记录统计</small><MapPin size={24} aria-hidden="true" /></div>
          {locations.length ? <div className="admin-location-list">{locations.map(([location, count]) => <div className="admin-location" key={location}><div><span title={location}>{location}</span><strong>{count}</strong></div><span className="admin-location__track"><span style={{ width: `${count / maxLocation * 100}%` }} /></span></div>)}</div> : <div className="admin-empty">暂无登录地点记录</div>}
          <p className="admin-panel__footnote">地点由 IP 估算，可能存在偏差。</p>
        </section>
      </div>

      <section className="admin-panel admin-records">
        <div className="admin-panel__heading admin-records__header"><div><h2>最近登录记录</h2><span>RECENT ACTIVITY · {filtered.length} 条</span></div><label className="admin-search"><Search size={18} aria-hidden="true" /><span className="sr-only">搜索登录记录</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索邮箱、IP 或地点" /></label></div>
        <div className="admin-table-wrap"><table><thead><tr><th>用户</th><th>登录时间</th><th>IP 地址</th><th>估算地点</th></tr></thead><tbody>{filtered.map((event, index) => <tr key={`${event.email}-${event.created_at}-${index}`}><td><span className="admin-record-user"><span aria-hidden="true">{(Array.from(event.email)[0] || "?").toUpperCase()}</span>{event.email}</span></td><td>{Number.isNaN(Date.parse(event.created_at)) ? "未知" : new Date(event.created_at).toLocaleString("zh-CN")}</td><td>{event.ip || "未知"}</td><td><span className="admin-location-badge">{event.location || "未知"}</span></td></tr>)}</tbody></table></div>
        {!filtered.length && <div className="admin-empty">{query ? "没有找到匹配的登录记录" : "暂无登录记录"}</div>}
        <div className="admin-records__note"><ShieldCheck size={18} aria-hidden="true" />仅管理员可查看登录记录；时间和地点以现有数据为准。</div>
      </section>
    </>}
  </div>;
}
