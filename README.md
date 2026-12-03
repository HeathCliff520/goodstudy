# GoodStudy

一个基于 **Next.js (App Router)** 与**纯文本（Markdown）**构建的**理工科个人知识库与高强度刷题冲刺平台**，围绕**冲击清北研究生（考研数学 / 408 或理工科专业课 / 公共课）**场景深度定制，内置**网页端在线编辑器**与 **AI 助教**。

核心理念：**Markdown First + 理工科深度推导友好 + 高分闭环训练 + 个人数据自主** —— 所有课程讲义、定理推导、真题与错题复盘均以标准纯文本 Markdown 存储于 Neon Serverless PostgreSQL，支持与本地 `.md` 文件双向导入/导出，兼顾海量检索性能与长期资产沉淀。

---

## 针对「理工科 + 冲刺清北」的核心设计

### 1. 理工科专属知识库与课程体系（STEM Courses & Notes）
- **多学科知识树**：面向考研全科与理工专业课（如高等数学、线性代数、概率论、数据结构/计组/OS/计网、信号与系统、电路、物理/数学专业课等），支持「学科 -> 阶段（基础/强化/冲刺） -> 章节 -> 定理与笔记」结构化管理。
- **重度数学与代码排版增强**：
  - 深度适配 LaTeX 多行公式环境（`align`、`cases`、`bmatrix` 等），支持配置常用数学宏（如 `\R`、`\E`、`\dx`）减少重复输入。
  - 支持多语言代码块（C/C++、Python、伪代码）、复杂度对比表格与 Mermaid 图表（状态机、协议时序、数据结构/算法流程）。
  - 针对纯文本难以表达的函数图像、几何示意与电路图，预留 **内联 SVG / 本地静态图床引用** 扩展规范，补齐纯文本表达盲区。
- **定理—习题双向关联**：每篇定理/推导笔记可关联对应典型例题与错题；刷题时可一键直达前置知识点。

### 2. 网页端在线编辑与高效输入（Web Editor & Sync）
- **双栏实时编辑（防抖与隔离）**：左侧纯文本编写，右侧防抖实时渲染 KaTeX 公式与 Mermaid 图表；自带错误边界隔离，输入未闭合 `$` 或语法错误时不崩溃。
- **理工科快捷输入辅助**：工具栏提供常用 LaTeX 模板片段（矩阵、积分、极限、分段函数、Mermaid 框架），提升公式录入效率。
- **Frontmatter 可视化双向同步**：通过表单快捷维护学科、年份/来源、考频、难度、考点标签与题目答案，自动同步为 `gray-matter` 兼容的 YAML Frontmatter。
- **纯文本自由迁移**：支持本地 `.md` 批量导入与全库导出打包，便于 Git 版本管理与多端备份。

### 3. 高分导向题库与冲刺训练（Question Bank & Mock Exam）
- **全题型覆盖（重客观，更重主观压轴）**：
  - 除单选、多选、判断、填空外，专门强化 **综合计算题、数学证明题、算法设计/代码大题、多小问递进大题**。
  - **踩点给分清单（Rubric）**：主观题与证明题支持在解析中标注关键得分步骤，支持做题后对照自评打分。
  - **一题多解与坑点沉淀**：支持维护「解法一 / 解法二（通法 vs 巧解） / 易错点与反例」，满足清北压轴题对思路广度与严谨性的要求。
- **刷题与模考模式**：
  - **真题与专题刷题**：按年份、院校/卷种（如数一、408、清北真题、模拟压轴）、难度、考点筛选。
  - **限时模考模式**：支持 180 分钟整卷/专题限时计时与答题卡导航，训练考场时间分配与高压准确率。
- **错题溯源与间隔重复**：
  - 错题自动进入**错题本**，并支持记录**错因标签**（概念盲区 / 计算失误 / 思路卡壳 / 边界遗漏 / 超时未完成）。
  - 结合间隔重复字段（`nextReviewAt`、`reviewStage`）自动生成「今日待复习清单」，避免刷过即忘。

### 4. 理工科 AI 助教（AI Copilot）
- **苏格拉底式卡点提示**：数学证明或综合大题做不出时，优先给出第一步切入 Hint 而非直接剧透完整答案。
- **分步推导纠错**：将自己的草稿思路或关键步骤发给 AI，由 AI 定位逻辑漏洞、隐含条件遗漏或计算跳步问题。
- **一题多解与变式拓展**：针对经典好题生成替代解法、几何/物理直观解释或高阶变式题，强化举一反三。
- **笔记提炼与出题把关**：自动梳理长篇推导笔记的结构摘要与考点标签；AI 生成的题目需经网页端人工核验数学严谨性后再入库，严防公式与结论幻觉。

