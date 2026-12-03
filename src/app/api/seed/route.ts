import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { STEM_TEMPLATES } from "@/components/editor/latex-snippets";
import { getDb } from "@/db";
import { articles, courses, questions } from "@/db/schema";
import { extractMarkdownSummary } from "@/lib/content-helpers";
import { computeContentHash, parseMarkdownDocument } from "@/lib/markdown";
import { parseQuestionMarkdown } from "@/lib/questions";

const STARTER_COURSES = [
  {
    slug: "math-advanced-reinforce",
    subject: "高等数学",
    stage: "强化",
    title: "高数核心推导与压轴技巧",
    description: "极限展开、中值定理构造、积分不等式与微分方程专题",
    sortOrder: 1,
  },
  {
    slug: "linear-algebra-reinforce",
    subject: "线性代数",
    stage: "强化",
    title: "矩阵秩、特征值与二次型",
    description: "向量组线性相关性、相似对角化与正交变换专题",
    sortOrder: 2,
  },
  {
    slug: "cs-408-ds-reinforce",
    subject: "数据结构",
    stage: "强化",
    title: "408 高频算法与复杂度突破",
    description: "单调栈、树与图论算法、排序与查找核心模板",
    sortOrder: 3,
  },
];

const STARTER_QUESTIONS = [
  {
    slug: "starter-q-math-taylor-limit",
    courseSlug: "math-advanced-reinforce",
    raw: `---
id: starter-q-math-taylor-limit
type: single_choice
subject: 高等数学
source: 数一强化经典
year: 2024
difficulty: medium
tags:
  - 泰勒公式
  - 极限
related_notes:
  - starter-math-taylor
options:
  - key: A
    text: "$\\\\frac{1}{6}$"
  - key: B
    text: "$-\\\\frac{1}{6}$"
  - key: C
    text: "$\\\\frac{1}{2}$"
  - key: D
    text: "$-\\\\frac{1}{2}$"
answer: B
---

求极限 $\\lim_{x \\to 0} \\frac{e^{\\sin x} - e^x}{x^3}$ 的值为（ ）。

<!-- solution: 解法一：提取公因式 + 泰勒展开 -->

先提取 $e^x$，化简差值指数部分：

$$
\\begin{aligned}
\\frac{e^{\\sin x} - e^x}{x^3} &= e^x \\cdot \\frac{e^{\\sin x - x} - 1}{x^3} \\\\
&\\sim \\frac{\\sin x - x}{x^3} \\\\
&= \\frac{\\left(x - \\frac{x^3}{6} + o(x^3)\\right) - x}{x^3} \\to -\\frac{1}{6}
\\end{aligned}
$$

<!-- pitfalls -->

- **常见错因**：在 $e^{\\sin x} - e^x$ 中直接将 $\\sin x$ 替换为 $x$ 导致分子变为 $0$（加减项等价无穷小替换错误）。
`,
  },
  {
    slug: "starter-q-linalg-sym-matrix",
    courseSlug: "linear-algebra-reinforce",
    raw: `---
id: starter-q-linalg-sym-matrix
type: multiple_choice
subject: 线性代数
source: 线代强化专题
year: 2024
difficulty: medium
tags:
  - 实对称矩阵
  - 相似对角化
related_notes:
  - starter-linalg-diagonalization
options:
  - key: A
    text: "实对称矩阵的特征值必为实数"
  - key: B
    text: "实对称矩阵不同特征值对应的特征向量必正交"
  - key: C
    text: "任意 $n$ 阶实矩阵均可相似对角化"
  - key: D
    text: "实对称矩阵必可用正交矩阵相似对角化"
answer:
  - A
  - B
  - D
---

关于 $n$ 阶实对称矩阵 $A$，下列命题中正确的有（ ）。

<!-- explanation -->

实对称矩阵具有三大核心性质：特征值为实数、不同特征值的特征向量正交、且必存在正交矩阵 $Q$ 使得 $Q^T A Q = \\Lambda$。一般实矩阵不一定可对角化（如亏损矩阵），故 C 错误。

<!-- pitfalls -->

- 只有**实对称矩阵**才能保证一定可以**正交**相似对角化；一般方阵可对角化也不一定能正交对角化。
`,
  },
  {
    slug: "starter-q-math-integral-fill",
    courseSlug: "math-advanced-reinforce",
    raw: `---
id: starter-q-math-integral-fill
type: fill_blank
subject: 高等数学
source: 考研数学高频填空
year: 2023
difficulty: easy
tags:
  - 定积分
  - 对称性
answer: "pi/2"
---

计算定积分 $\\int_{-1}^{1} \\left(x^3 \\cos x + \\sqrt{1 - x^2}\\right)\\dx = \\underline{\\qquad}$（用 \`pi\` 表示 $\\pi$，例如 \`pi/2\`）。

<!-- explanation -->

因为 $x^3 \\cos x$ 是 $[-1, 1]$ 上的奇函数，积分值为 $0$；而 $\\int_{-1}^{1} \\sqrt{1-x^2}\\dx$ 表示半径为 $1$ 的上半圆面积，即 $\\frac{\\pi}{2}$。
`,
  },
  {
    slug: "starter-q-math-rolle-proof",
    courseSlug: "math-advanced-reinforce",
    raw: `---
id: starter-q-math-rolle-proof
type: proof
subject: 高等数学
source: 清北真题模拟 / 强化压轴
year: 2024
difficulty: hard
tags:
  - 中值定理
  - 辅助函数
  - 罗尔定理
rubric:
  - step: "将待证结论变形为 f'(x) + 2x f(x) = 0 并识别积分因子"
    score: 4
  - step: "构造辅助函数 F(x) = e^{x^2} f(x) 并验证闭区间连续、开区间可导"
    score: 4
  - step: "验证 F(a) = F(b) = 0 并由罗尔定理完成证明"
    score: 4
---

设 $f(x)$ 在 $[a, b]$ 上连续，在 $(a, b)$ 内可导，且满足 $f(a)=f(b)=0$。证明：存在 $\\xi \\in (a, b)$，使得

$$
f'(\\xi) + 2\\xi f(\\xi) = 0
$$

<!-- solution: 解法一：积分因子构造辅助函数（通法） -->

令 $F(x) = e^{x^2} f(x)$。显然 $F(x)$ 在 $[a, b]$ 上连续，在 $(a, b)$ 内可导，且：

$$
F(a) = e^{a^2} f(a) = 0, \\quad F(b) = e^{b^2} f(b) = 0
$$

由罗尔定理，存在 $\\xi \\in (a, b)$ 使得 $F'(\\xi) = 0$：

$$
e^{\\xi^2}\\left(f'(\\xi) + 2\\xi f(\\xi)\\right) = 0
$$

因为 $e^{\\xi^2} > 0$，故 $f'(\\xi) + 2\\xi f(\\xi) = 0$。

<!-- pitfalls -->

- 必须显式说明 $e^{\\xi^2} > 0$ 才能消去指数因子；且须交代端点连续性与开区间可导性。
`,
  },
  {
    slug: "starter-q-408-monotonic-stack",
    courseSlug: "cs-408-ds-reinforce",
    raw: `---
id: starter-q-408-monotonic-stack
type: algorithm
subject: 数据结构
source: 408 算法压轴训练
year: 2024
difficulty: hard
tags:
  - 408
  - 单调栈
  - 时间复杂度
related_notes:
  - starter-cs-monotonic-stack
rubric:
  - step: "明确思路：使用单调递增栈维护左侧第一个更矮柱子边界"
    score: 5
  - step: "正确处理末尾哨兵 0 弹出所有剩余元素，给出完整无越界代码"
    score: 6
  - step: "正确分析时间复杂度 O(n) 与空间复杂度 O(n)"
    score: 4
---

给定非负整数数组 \`heights\`（长度为 $n$），表示柱状图中各个柱子的高度（每个柱子宽度为 $1$）。请设计高效算法计算柱状图中能够勾勒出的**最大矩形面积**，并分析时空复杂度。

<!-- solution: 解法一：单调递增栈 + 末尾哨兵 -->

维护一个存储下标的单调递增栈。当遍历到更矮柱子 \`heights[i]\` 时，说明栈顶柱子的右边界已确定，将其出栈并计算以它为高的最大矩形面积：

\`\`\`cpp
int largestRectangleArea(vector<int>& heights) {
    heights.push_back(0); // 哨兵强制清栈
    stack<int> st;
    int ans = 0;
    for (int i = 0; i < (int)heights.size(); ++i) {
        while (!st.empty() && heights[st.top()] > heights[i]) {
            int h = heights[st.top()];
            st.pop();
            int left = st.empty() ? -1 : st.top();
            ans = max(ans, h * (i - left - 1));
        }
        st.push(i);
    }
    return ans;
}
\`\`\`

- **时间复杂度**：每个下标入栈、出栈各一次，均摊 $O(n)$。
- **空间复杂度**：栈最多存储 $n$ 个元素，$O(n)$。

<!-- pitfalls -->

- 若不在数组末尾追加 \`0\` 哨兵，循环结束后栈中仍有递增元素未结算面积，容易漏算跨到数组右端的矩形。
`,
  },
];

