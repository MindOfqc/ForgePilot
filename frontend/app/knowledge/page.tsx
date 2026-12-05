"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Database, FileText, GitBranch, Search } from "@/components/ui/sketch-icons";
import { apiGet } from "@/lib/api";
import { formatDate, formatNumber, type KnowledgeBase } from "@/lib/rag";
import "./knowledge.css";

export default function KnowledgeBasesPage() {
  const [items, setItems] = useState<KnowledgeBase[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    apiGet<KnowledgeBase[]>("/api/rag/repositories")
      .then(setItems)
      .catch((reason: Error) => setError(reason.message))
      .finally(() => setLoading(false));
  }, []);

  const visible = items.filter((item) => `${item.name} ${item.description}`.toLowerCase().includes(query.toLowerCase()));
  const documentCount = items.reduce((total, item) => total + item.document_count, 0);
  const chunkCount = items.reduce((total, item) => total + item.chunk_count, 0);

  return <div className="knowledge-page">
    <header className="knowledge-heading">
      <div className="knowledge-heading__title"><span className="knowledge-heading__icon"><BookOpen size={27} aria-hidden="true" /></span><div><span>PROJECT KNOWLEDGE</span><h1>项目知识</h1><p>为每个仓库整理文档、分段和检索配置，让项目经验随时可查。</p></div></div>
      <div className="knowledge-heading__actions"><Link href="/rag">打开 RAG 工作室 <ArrowRight size={18} aria-hidden="true" /></Link><Link className="is-primary" href="/repos"><GitBranch size={18} aria-hidden="true" />连接仓库</Link></div>
    </header>

    <section className="knowledge-overview" aria-label="知识库概览">
      <div><span className="knowledge-overview__icon is-yellow"><Database size={23} aria-hidden="true" /></span><p><strong>{loading || error ? "—" : formatNumber(items.length)}</strong><span>项目知识库</span></p></div>
      <div><span className="knowledge-overview__icon is-mint"><FileText size={23} aria-hidden="true" /></span><p><strong>{loading || error ? "—" : formatNumber(documentCount)}</strong><span>项目文档</span></p></div>
      <div><span className="knowledge-overview__icon is-blue"><BookOpen size={23} aria-hidden="true" /></span><p><strong>{loading || error ? "—" : formatNumber(chunkCount)}</strong><span>知识分段</span></p></div>
      <p className="knowledge-overview__tip">每个项目拥有独立的知识资料和检索设置。</p>
    </section>

    <div className="knowledge-list-heading"><div><h2>我的项目</h2><span>PROJECT LIBRARY · {loading || error ? "—" : `${visible.length} 个`}</span></div><label className="knowledge-search"><Search size={19} aria-hidden="true" /><span className="sr-only">搜索项目</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索项目名称或描述" /></label></div>
    {error && <div className="knowledge-error" role="alert">{error}</div>}
    {loading && <div className="knowledge-empty" role="status">正在读取知识库…</div>}
    {!loading && !error && !visible.length && <div className="knowledge-empty"><BookOpen size={35} aria-hidden="true" /><h2>{query ? "没有匹配的项目" : "先连接一个 Git 仓库"}</h2><p>{query ? "换个名称或描述试试。" : "连接仓库后，可为项目上传文档并配置检索。"}</p>{!query && <Link href="/repos">连接仓库 <ArrowRight size={17} aria-hidden="true" /></Link>}</div>}
    <div className="knowledge-grid">
      {visible.map((item) => <Link key={item.id} href={`/knowledge/${item.id}`} className="knowledge-project">
        <div className="knowledge-project__head"><span className="knowledge-project__icon"><BookOpen size={24} aria-hidden="true" /></span><div><h3 title={item.name}>{item.name}</h3><span>更新于 {formatDate(item.updated_at)}</span></div><ArrowRight size={20} aria-hidden="true" /></div>
        <p>{item.description || "暂无项目描述"}</p>
        <div className="knowledge-project__meta"><span><FileText size={17} aria-hidden="true" />{formatNumber(item.document_count)} 文档</span><span>{formatNumber(item.chunk_count)} 分段</span><span className={item.runtime.embedding.available ? "is-ready" : "is-fallback"}>{!item.runtime.embedding.available ? "降级运行" : item.runtime.embedding.provider === "deterministic" ? "演示向量" : "Embedding 就绪"}</span></div>
      </Link>)}
    </div>
  </div>;
}