### 5. 多格式数据导入中心（Universal Import Pipeline）
所有外部资料在导入后都会**统一归一化为标准 Markdown + 结构化元数据**存入 Neon，保证后续检索、在线编辑与导出格式完全一致。按数据源分为两条导入管线：

- **确定性规则解析管线（零误差快速批量入库）**：
  - **Markdown / 压缩包（`.md` / `.mdx` / `.zip`）**：兼容 `gray-matter` Frontmatter、无头部的纯文本笔记，以及 Obsidian / Notion 导出的目录结构（自动转换 `[[双链]]` 与 Callout 语法、保留章节层级）。
  - **结构化题库（`.json` / `.jsonl`）**：支持标准 Schema 与自定义字段映射，适合快速导入开源或程序整理的大量题库。
  - **表格批量导入（`.csv` / `.tsv` / `.xlsx`）**：支持网页端可视化列映射（题干、选项、答案、解析、学科、标签），适合批量导入客观题与知识点卡片。
  - **Anki 记忆库（`.txt` / `.apkg`）**：将制表符分隔卡片或牌组转换为标准复习题目/知识点笔记。
  - **LaTeX 源码（`.tex`）**：清洗常见排版命令（`\section`、`\begin{proof}`、`\item` 等），保留核心数学公式并转为 Markdown + KaTeX 语法。
- **AI 辅助结构化管线（非结构化文档 / 试卷清洗）**：
  - **Word / PDF / 零散纯文本（`.docx` / `.pdf` / `.txt` / 剪贴板粘贴）**：针对理工科真题 PDF 或讲义文档，提取文本或分段送入 AI，自动拆分题干、选项、答案、多解法与 LaTeX 公式。
- **导入前校对工作台（Staging Preview）**：
  - 任何格式导入入库前均先进入预览台：展示解析后的渲染效果、自动检测重复项（基于 `contentHash` 支持「跳过 / 覆盖 / 保留两份」），并允许人工修正公式后再一键提交入库。

---

## 技术栈与职责划分

| 类别 | 技术选型 | 职责说明 |
| :--- | :--- | :--- |
| **全栈框架** | `Next.js`（App Router + TypeScript） | 提供前端路由、服务端组件（RSC）与 Route Handlers / Server Actions，统一承载页面、数据接口与服务端 AI 流式代理。 |
| **数据库与 ORM** | `@neondatabase/serverless` + `drizzle-orm` | 使用 Neon Serverless PostgreSQL 存储课程大纲、海量笔记与真题库、错题归因及间隔重复状态；通过 Drizzle 提供类型安全查询与索引管理。 |
| **服务端状态** | `@tanstack/react-query` | 负责课程树、游标分页题库、正文按需加载、在线保存乐观更新与缓存失效管理。 |
| **客户端状态** | `zustand` | 管理本地 UI 状态：编辑器草稿、分栏设置、答题卡与模考倒计时状态、AI 助教侧边栏与筛选条件。 |
| **内容解析** | `gray-matter` | 用于导入/导出及源码模式下的 YAML Frontmatter 元数据解析与序列化。 |
| **文本与公式渲染** | `react-markdown` + `remark-gfm` + `remark-math` + `rehype-katex` + `katex` | 渲染 GFM 语法、表格、代码块及复杂 LaTeX 数学公式。 |
| **图表渲染** | `mermaid` | 动态渲染 ` ```mermaid ` 流程图、状态转换图、网络时序图与知识结构图。 |
| **图标与 AI 接入** | `lucide-react` + 服务端 AI API | `lucide-react` 提供界面图标；AI 能力通过 Next.js 服务端接口流式调用大模型（兼容 OpenAI / Gemini / DeepSeek 等，API Key 仅保留在服务端）。 |
| **多格式导入扩展（按需引入）** | 格式解析适配器（如 CSV / XLSX / ZIP / DOCX / PDF 解析库） | 随导入模块按需引入轻量解析库，配合 `gray-matter` 与 AI 清洗管线将异构格式统一转为标准 Markdown 入库。 |

---

## 纯文本内容规范示例

### 理工科定理 / 推导笔记示例（`notes/math-taylor.md`）

````markdown
---
title: 泰勒公式与麦克劳林展开在极限计算中的边界处理
type: note
subject: 高等数学
stage: 强化
chapter: 一元函数微分学
tags: [泰勒公式, 极限, 阶数匹配, 易错点]
difficulty: hard
order: 8
---

# 泰勒公式与麦克劳林展开

处理 $\frac{0}{0}$ 型极限时，核心原则是**“分子分母同阶展开，加减项不抵消至零”**。

常用展开（$x \to 0$）：

$$
\begin{aligned}
\sin x &= x - \frac{x^3}{3!} + o(x^3) \\
\tan x &= x + \frac{x^3}{3} + o(x^3) \\
\ln(1+x) &= x - \frac{x^2}{2} + \frac{x^3}{3} + o(x^3)
\end{aligned}
$$

> **坑点提示**：遇到复合函数如 $e^{\sin x} - e^x$，不可直接用 $\sin x \sim x$ 替换，须先提取公因式 $e^x(e^{\sin x - x} - 1)$ 再展开。

```mermaid
flowchart LR
    A["判断极限类型 0/0"] --> B["观察分母最低次幂 k"]
    B --> C["分子各项展开至 x^k + o(x^k)"]
    C --> D{"首项是否抵消?"}
    D -- 是 --> E["提高展开阶数至 k+1 或 k+2"]
    D -- 否 --> F["提取主部求比值"]
