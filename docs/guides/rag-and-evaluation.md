# RAG 与评测

本文介绍 ForgePilot 的知识检索边界、完整 RAG 配置方式，以及 ChatAgent RAGAS 评测流程。快速启动与演示限制见 [README](../../README.md)。

## 知识检索流程

知识库页面提供创建向导、文档解析、段落切分、Embedding、混合检索、重排、召回测试和问答工作室。支持 TXT、Markdown、PDF、DOCX、JSON、CSV 与日志文件；相同文件会按 SHA-256 去重。

ChatAgent 先由 `ContextAssembler` 根据原始问题检索证据，再进入工具调用循环。模型可继续调用 `rag.search_similar_documents` 改写查询、补查不同资料，并交叉验证多次检索结果。答案引用会链接到检索来源。

### 哪些数据进入 RAG

- Issue 描述、PR 说明与 Review 评论、失败 CI 日志、项目文档、用户上传的知识和已批准的长期记忆，可以进入知识检索。
- 当前代码与配置通过工作区工具和代码索引检索。
- Issue、PR、CI 状态、团队成员和周报等结构化数据直接查询数据库或 API。
- RAG 命中代表候选证据。涉及实时状态或当前代码时，仍要回到权威数据源核验。

## 本地界面演示的边界

运行 `scripts/start_rag.ps1` 时，系统关闭 Milvus，使用 SQLite 与确定性 Embedding，并关闭模型生成和 RAGAS。演示库会调整分数阈值以展示关键词检索分支、上传解析和引用界面；RAG 状态会显示 `degraded`。这不是完整的向量检索验证。

完整 RAG 需要 PostgreSQL、etcd、MinIO、Milvus 和可用的 Embedding 服务。配置示例见 `.env.example`。默认知识库使用 `Qwen/Qwen3-Embedding-0.6B` 与 `qwen3-rerank`；本地 Embedding 依赖见 `backend/requirements-local-embedding.txt`。也可配置百炼 `text-embedding-v4` 与 `qwen3-rerank`。

从旧版本升级后，对每个知识库调用一次 `POST /api/rag/{repo_id}/reindex`。重建会依照新边界清理旧向量和会话文档；只部署代码不会主动删除现有索引。

## RAG API

```text
POST /api/rag/knowledge-bases
GET  /api/rag/knowledge-bases
GET  /api/rag/knowledge-bases/{repo_id}
POST /api/rag/knowledge-bases/{repo_id}/documents
POST /api/rag/knowledge-bases/{repo_id}/retrieval-tests
GET  /api/rag/{repo_id}/status
POST /api/rag/{repo_id}/search
POST /api/rag/{repo_id}/ask
POST /api/rag/{repo_id}/reindex
```

## ChatAgent RAGAS 评测

在评测页面选择仓库、固定评测集和 Top-K，再点击“运行固定 RAGAS 评测”。评测会在隔离会话中运行生产 ChatAgent 与工具集，收集预检索和 Agent 二次检索证据，再通过 Ragas 0.4 Collections API 计算 Context Precision、Context Recall、Faithfulness、Answer Relevancy 与 Agent Goal Accuracy。

评测结果保存评测集 Hash、阈值、逐题工具轨迹、检索证据、硬规则结果和失败诊断。默认 Judge 复用 `LLM_API_KEY`、`LLM_BASE_URL`、`LLM_MODEL`；如需单独配置，可使用 `RAGAS_JUDGE_API_KEY`、`RAGAS_JUDGE_BASE_URL`、`RAGAS_JUDGE_MODEL`。

正式基准用例位于 `docs/datas/evals/rag_cases.json`。启动时会检查用例引用的文档是否已经进入当前仓库知识库。

```http
POST /api/evals/rag/run
Content-Type: application/json

{
  "repo_id": "<repository-uuid>",
  "run_judge": true,
  "top_k": 5,
  "suite_id": "devflow-real-project-rag-baseline"
}
```

提交接口立即返回 `queued` 状态和 `eval_id`，后台继续运行 ChatAgent 与 RAGAS。通过 `GET /api/evals/{eval_id}` 查看 `result.progress`；状态到达 `passed`、`failed`、`error` 或 `no_cases` 时结束。页面会自动轮询，刷新或离开页面不会中断任务。

整体通过要求硬规则全部满足，并且语义指标达到 `.env` 中对应的 `RAGAS_*_MIN` 门槛。执行状态与质量状态分开显示：低分是质量失败；Judge 调用失败或指标缺失表示评测不完整，不能当作质量结论。

评测页面还支持：

- 展开 Case 查看实际回答、参考答案、检索来源、工具轨迹和诊断；
- 对 Judge 超时或缺失指标点击“仅重试异常评分”，复用已保存的回答和证据；
- 对比评测集 Hash、Ragas/Judge 配置和 Top-K 相同的结果；
- 生成 `create_issue` 类型的 ActionDraft，将失败 Case、证据和建议交给人工确认，不会直接写入 GitHub。