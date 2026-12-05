"use client";

import { useEffect, useRef, useState } from "react";
import { MessageCircle, Send } from "@/components/ui/sketch-icons";
import { Avatar, useAccount } from "@/components/account";
import { API_BASE_URL, apiGet } from "@/lib/api";
import "../community.css";

type Message = { id: string; account_id: string; name: string; avatar_url: string | null; is_admin: boolean; content: string; kind: string; created_at: string };
type ProfileUpdate = { type: "profile_updated"; account_id: string; name: string; avatar_url: string | null };

function formatMessageTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(date);
}

export default function CommunityPage() {
  const account = useAccount();
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [kind, setKind] = useState("chat");
  const [status, setStatus] = useState("连接中");
  const socket = useRef<WebSocket | null>(null);
  const messagesContainer = useRef<HTMLDivElement>(null);
  const profileUpdates = useRef(new Map<string, ProfileUpdate>());

  useEffect(() => {
    let disposed = false;
    let reconnect: ReturnType<typeof setTimeout>;
    let ws: WebSocket;

    const connect = () => {
      ws = new WebSocket(`${API_BASE_URL.replace(/^http/, "ws")}/api/account/room/ws`);
      socket.current = ws;
      ws.onopen = () => {
        if (disposed) return;
        setStatus("已连接");
        profileUpdates.current.clear();
        apiGet<Message[]>("/api/account/room/messages").then((history) => {
          if (disposed) return;
          setMessages((current) => {
            const items = new Map([...current, ...history].map((item) => {
              const profile = profileUpdates.current.get(item.account_id);
              return [item.id, profile ? { ...item, name: profile.name, avatar_url: profile.avatar_url } : item];
            }));
            return [...items.values()].sort((a, b) => a.created_at.localeCompare(b.created_at));
          });
        }).catch(() => {
          if (!disposed) setStatus("消息加载失败");
        });
      };
      ws.onmessage = (event) => {
        const item = JSON.parse(event.data) as Message | ProfileUpdate;
        if ("type" in item && item.type === "profile_updated") {
          profileUpdates.current.set(item.account_id, item);
          setMessages((current) => current.map((message) => message.account_id === item.account_id ? { ...message, name: item.name, avatar_url: item.avatar_url } : message));
          return;
        }
        if ("id" in item) setMessages((current) => current.some((message) => message.id === item.id) ? current : [...current, item]);
      };
      ws.onerror = () => setStatus("连接异常");
      ws.onclose = () => {
        if (!disposed) {
          setStatus("连接已断开，正在重试");
          reconnect = setTimeout(connect, 3000);
        }
      };
    };

    connect();
    return () => {
      disposed = true;
      clearTimeout(reconnect);
      socket.current = null;
      ws?.close();
    };
  }, []);

  useEffect(() => {
    const container = messagesContainer.current;
    if (container) container.scrollTop = container.scrollHeight;
  }, [messages]);

  function send(event: React.FormEvent) {
    event.preventDefault();
    const content = text.trim();
    if (!content || socket.current?.readyState !== WebSocket.OPEN) return;
    socket.current.send(JSON.stringify({ content, kind }));
    setText("");
  }

  return (
    <div className="community-page">
      <header className="community-heading">
        <div className="community-heading__copy">
          <span className="community-kicker"><MessageCircle size={16} aria-hidden="true" /> FORGEPILOT COMMUNITY</span>
          <h1>一起聊聊，让使用体验更好</h1>
          <p>分享你的想法、问题和建议；每一条反馈都会被认真看见。</p>
        </div>
        <div className={`community-connection ${status === "已连接" ? "is-connected" : ""}`} role="status" aria-live="polite">
          <span className="community-connection__dot" aria-hidden="true" />
          {status === "已连接" ? "实时连接已就绪" : status}
        </div>
      </header>

      <div className="community-layout">
        <aside className="community-info-card" aria-label="交流室说明">
          <div className="community-info-card__sticker"><MessageCircle size={28} aria-hidden="true" /></div>
          <span className="community-info-card__eyebrow">OPEN ROOM</span>
          <h2>公共交流室</h2>
          <p className="community-info-card__intro">这里是 ForgePilot 用户一起交流和反馈的地方。</p>

          <div className="community-info-list">
            <div className="community-info-item">
              <span className="community-info-item__number">01</span>
              <div><strong>分享使用体验</strong><small>交流工作流与协作心得</small></div>
            </div>
            <div className="community-info-item">
              <span className="community-info-item__number is-teal">02</span>
              <div><strong>告诉我们问题</strong><small>选择“问题反馈”提交建议</small></div>
            </div>
          </div>

          <p className="community-privacy-note">消息对所有登录用户可见，请勿发送密码、验证码或仓库密钥。</p>
        </aside>

        <section className="community-chat-card" aria-label="公共交流室对话">
          <div className="community-chat-header">
            <div className="community-chat-header__room">
              <span className="community-chat-header__icon"><MessageCircle size={20} aria-hidden="true" /></span>
              <div><h2>大家正在聊</h2><p>公开交流 · 也欢迎提交使用问题</p></div>
            </div>
            <span className="community-room-badge"><span aria-hidden="true" />所有登录用户可见</span>
          </div>

          <div className="community-messages" ref={messagesContainer} role="log" aria-live="polite" aria-relevant="additions text" aria-label="交流室消息">
            {messages.length === 0 ? (
              <div className="community-empty-state">
                <span className="community-empty-state__icon"><MessageCircle size={30} aria-hidden="true" /></span>
                <strong>第一句话，等你开启</strong>
                <p>分享一个想法，或告诉我们你在使用中遇到的问题。</p>
              </div>
            ) : messages.map((item) => (
              <article className={`community-message ${item.is_admin ? "is-admin" : ""} ${item.kind === "feedback" ? "is-feedback" : ""}`} key={item.id}>
                <div className="community-message__avatar"><Avatar account={account?.id === item.account_id ? account : item} /></div>
                <div className="community-message__body">
                  <div className="community-message__meta">
                    <strong>{account?.id === item.account_id ? account.name : item.name}</strong>
                    {item.is_admin && <span className="community-message__tag is-admin-tag">管理员</span>}
                    {item.kind === "feedback" && <span className="community-message__tag is-feedback-tag">问题反馈</span>}
                    <time dateTime={item.created_at}>{formatMessageTime(item.created_at)}</time>
                  </div>
                  <p className="community-message__bubble">{item.content}</p>
                </div>
              </article>
            ))}
          </div>

          <form className="community-composer" onSubmit={send}>
            <div className="community-composer__controls">
              <label className="community-type-select">
                <span>消息类型</span>
                <select value={kind} onChange={(event) => setKind(event.target.value)}>
                  <option value="chat">交流</option>
                  <option value="feedback">问题反馈</option>
                </select>
              </label>
              <span className="community-composer__hint">Enter 发送 · Shift+Enter 换行</span>
            </div>
            <div className="community-composer__entry">
              <label className="sr-only" htmlFor="community-message-input">消息内容</label>
              <textarea
                id="community-message-input"
                maxLength={1000}
                rows={2}
                value={text}
                onChange={(event) => setText(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    event.currentTarget.form?.requestSubmit();
                  }
                }}
                placeholder="说说你的想法，或描述遇到的问题…"
              />
              <div className="community-composer__action">
                <span>{text.length}/1000</span>
                <button type="submit" disabled={status !== "已连接" || !text.trim()}>
                  <Send size={16} aria-hidden="true" /> 发送
                </button>
              </div>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
