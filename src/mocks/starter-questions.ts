export interface StarterQuestionSeed {
  slug: string;
  courseSlug: string;
  raw: string;
}

export const QUESTION_MD_TEMPLATES = {
  choice: `---
type: single_choice
subject: 高等数学
source: 强化自拟
year: 2025
difficulty: medium
tags:
  - 极限
  - 泰勒公式
options:
  - key: A
    text: "$0$"
  - key: B
    text: "$1$"
  - key: C
    text: "$\\\\frac{1}{2}$"
  - key: D
    text: "$e$"
answer: C
---

求 $\\lim_{x \\to 0} \\frac{1 - \\cos x}{x^2}$ 的值。

<!-- solution: 解法一：等价无穷小 / 泰勒展开 -->

因为 $1 - \\cos x \\sim \\frac{1}{2}x^2$，所以极限为 $\\frac{1}{2}$。

<!-- pitfalls -->

- 注意符号与系数 $\\frac{1}{2}$。
`,
  proof: `---
type: proof
subject: 高等数学
source: 清北压轴训练
year: 2025
difficulty: hard
tags:
  - 中值定理
  - 微分方程
rubric:
  - step: "正确构造辅助函数"
    score: 5
  - step: "严格验证端点与导数条件"
    score: 5
---

在此编写题目题干，支持 $\\begin{aligned} ... \\end{aligned}$ 与 Mermaid 图表。

<!-- solution: 解法一：通法 -->

在此编写完整推导步骤。

<!-- pitfalls -->

- 易错点与边界说明。
`,
};

export const STARTER_QUESTIONS: StarterQuestionSeed[] = [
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