export async function POST() {
  try {
    const db = getDb();

    for (const course of STARTER_COURSES) {
      await db.insert(courses).values(course).onConflictDoNothing({ target: courses.slug });
    }

    const allCourses = await db.select().from(courses);
    const bySlug = new Map(allCourses.map((c) => [c.slug, c.id]));

    const starterNotes = [
      {
        slug: "starter-math-taylor",
        courseId: bySlug.get("math-advanced-reinforce") ?? null,
        raw: STEM_TEMPLATES[0].content,
      },
      {
        slug: "starter-cs-monotonic-stack",
        courseId: bySlug.get("cs-408-ds-reinforce") ?? null,
        raw: STEM_TEMPLATES[2].content,
      },
      {
        slug: "starter-linalg-diagonalization",
        courseId: bySlug.get("linear-algebra-reinforce") ?? null,
        raw: `---
title: 实对称矩阵正交相似对角化完整步骤
type: note
subject: 线性代数
stage: 强化
chapter: 特征值与二次型
difficulty: medium
tags:
  - 实对称矩阵
  - 正交对角化
  - 施密特正交化
order: 3
---

# 实对称矩阵正交相似对角化

若 $A \\in \\R^{n \\times n}$ 满足 $A^T = A$，则必存在正交矩阵 $Q$（$Q^T Q = E$），使得：

$$
Q^T A Q = \\Lambda = \\operatorname{diag}(\\lambda_1, \\lambda_2, \\dots, \\lambda_n)
$$

## 关键性质与步骤

1. 不同特征值对应的特征向量**天然正交**。
2. $k$ 重特征值必有 $k$ 个线性无关的特征向量（即 $\\operatorname{rank}(\\lambda E - A) = n - k$）。
3. 同一特征值的多个线性无关特征向量需做**施密特正交化**并**单位化**。

> **坑点提示**：最终构造 $Q$ 时，特征向量的排列顺序必须与对角矩阵 $\\Lambda$ 中特征值的顺序严格一致。
`,
      },
    ];

    let insertedNotes = 0;
    for (const item of starterNotes) {
      const existing = await db
        .select({ id: articles.id })
        .from(articles)
        .where(eq(articles.slug, item.slug))
        .limit(1);

      if (existing.length > 0) continue;

      const parsed = parseMarkdownDocument(item.raw);
      const bodyMd = parsed.body.trim();
      await db.insert(articles).values({
        slug: item.slug,
        courseId: item.courseId,
        chapter: parsed.metadata.chapter || "",
        title: parsed.metadata.title,
        summary: extractMarkdownSummary(bodyMd),
        contentMd: bodyMd,
        frontmatter: parsed.metadata,
        tags: parsed.metadata.tags,
        difficulty: parsed.metadata.difficulty,
        sortOrder: typeof parsed.metadata.order === "number" ? parsed.metadata.order : 0,
        contentHash: computeContentHash(item.raw),
        isCompleted: false,
        updatedAt: new Date(),
      });
      insertedNotes++;
    }

    let insertedQuestions = 0;
    for (const qItem of STARTER_QUESTIONS) {
      const existing = await db
        .select({ id: questions.id })
        .from(questions)
        .where(eq(questions.slug, qItem.slug))
        .limit(1);

      if (existing.length > 0) continue;

      const parsedQ = parseQuestionMarkdown(qItem.raw);
      await db.insert(questions).values({
        slug: qItem.slug,
        courseId: bySlug.get(qItem.courseSlug) ?? null,
        questionType: parsedQ.questionType,
        subject: parsedQ.subject,
        source: parsedQ.source,
        year: parsedQ.year,
        stemMd: parsedQ.stemMd,
        optionsJson: parsedQ.optionsJson,
        answerJson: parsedQ.answerJson,
        solutionsMd: parsedQ.solutionsMd,
        rubricJson: parsedQ.rubricJson,
        pitfallsMd: parsedQ.pitfallsMd,
        difficulty: parsedQ.difficulty,
        tags: parsedQ.tags,
        relatedArticleSlugs: parsedQ.relatedArticleSlugs,
        contentHash: computeContentHash(qItem.raw),
        updatedAt: new Date(),
      });
      insertedQuestions++;
    }

    return NextResponse.json({
      ok: true,
      seededCourses: STARTER_COURSES.length,
      insertedNotes,
      insertedQuestions,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to seed starter data";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