```
````

### 综合大题 / 证明题示例（`questions/thu-912-001.md`）

```markdown
---
id: q-math-0102
type: proof
subject: 高等数学
source: 清北真题模拟 / 强化压轴
year: 2024
tags: [中值定理, 辅助函数, 微分方程]
difficulty: hard
related_notes: [math-mean-value-theorem]
rubric:
  - step: "根据待证等式变形为 f'(x) + g(x)f(x) = 0 形式"
    score: 4
  - step: "构造积分因子型辅助函数 F(x) = e^{G(x)}f(x)"
    score: 4
  - step: "验证区间端点条件并应用罗尔定理"
    score: 4
---

设 $f(x)$ 在 $[a, b]$ 上连续，在 $(a, b)$ 内可导，且满足 $f(a)=f(b)=0$。证明：存在 $\xi \in (a, b)$，使得 $f'(\xi) + 2\xi f(\xi) = 0$。

<!-- solution: 解法一：辅助函数法（通法） -->

令 $F(x) = e^{x^2} f(x)$。由已知条件，$F(x)$ 在 $[a, b]$ 上连续，在 $(a, b)$ 内可导，且：

$$
F(a) = e^{a^2} f(a) = 0, \quad F(b) = e^{b^2} f(b) = 0
$$

由罗尔定理，存在 $\xi \in (a, b)$ 使得 $F'(\xi) = 0$，即：

