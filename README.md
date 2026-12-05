# ForgePilot

<p align="center">
  <strong>面向 GitHub 研发协作的 AI 工作台</strong><br />
  围绕 Issue 分诊、PR Review、CI 故障定位、项目知识检索与团队交流，构建可追溯的研发协作流程。
</p>

<p align="center">
  <a href="https://github.com/MindOfqc/ForgePilot/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/MindOfqc/ForgePilot?style=flat-square" /></a>
  <a href="https://github.com/MindOfqc/ForgePilot/commits/main"><img alt="Last commit" src="https://img.shields.io/github/last-commit/MindOfqc/ForgePilot?style=flat-square" /></a>
  <img alt="Python FastAPI" src="https://img.shields.io/badge/backend-Python%20%2B%20FastAPI-3776AB?style=flat-square" />
  <img alt="Next.js TypeScript" src="https://img.shields.io/badge/frontend-Next.js%20%2B%20TypeScript-111111?style=flat-square" />
</p>

<p align="center">
  <a href="#快速体验">快速体验</a> ·
  <a href="#工作流能力">工作流能力</a> ·
  <a href="#完整运行">完整运行</a> ·
  <a href="#架构">架构</a> ·
  <a href="#文档">文档</a>
</p>

## 界面演示

工作台截图于 2026-12-06 基于 ForgePilot 当前界面截取；交流室与个人资料截图于 2026-12-01。Issue、PR、CI 与交流消息均为本地演示数据。

### AI 研发协作工作台

![ForgePilot AI 研发协作工作台，展示项目状态统计、AI 协作建议和 PR 工作区](docs/assets/forgepilot-workspace-2026-12-06.jpg)

<p align="center"><sub>左侧管理项目与会话，中间进行 AI 协作，右侧集中浏览 Issue、PR 和 CI 状态。</sub></p>

### 开发者交流室

![ForgePilot 开发者交流室，展示公开对话、管理员回复、问题反馈和消息输入区](docs/assets/forgepilot-community-room-2026-12-01.jpg)

<p align="center"><sub>用户可在公共交流室分享使用体验、提交问题反馈并查看管理员回复；图中消息为本地演示数据。</sub></p>

### 个人资料

![ForgePilot 个人资料编辑界面，展示头像、昵称和个人简介设置](docs/assets/forgepilot-profile-2026-12-01.jpg)

<p align="center"><sub>修改昵称、个人简介和头像；昵称与头像会同步显示在交流室。图中账号为演示数据。</sub></p>

## 快速体验

本地演示会预置 `course-demo/devflow-sample-api`，你可以浏览 Issue、PR 和 CI 页面。浏览演示不需要 GitHub Token 或 LLM Key；首次注册账号需要配置 QQ 邮箱 SMTP 授权码，账号与管理员设置见[账号与交流室指南](docs/guides/accounts-and-community.md)。演示使用 SQLite 和确定性 Embedding，不代表完整向量检索或模型生成效果。

