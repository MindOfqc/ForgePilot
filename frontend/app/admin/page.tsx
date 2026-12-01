"use client";

import { useEffect, useState } from "react";
import { useAccount } from "@/components/account";
import { apiGet } from "@/lib/api";
import "../community.css";

type Stats = { users: number; logins: number; active_users: number; events: { email: string; ip: string | null; location: string | null; created_at: string }[] };
export default function AdminPage() {
  const account = useAccount();
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { if (account?.is_admin) apiGet<Stats>("/api/account/admin/stats").then(setStats).catch(e => setError(e.message)); }, [account]);
  if (!account?.is_admin) return <div className="community-page">仅管理员可查看此页面。</div>;
  return <div className="community-page"><div className="community-heading"><div><p>FORGEPILOT ADMIN</p><h1>管理面板</h1><span>查看账号活跃情况与最近登录记录</span></div></div>
    {error ? <p role="alert">{error}</p> : !stats ? <p>正在加载…</p> : <><div className="stats-grid"><div><span>注册用户</span><strong>{stats.users}</strong></div><div><span>累计登录</span><strong>{stats.logins}</strong></div><div><span>近 7 天活跃用户</span><strong>{stats.active_users}</strong></div></div><section className="login-table"><h2>最近登录记录</h2><p>地点由 IP 估算，可能存在偏差；显示最近 100 条。</p><div className="table-scroll"><table><thead><tr><th>用户</th><th>登录时间</th><th>IP 地址</th><th>估算地点</th></tr></thead><tbody>{stats.events.map((event, index) => <tr key={`${event.email}-${event.created_at}-${index}`}><td>{event.email}</td><td>{new Date(event.created_at).toLocaleString("zh-CN")}</td><td>{event.ip || "未知"}</td><td>{event.location || "未知"}</td></tr>)}</tbody></table>{!stats.events.length && <p>暂无登录记录</p>}</div></section></>}
  </div>;
}