$$
e^{\xi^2}\left(f'(\xi) + 2\xi f(\xi)\right) = 0 \implies f'(\xi) + 2\xi f(\xi) = 0
$$

<!-- pitfalls -->

- **常见错因**：直接死记辅助函数模板而未验证端点连续性，或忘记说明 $e^{\xi^2} > 0$。
```

---

## 针对「海量题库与高强度刷题」的性能设计

1. **元数据与正文分离查询**：列表、大纲树、错题筛选仅查轻量元数据字段，完整 Markdown 题干、多解法解析与 Rubric 在做题或查看详情时按需加载。
2. **游标分页与缓存复用（React Query）**：上万道真题/模拟题采用 `useInfiniteQuery` 游标分页；模考切题时利用预取（Prefetch）保障零等待切换。
3. **PostgreSQL 索引优化**：为 `subject`、`stage`、`source`、`difficulty`、`nextReviewAt` 建立 B-Tree 索引，为 `tags` 与标题/正文建立 GIN 全文检索索引。
4. **重型渲染按需挂载与防抖**：编辑器预览防抖（Debounce），KaTeX 报错优雅降级显示源码；题库列表仅在展开解析时挂载 Mermaid 实例。

---

## 拟定数据库表结构（Drizzle Schema 概览）

面向单人个人备考知识库设计：

- `courses`：学科与阶段目录（`id`, `slug`, `subject`, `stage`, `title`, `description`, `sortOrder`）
- `articles`：定理笔记与课程讲义（`id`, `slug`, `courseId`, `chapter`, `title`, `contentMd`, `frontmatter`, `tags`, `contentHash`, `isCompleted`, `updatedAt`）
- `questions`：全题型题库（`id`, `courseId`, `questionType`, `subject`, `source`, `year`, `stemMd`, `optionsJson`, `answerJson`, `solutionsMd`, `rubricJson`, `difficulty`, `tags`, `relatedArticleIds`, `contentHash`, `updatedAt`）
- `study_records`：个人刷题、错因归类与复习调度（`id`, `targetType`, `targetId`, `isCorrect`, `selfScore`, `mistakeReason`, `isBookmarked`, `wrongCount`, `reviewStage`, `lastAttemptAt`, `nextReviewAt`）

---

## 拟定项目结构（Next.js App Router）

```text
goodstudy/
├── content/                      # 可选：本地纯文本备份与批量导入目录
├── src/
│   ├── app/
│   │   ├── (main)/
│   │   │   ├── courses/          # 学科目录树、阶段大纲与沉浸式推导阅读
│   │   │   ├── notes/            # 定理笔记库、全文检索与双栏在线编辑器
│   │   │   ├── questions/        # 专题刷题、限时模考、错题本、题目录入
│   │   │   ├── import/           # 多格式导入中心（上传、字段映射、Staging 校对台）
│   │   │   └── settings/         # 全库导出、KaTeX 宏配置与个人密码锁
│   │   ├── api/
│   │   │   ├── courses/          # 学科与章节 CRUD
│   │   │   ├── articles/         # 笔记读写、关联题目与全文检索
│   │   │   ├── questions/        # 题库游标分页、判题/自评、错题与复习调度
│   │   │   ├── import/           # 异构格式解析（MD/JSON/CSV/XLSX/TEX/DOCX/PDF）与批量入库
│   │   │   ├── sync/             # 全库 Markdown 打包导出与增量同步
│   │   │   └── ai/               # AI 分步提示、推导纠错、一题多解与智能出题
│   │   ├── layout.tsx
│   │   └── page.tsx              # 冲刺仪表盘（今日待复习、高频错因、各科进度）
│   ├── db/                       # Drizzle schema、Neon 连接与查询封装
│   ├── lib/
│   │   ├── importers/            # 各格式解析适配器（统一输出标准 Markdown + 元数据）
│   │   └── ...                   # gray-matter 解析/序列化、间隔重复算法、AI Prompt
│   ├── stores/                   # Zustand 状态（编辑器草稿、模考计时、AI 面板）
│   ├── hooks/                    # React Query 数据请求与预取 Hooks
│   └── components/
│       ├── markdown/             # Markdown + KaTeX（含自定义宏）+ Mermaid 渲染器
│       ├── editor/               # 双栏 Markdown 编辑器、LaTeX 快捷片段栏
│       ├── question/             # 客观/主观作答区、踩点自评、模考答题卡、错题本
│       └── ai/                   # AI 助教抽屉、分步提示与推导纠错面板
├── scripts/
│   └── import-markdown.ts        # 本地海量 .md 增量导入 Neon 脚本
└── package.json
```

---

## 开发路线图（Roadmap）

- [ ] **Phase 1：工程初始化与数据库** — 初始化 Next.js（App Router + TypeScript + Tailwind CSS），配置 Neon + Drizzle Schema（含学科/真题来源/错因/间隔重复字段）。
- [ ] **Phase 2：理工科渲染与在线编辑器** — 封装安全防抖的 `MarkdownRenderer`（支持多行公式、自定义 KaTeX 宏、代码高亮、Mermaid 与内联 SVG/图片）及带快捷公式片段的双栏编辑器。
- [ ] **Phase 3：学科知识树与检索** — 完成按学科/阶段组织的目录树、定理—例题关联、全文检索与学习进度追踪。
- [ ] **Phase 4：全题型刷题与模考闭环** — 实现游标分页题库、客观判题与主观踩点自评、限时模考、错题归因与间隔重复复习清单。
- [ ] **Phase 5：理工科 AI 助教接入** — 接入服务端流式 AI 接口，实现卡点 Hint、推导步骤纠错、一题多解拓展与人工核验出题流。
- [ ] **Phase 6：多格式导入与冲刺打磨** — 实现多格式导入中心（MD/ZIP/JSON/CSV/XLSX/TEX/DOCX/PDF + Staging 校对台）、全库 `.md` 打包导出、快捷键刷题与个人访问密码保护。
