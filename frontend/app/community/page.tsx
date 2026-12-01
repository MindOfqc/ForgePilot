"use client";

import { useEffect, useRef, useState } from "react";
import { MessageCircle, Send } from "@/components/ui/sketch-icons";
import { Avatar } from "@/components/account";
import { API_BASE_URL, apiGet } from "@/lib/api";
import "../community.css";

type Message = { id: string; name: string; is_admin: boolean; content: string; kind: string; created_at: string };

export default function CommunityPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [kind, setKind] = useState("chat");
  const [status, setStatus] = useState("连接中");
  const socket = useRef<WebSocket | null>(null);
  const messagesContainer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let disposed = false;
    let reconnect: ReturnType<typeof setTimeout>;
    let ws: WebSocket;
    const connect = () => {
      ws = new WebSocket(`${API_BASE_URL.replace(/^http/, "ws")}/api/account/room/ws`);
      socket.current = ws;
      ws.onopen = () => {
        setStatus("已连接");
        apiGet<Message[]>("/api/account/room/messages").then(history => setMessages(current => {
          const items = new Map([...history, ...current].map(item => [item.id, item]));
          return [...items.values()].sort((a, b) => a.created_at.localeCompare(b.created_at));
        })).catch(() => setStatus("消息加载失败"));
      };
      ws.onmessage = event => { const item = JSON.parse(event.data) as Message; setMessages(current => current.some(m => m.id === item.id) ? current : [...current, item]); };
      ws.onclose = () => { if (!disposed) { setStatus("连接已断开，正在重试"); reconnect = setTimeout(connect, 3000); } };
    };
    connect();
    return () => { disposed = true; clearTimeout(reconnect); ws?.close(); };
  }, []);
  useEffect(() => {
    const container = messagesContainer.current;
    if (container) container.scrollTop = container.scrollHeight;
  }, [messages]);
  function send(event: React.FormEvent) {
    event.preventDefault();
    if (!text.trim() || socket.current?.readyState !== WebSocket.OPEN) return;
    socket.current.send(JSON.stringify({ content: text.trim(), kind })); setText("");
  }
  return <div className="community-page"><div className="community-heading"><div><p>FORGEPILOT COMMUNITY</p><h1>交流室</h1><span>分享想法，交流使用体验，也欢迎提出问题。</span></div><div className="community-status"><i />{status}</div></div>
    <div className="room-card"><div className="room-header"><MessageCircle size={20} /><div><strong>公共交流室</strong><small>所有登录用户可见</small></div></div>
      <div className="room-messages" ref={messagesContainer}>{messages.length === 0 && <div className="room-empty">还没有消息，来开启第一段对话吧。</div>}{messages.map(item => <div className="room-message" key={item.id}><Avatar account={item} /><div><div className="room-meta"><strong>{item.name}</strong>{item.is_admin && <b>管理员</b>}{item.kind === "feedback" && <em>问题反馈</em>}<time>{new Date(item.created_at).toLocaleString("zh-CN")}</time></div><p>{item.content}</p></div></div>)}</div>
      <form className="room-compose" onSubmit={send}><label><span className="sr-only">消息类型</span><select value={kind} onChange={e => setKind(e.target.value)}><option value="chat">交流</option><option value="feedback">问题反馈</option></select></label><label className="room-input"><span className="sr-only">消息内容</span><input maxLength={1000} value={text} onChange={e => setText(e.target.value)} placeholder="输入消息或描述遇到的问题…" /></label><button disabled={status !== "已连接" || !text.trim()}><Send size={16} /> 发送</button></form>
    </div></div>;
}
