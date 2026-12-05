"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ArrowRight, BookOpen, GitPullRequest, LogOut, MessagesSquare, ShieldCheck, Sparkles } from "@/components/ui/sketch-icons";
import { Avatar } from "@/components/avatar";
import { ProfileEditor } from "@/components/profile-editor";
import { ForgeMark } from "@/components/layout/forge-mark";
import { apiGet, apiPost } from "@/lib/api";
import "./account.css";

export { Avatar } from "@/components/avatar";
export type Account = { id: string; name: string; email: string; is_admin: boolean; bio: string; avatar_url: string | null };
const AccountContext = createContext<Account | null>(null);
export const useAccount = () => useContext(AccountContext);

export function AccountGate({ children }: { children: React.ReactNode }) {
  const [account, setAccount] = useState<Account | null>(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [notice, setNotice] = useState("");
  const [noticeType, setNoticeType] = useState<"error" | "success">("error");
  const [busy, setBusy] = useState(false);
  const [challenge, setChallenge] = useState<{ id: string; image: string; piece: string } | null>(null);
  const [position, setPosition] = useState(0);
  const [sliderNotice, setSliderNotice] = useState("");
  const sliderDialog = useRef<HTMLDialogElement>(null);
  const sliderInput = useRef<HTMLInputElement>(null);
  const sliderPointerStart = useRef<number | null>(null);
  const sliderWasOpen = useRef(false);
  const loginSubmit = useRef<HTMLButtonElement>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileNotice, setProfileNotice] = useState("");
  const profileTrigger = useRef<HTMLButtonElement>(null);
  useEffect(() => { apiGet<Account>("/api/account/me").then(setAccount).catch(() => setAccount(null)).finally(() => setLoading(false)); }, []);
  useEffect(() => {
    if (!profileNotice) return;
    const timer = window.setTimeout(() => setProfileNotice(""), 4000);
    return () => window.clearTimeout(timer);
  }, [profileNotice]);
  useEffect(() => {
    const dialog = sliderDialog.current;
    if (!dialog) return;
    if (challenge) {
      if (!dialog.open) {
        dialog.showModal();
        sliderWasOpen.current = true;
      }
      window.requestAnimationFrame(() => sliderInput.current?.focus());
    } else if (sliderWasOpen.current) {
      if (dialog.open) dialog.close();
      if (!busy) {
        sliderWasOpen.current = false;
        window.requestAnimationFrame(() => loginSubmit.current?.focus());
      }
    }
  }, [challenge, busy]);

  function closeProfile() {
    setProfileOpen(false);
    window.requestAnimationFrame(() => profileTrigger.current?.focus());
  }

  async function run(fn: () => Promise<void>) {
    setBusy(true); setNotice(""); setNoticeType("error");
    try { await fn(); } catch (error) { setNoticeType("error"); setNotice(error instanceof Error ? error.message : "操作失败，请重试"); } finally { setBusy(false); }
  }
  async function issueChallenge() {
    const next = await apiPost<{ id: string; image: string; piece: string }>("/api/account/challenge", {});
    setPosition(0);
    setSliderNotice("");
    setChallenge(next);
  }
  async function refreshChallenge() {
    if (busy) return;
    setBusy(true);
    setSliderNotice("");
    try {
      await issueChallenge();
      setSliderNotice("图案已更新。");
    } catch {
      setSliderNotice("暂时无法换图，请稍后重试。");
    } finally {
      setBusy(false);
    }
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    await run(async () => {
      if (mode === "register") {
        await apiPost("/api/account/register", { email, password, code });
        setMode("login"); setNoticeType("success"); setNotice("注册成功，请登录。");
      } else {
        await issueChallenge();
      }
    });
  }
  async function verify(positionToVerify = position) {
    if (!challenge || busy) return;
    setBusy(true);
    setNotice("");
    setSliderNotice("");
    try {
      const next = await apiPost<Account>("/api/account/login", { email, password, challenge_id: challenge.id, position: positionToVerify });
      setAccount(next); setChallenge(null); setPassword("");
    } catch (error) {
      const message = error instanceof Error ? error.message : "验证未完成，请重试。";
      if (message === "账号或密码错误" || message === "操作过于频繁，请稍后重试" || message.startsWith("登录失败次数较多")) {
        setChallenge(null);
        setNoticeType("error");
        setNotice(message);
      } else {
        try {
          await issueChallenge();
          setSliderNotice("位置没有对准，已换一张图案，请再试一次。");
        } catch {
          setSliderNotice("验证未完成，图案暂时无法更新。请点“换一张”重试。");
        }
      }
    } finally {
      setBusy(false);
    }
  }
  if (loading) return <div className="account-loading">正在检查登录状态…</div>;
  if (!account) return <main className="auth-screen">
    <header className="auth-header">
      <div className="auth-brand"><ForgeMark className="auth-mark" /><span>ForgePilot <span>AI</span></span></div>
      <span className="auth-header-note">你的研发协作工作台</span>
    </header>
    <div className="auth-layout">
      <section className="auth-intro" aria-labelledby="auth-intro-title">
        <span className="auth-kicker"><Sparkles size={17} aria-hidden="true" /> FORGEPILOT WORKSPACE</span>
        <h1 id="auth-intro-title">让每一次协作，<br /><span>都有迹可循。</span></h1>
        <p className="auth-intro-copy">连接项目与知识，和团队一起推进每一个想法。</p>
        <div className="auth-illustration">
          <div className="auth-illustration-copy"><span>YOUR AI WORKMATE</span><strong>你的研发搭档<br />随时准备就绪</strong><p>把复杂的协作，变得简单一点。</p></div>
          <Image src="/workspace/assistant-sticker.webp" alt="" aria-hidden="true" width={230} height={184} className="auth-sticker" />
        </div>
        <div className="auth-feature-list" aria-label="工作台功能">
          <span><BookOpen size={20} aria-hidden="true" />项目知识</span>
          <span><GitPullRequest size={20} aria-hidden="true" />智能协作</span>
          <span><MessagesSquare size={20} aria-hidden="true" />开发者社区</span>
        </div>
      </section>
      <section className="auth-card" aria-labelledby="auth-card-title">
        <span className="auth-card-icon"><Sparkles size={25} aria-hidden="true" /></span>
        <p className="auth-eyebrow">WELCOME TO FORGEPILOT</p>
        <h2 id="auth-card-title">{mode === "login" ? "欢迎回来" : "创建账号"}</h2>
        <p className="auth-hint">{mode === "login" ? "登录后继续你的工作" : "使用 QQ 邮箱加入 ForgePilot"}</p>
        <form onSubmit={submit} className="auth-form">
          <label>QQ 邮箱<input type="email" required autoComplete="username" placeholder="你的 QQ 邮箱" value={email} onChange={e => setEmail(e.target.value)} /></label>
          {mode === "register" && <label>邮箱验证码<div className="auth-code"><input required inputMode="numeric" maxLength={6} autoComplete="one-time-code" value={code} onChange={e => setCode(e.target.value)} placeholder="6 位验证码" /><button type="button" disabled={busy || !email} onClick={() => run(async () => { await apiPost("/api/account/email-code", { email }); setNoticeType("success"); setNotice("验证码已发送，请查收邮箱。"); })}>发送验证码</button></div></label>}
          <label>密码<input type="password" required minLength={mode === "register" ? 8 : 1} maxLength={128} autoComplete={mode === "register" ? "new-password" : "current-password"} value={password} onChange={e => setPassword(e.target.value)} placeholder={mode === "register" ? "至少 8 位" : "输入密码"} /></label>
          {notice && <p className={`auth-notice${noticeType === "success" ? " auth-notice-success" : ""}`} role={noticeType === "success" ? "status" : "alert"}>{notice}</p>}
          <button ref={loginSubmit} className="auth-primary" disabled={busy} type="submit"><span>{busy ? "请稍候…" : mode === "login" ? "登录工作台" : "创建账号"}</span><ArrowRight size={21} aria-hidden="true" /></button>
        </form>
        <p className="auth-switch">{mode === "login" ? "还没有账号？" : "已有账号？"} <button type="button" onClick={() => { setMode(mode === "login" ? "register" : "login"); setNotice(""); }}>{mode === "login" ? "注册账号" : "返回登录"}</button></p>
        <p className="auth-privacy"><ShieldCheck size={19} aria-hidden="true" /><span>登录时会记录 IP 和估算地点供管理员查看；公开 IP 将用于地点查询。</span></p>
      </section>
    </div>
    <dialog
      ref={sliderDialog}
      className="slider-dialog"
      aria-labelledby="slider-title"
      aria-describedby="slider-description"
      onCancel={event => { event.preventDefault(); if (!busy) setChallenge(null); }}
      onClick={event => { if (event.target === event.currentTarget && !busy) setChallenge(null); }}
    >
      {challenge && <>
        <div className="slider-heading">
          <div className="slider-title"><ShieldCheck size={25} aria-hidden="true" /><h3 id="slider-title">完成安全验证</h3></div>
          <div className="slider-heading-actions">
            <button className="slider-refresh" type="button" disabled={busy} onClick={refreshChallenge}>换一张</button>
            <button className="slider-close" type="button" aria-label="关闭验证" disabled={busy} onClick={() => setChallenge(null)}>×</button>
          </div>
        </div>
        <p id="slider-description">拖动拼图块填入上方缺口，松开后自动验证；键盘用户可微调后按确认。</p>
        <div className="slider-picture">
          <Image alt="滑块验证图，请将拼图块对准缺口" width={360} height={144} unoptimized src={challenge.image} />
          <Image className="slider-piece" alt="" aria-hidden="true" width={46} height={46} unoptimized src={challenge.piece} style={{ left: `${position / 360 * 100}%` }} />
        </div>
        <label className="slider-label">
          <span>拖动下方滑块</span>
          <input
            ref={sliderInput}
            type="range"
            min="0"
            max="314"
            value={position}
            disabled={busy}
            aria-label="滑块位置"
            aria-valuetext={`${Math.round(position / 314 * 100)}%`}
            onChange={event => setPosition(Number(event.target.value))}
            onPointerDown={event => { sliderPointerStart.current = Number(event.currentTarget.value); }}
            onPointerUp={event => {
              const start = sliderPointerStart.current;
              sliderPointerStart.current = null;
              if (start !== null && Number(event.currentTarget.value) !== start) void verify(Number(event.currentTarget.value));
            }}
            onPointerCancel={() => { sliderPointerStart.current = null; }}
          />
        </label>
        {sliderNotice && <p className="slider-feedback" role="status" aria-live="polite">{sliderNotice}</p>}
        <button className="auth-primary" type="button" disabled={busy} onClick={() => void verify()}>{busy ? "正在验证…" : "确认并登录"}</button>
      </>}
    </dialog>
  </main>;
  return <AccountContext.Provider value={account}>
    {children}
    {notice && <p className="account-logout-notice" role="alert">{notice}</p>}
    {profileNotice && <p className="account-profile-notice" role="status">{profileNotice}</p>}
    <div className="account-float" aria-busy={busy}>
      <button ref={profileTrigger} className="account-profile-trigger" type="button" aria-label="编辑个人资料" onClick={() => { setProfileNotice(""); setProfileOpen(true); }}>
        <Avatar account={account} /><span>{account.name}{account.is_admin && <strong>管理员</strong>}</span>
      </button>
      <button className="account-logout" type="button" title="退出登录" aria-label="退出登录" disabled={busy} onClick={() => run(async () => { await apiPost("/api/account/logout", {}); setAccount(null); })}><LogOut size={16} aria-hidden="true" /></button>
    </div>
    {profileOpen && <ProfileEditor account={account} onClose={closeProfile} onSaved={(updated) => { setAccount(updated); setProfileNotice("个人资料已保存"); closeProfile(); }} />}
  </AccountContext.Provider>;
}