**环境：** Windows PowerShell、Python 3.10+、Node.js 18.18+、[uv](https://docs.astral.sh/uv/) 和 npm。

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
uv venv backend/.venv
uv pip install --python backend/.venv/Scripts/python.exe -r backend/requirements.txt
npm --prefix frontend ci
.\scripts\start_rag.ps1
```

首次注册前，在 `.env` 中配置 QQ 邮箱 SMTP 主机、账号和邮箱授权码。打开 `http://127.0.0.1:3000` 后用邮箱验证码注册；管理员账号通过 `scripts/set_admin.py` 设置。启动脚本会显示前后端进程号和停止命令；也可以用 `-BackendPort`、`-FrontendPort` 指定端口。

演示时可以依次查看：

1. **Issue**：打开 `#1 Login API returns 500 when token expires`，查看状态、标签和描述。
2. **PR**：打开 `#8 Refactor GitHub sync service`，查看变更文件和增删行数。
3. **CI**：打开失败的 `backend-test`，查看 pytest 日志摘要。

## 工作流能力

| 场景 | ForgePilot 提供的能力 |
| --- | --- |
| Issue 分诊 | 分类、优先级、复杂度、重复候选、负责人建议和后续行动 |
| PR Review | 汇总 PR diff 与 Review 评论，整理变更、风险、检查项和测试建议 |
| CI 排障 | 结合失败步骤与日志定位原因，并关联 Issue、PR 和项目上下文 |
| 工程协作 | ChatAgent 通过工作区、记忆、RAG、MCP 与 Skills 调用专用工具和分析 Agent |
| 多 Agent 工作流 | Planner、专用 Agent、Observer 与综合阶段生成带证据的工作流结果 |
| 项目知识与代码 | 搜索项目文档和批准的长期记忆；代码与实时 GitHub 状态通过对应数据源查询 |
| 可审核操作 | 将 GitHub 写入操作整理为 ActionDraft，先由用户确认再执行 |
| 评测与回归 | 运行固定评测集，保存检索证据、工具轨迹、指标和诊断信息 |
| 账号与个人资料 | QQ 邮箱验证码注册、密码登录与滑块验证；支持修改昵称、简介和上传头像 |
| 管理面板 | 查看登录统计、登录 IP 与估算地点；管理员头像带专属装饰和标识 |
| 开发者交流 | 通过 WebSocket 在公共交流室对话，或提交使用问题反馈 |
| 手绘多彩图标 | 用统一的彩色手绘风格呈现导航、功能入口和交流室图标 |

## 完整运行

本地演示适合浏览界面。连接真实 GitHub 仓库、启用模型分析或运行完整 RAG 时，按需提供对应服务和凭据。

1. 复制配置模板，并编辑 `.env`：

   ```powershell
   Copy-Item .env.example .env
   ```

   `GITHUB_TOKEN` 用于访问 GitHub；`LLM_API_KEY`、`LLM_BASE_URL` 和 `LLM_MODEL` 用于模型分析。完整 RAG 还需要配置 Embedding 与 Milvus。

2. 创建本地环境并安装依赖：

   ```powershell
   uv venv backend/.venv
   uv pip install --python backend/.venv/Scripts/python.exe -r backend/requirements.txt
   # 使用本地 Qwen Embedding 时才需执行
   uv pip install --python backend/.venv/Scripts/python.exe -r backend/requirements-local-embedding.txt
   npm --prefix frontend ci
   ```

   若不使用本地 Qwen Embedding，请在 `.env` 中配置受支持的 Embedding 服务。默认模型会在首次调用时下载。

3. 启动数据库与向量服务：

   ```powershell
   docker compose up -d
   ```

4. 在第一个终端启动 API：

   ```powershell
   Set-Location backend
   .\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
   ```

5. 在第二个终端启动前端：

   ```powershell
   $env:NEXT_PUBLIC_API_BASE_URL = "http://localhost:8000"
   npm --prefix frontend run dev
   ```

前端地址为 `http://localhost:3000`，API 文档为 `http://localhost:8000/docs`。后端会从仓库根目录的 `.env` 读取配置；前端 API 地址通过 `NEXT_PUBLIC_API_BASE_URL` 设置。

## 架构

```mermaid
flowchart LR
    UI[Next.js 工作台] --> API[FastAPI]
    API --> GH[GitHub API]
    API --> DB[(PostgreSQL)]
    API --> VDB[(Milvus)]
    API --> LLM[OpenAI 兼容模型]
    API --> CHAT[ChatAgent]
    CHAT --> TOOLS[工作区 / MCP / Skills]
    CHAT --> RAG[项目知识与记忆]
    CHAT --> WF[WorkflowOrchestrator]
    WF --> PLAN[Planner]
    WF --> SPEC[Issue / PR / CI 专用 Agent]
    WF --> OBS[Observer 与证据检查]
    CHAT --> DRAFT[ActionDraft 人工确认]
```

## 文档

- [系统设计](docs/architecture/system_design.md)
- [Agent 工作流](docs/architecture/agent_workflow.md)
- [账号与交流室](docs/guides/accounts-and-community.md)
- [安全设计](docs/architecture/security.md)
- [数据库结构](docs/architecture/database_schema.md)
- [API 文档](docs/api/openapi.md)
- [RAG 与评测指南](docs/guides/rag-and-evaluation.md)
- [复现映射与验证记录](docs/RECONSTRUCTION_MAP.md)
- [贡献说明](CONTRIBUTING.md)

## 演示与集成边界

- README 截图展示的是 ForgePilot 的真实界面，内容来自本地种子数据，不是实时 GitHub 仓库。
- `scripts/start_rag.ps1` 关闭 Milvus 并使用确定性 Embedding，适用于界面与结构化演示；完整向量检索需要按 `.env.example` 启动 PostgreSQL、etcd、MinIO 和 Milvus。
- 模型分析需要配置 LLM；同步 GitHub 数据需要配置 GitHub 访问凭据。
- 管理面板展示登录 IP 和估算地点；IP 地理位置仅为估算值。当前仓库和工作区沿用共享演示权限，尚未按账号隔离；交流室消息对所有登录用户可见。不要将含私有仓库、凭据或本机文件的实例直接开放给不受信任的注册用户，详见[账号与交流室指南](docs/guides/accounts-and-community.md)。

## 使用许可

ForgePilot 按[个人学习使用许可](LICENSE.md)提供，仅授权个人私下、非商业学习用途。本项目不是开源软件；商业或生产使用、公开部署、向他人分发代码或修改版本均须事先取得维护者的书面许可。GitHub 服务条款对公开仓库的浏览和站内 fork 权利仍适用；第三方依赖和素材适用各自许可证。
