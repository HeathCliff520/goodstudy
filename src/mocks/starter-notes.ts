export interface StarterTemplate {
  id: string;
  name: string;
  content: string;
}

export interface StarterNoteSeed {
  slug: string;
  courseSlug: string;
  raw: string;
}

export const STEM_TEMPLATES: StarterTemplate[] = [
  {
    id: "math-taylor",
    name: "高数推导笔记",
    content: `---
title: 泰勒公式与麦克劳林展开在极限计算中的边界处理
type: note
subject: 高等数学
stage: 强化
chapter: 一元函数微分学
difficulty: hard
tags:
  - 泰勒公式
  - 极限
  - 阶数匹配
order: 8
---

# 泰勒公式与麦克劳林展开

处理 $\\frac{0}{0}$ 型极限时，核心原则是**“分子分母同阶展开，加减项不抵消至零”**。支持常用宏如 $\\R$、$\\E$、$\\dx$。

$$
\\begin{aligned}
\\sin x &= x - \\frac{x^3}{3!} + o(x^3) \\\\
\\tan x &= x + \\frac{x^3}{3} + o(x^3) \\\\
\\ln(1+x) &= x - \\frac{x^2}{2} + \\frac{x^3}{3} + o(x^3)
\\end{aligned}
$$

> **坑点提示**：遇到复合函数如 $e^{\\sin x} - e^x$，不可直接用 $\\sin x \\sim x$ 替换，须先提取公因式 $e^x(e^{\\sin x - x} - 1)$ 再展开。

\`\`\`mermaid
flowchart LR
    A["判断极限类型 0/0"] --> B["观察分母最低次幂 k"]
    B --> C["分子各项展开至 x^k + o(x^k)"]
    C --> D{"首项是否抵消?"}
    D -- 是 --> E["提高展开阶数至 k+1 或 k+2"]
    D -- 否 --> F["提取主部求比值"]
\`\`\`
`,
  },
  {
    id: "proof-question",
    name: "清北证明题模板",
    content: `---
title: 构造积分因子辅助函数证明微分等式
type: question
subject: 高等数学
stage: 冲刺
source: 清北真题模拟 / 强化压轴
year: 2024
difficulty: hard
tags:
  - 中值定理
  - 辅助函数
  - 罗尔定理
rubric:
  - step: 根据待证等式变形为 f'(x) + g(x)f(x) = 0 形式
    score: 4
  - step: 构造积分因子型辅助函数 F(x) = e^{G(x)}f(x)
    score: 4
  - step: 验证区间端点条件并应用罗尔定理
    score: 4
---

设 $f(x)$ 在 $[a, b]$ 上连续，在 $(a, b)$ 内可导，且满足 $f(a)=f(b)=0$。证明：存在 $\\xi \\in (a, b)$，使得

$$
f'(\\xi) + 2\\xi f(\\xi) = 0
$$

<!-- solution: 解法一：辅助函数法（通法） -->

令 $F(x) = e^{x^2} f(x)$。由已知条件，$F(x)$ 在 $[a, b]$ 上连续，在 $(a, b)$ 内可导，且：

$$
F(a) = e^{a^2} f(a) = 0, \\quad F(b) = e^{b^2} f(b) = 0
$$

由罗尔定理，存在 $\\xi \\in (a, b)$ 使得 $F'(\\xi) = 0$，即：

$$
e^{\\xi^2}\\left(f'(\\xi) + 2\\xi f(\\xi)\\right) = 0 \\implies f'(\\xi) + 2\\xi f(\\xi) = 0
$$

<!-- pitfalls -->

- **常见错因**：直接死记辅助函数模板而未验证端点连续性，或忘记说明 $e^{\\xi^2} > 0$。
`,
  },
  {
    id: "cs-408-algo",
    name: "408 算法与复杂度",
    content: `---
title: 单调栈求柱状图最大矩形与复杂度证明
type: note
subject: 数据结构
stage: 强化
chapter: 栈与队列
difficulty: medium
tags:
  - 408
  - 单调栈
  - 均摊复杂度
---

# 单调栈核心思想

每个元素最多**入栈一次、出栈一次**，因此总时间复杂度为 $O(n)$。

| 算法策略 | 时间复杂度 | 空间复杂度 | 适用场景 |
| :--- | :--- | :--- | :--- |
| 暴力左右扩展 | $O(n^2)$ | $O(1)$ | 小规模验证 |
| 单调递增栈 | $O(n)$ | $O(n)$ | 下一个更小/更大元素 |

\`\`\`cpp
int largestRectangleArea(vector<int>& heights) {
    heights.push_back(0);
    stack<int> st;
    int ans = 0;
    for (int i = 0; i < (int)heights.size(); ++i) {
        while (!st.empty() && heights[st.top()] > heights[i]) {
            int h = heights[st.top()];
            st.pop();
            int w = st.empty() ? i : i - st.top() - 1;
            ans = max(ans, h * w);
        }
        st.push(i);
    }
    return ans;
}
\`\`\`
`,
  },
];

export const STARTER_NOTES: StarterNoteSeed[] = [
  {
    slug: "starter-math-taylor",
    courseSlug: "math-advanced-reinforce",
    raw: STEM_TEMPLATES[0].content,
  },
  {
    slug: "starter-cs-monotonic-stack",
    courseSlug: "cs-408-ds-reinforce",
    raw: STEM_TEMPLATES[2].content,
  },
  {
    slug: "starter-linalg-diagonalization",
    courseSlug: "linear-algebra-reinforce",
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
