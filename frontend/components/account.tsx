"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { Crown, LogOut, ShieldCheck } from "@/components/ui/sketch-icons";
import { apiGet, apiPost } from "@/lib/api";
import "./account.css";

export type Account = { id: string; name: string; email: string; is_admin: boolean };
const AccountContext = createContext<Account | null>(null);
export const useAccount = () => useContext(AccountContext);

export function Avatar({ account }: { account: Pick<Account, "name" | "is_admin"> }) {
  return <span className={`account-avatar ${account.is_admin ? "account-avatar-admin" : ""}`} aria-label={account.is_admin ? "管理员头像" : "用户头像"}>
    {account.name.slice(0, 1).toUpperCase()}{account.is_admin && <Crown size={14} className="avatar-crown" aria-hidden="true" />}
  </span>;
}

export function AccountGate({ children }: { children: React.ReactNode }) {
  const [account, setAccount] = useState<Account | null>(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [challenge, setChallenge] = useState<{ id: string; image: string } | null>(null);
  const [position, setPosition] = useState(0);
  useEffect(() => { apiGet<Account>("/api/account/me").then(setAccount).catch(() => setAccount(null)).finally(() => setLoading(false)); }, []);

  async function run(fn: () => Promise<void>) {
    setBusy(true); setNotice("");
    try { await fn(); } catch (error) { setNotice(error instanceof Error ? error.message : "操作失败，请重试"); } finally { setBusy(false); }
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    await run(async () => {
      if (mode === "register") {
        await apiPost("/api/account/register", { email, password, code });
        setMode("login"); setNotice("注册成功，请登录。");
      } else {
        const next = await apiPost<{ id: string; image: string }>("/api/account/challenge", {});
        setPosition(0); setChallenge(next);
      }
    });
  }
  async function verify() {
    if (!challenge) return;
    await run(async () => {
      try {
        const next = await apiPost<Account>("/api/account/login", { email, password, challenge_id: challenge.id, position });
        setAccount(next); setChallenge(null); setPassword("");
      } catch (error) {
        setChallenge(null);
        throw error;
      }
    });
  }
  if (loading) return <div className="account-loading">正在检查登录状态…</div>;
  if (!account) return <main className="auth-screen">
    <section className="auth-intro"><div className="auth-mark">F<span>✦</span></div><p className="auth-eyebrow">FORGEPILOT · AI WORKSPACE</p><h1>让每一次协作，<br />都有迹可循。</h1><p>连接项目、整理上下文，与团队一起推进每一个想法。</p><div className="auth-intro-line">项目知识 <span>·</span> 智能协作 <span>·</span> 开发者社区</div></section>
    <section className="auth-card"><p className="auth-eyebrow">WELCOME TO FORGEPILOT</p><h2>{mode === "login" ? "欢迎回来" : "创建账号"}</h2><p className="auth-hint">{mode === "login" ? "登录后继续你的工作" : "使用 QQ 邮箱加入 ForgePilot"}</p>
      <form onSubmit={submit} className="auth-form">
        <label>QQ 邮箱<input type="email" required autoComplete="username" placeholder="你的 QQ 邮箱" value={email} onChange={e => setEmail(e.target.value)} /></label>
        {mode === "register" && <label>邮箱验证码<div className="auth-code"><input required inputMode="numeric" maxLength={6} value={code} onChange={e => setCode(e.target.value)} placeholder="6 位验证码" /><button type="button" disabled={busy || !email} onClick={() => run(async () => { await apiPost("/api/account/email-code", { email }); setNotice("验证码已发送，请查收邮箱。"); })}>发送验证码</button></div></label>}
        <label>密码<input type="password" required minLength={mode === "register" ? 8 : 1} maxLength={128} autoComplete={mode === "register" ? "new-password" : "current-password"} value={password} onChange={e => setPassword(e.target.value)} placeholder={mode === "register" ? "至少 8 位" : "输入密码"} /></label>
        {notice && <p className="auth-notice" role="status">{notice}</p>}
        <button className="auth-primary" disabled={busy} type="submit">{busy ? "请稍候…" : mode === "login" ? "登录" : "注册"}</button>
      </form><p className="auth-switch">{mode === "login" ? "还没有账号？" : "已有账号？"} <button onClick={() => { setMode(mode === "login" ? "register" : "login"); setNotice(""); }}>{mode === "login" ? "注册账号" : "返回登录"}</button></p>
      <p className="auth-privacy">登录时会记录 IP 和估算地点供管理员查看；公开 IP 将用于地点查询。</p>
    </section>
    {challenge && <div className="slider-overlay" role="presentation"><div role="dialog" aria-modal="true" aria-labelledby="slider-title" className="slider-dialog"><button className="slider-close" aria-label="关闭验证" onClick={() => setChallenge(null)}>×</button><ShieldCheck size={24} /><h3 id="slider-title">完成安全验证</h3><p>拖动滑块，让下方方块对准图中的深色位置。</p><div className="slider-picture"><img alt="滑块验证图，请将下方方块对准深色方框" src={`data:image/svg+xml,${encodeURIComponent(challenge.image)}`} /><span style={{ left: `${position / 300 * 100}%` }} /></div><label className="slider-label">拖动或使用方向键调整位置<input type="range" min="0" max="260" value={position} onChange={e => setPosition(Number(e.target.value))} /></label><button className="auth-primary" disabled={busy} onClick={verify}>确认验证并登录</button></div></div>}
  </main>;
  return <AccountContext.Provider value={account}>{children}<div className="account-float"><Avatar account={account} /><span>{account.name}{account.is_admin && <strong>管理员</strong>}</span><button title="退出登录" aria-label="退出登录" onClick={() => run(async () => { await apiPost("/api/account/logout", {}); setAccount(null); })}><LogOut size={16} /></button></div></AccountContext.Provider>;
}
