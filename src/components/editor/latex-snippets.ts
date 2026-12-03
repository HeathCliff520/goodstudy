export interface EditorSnippet {
  id: string;
  label: string;
  description: string;
  text: string;
  /** Optional cursor offset relative to the end of inserted text */
  cursorBackOffset?: number;
}

export const STEM_SNIPPETS: EditorSnippet[] = [
  {
    id: "inline-math",
    label: "$x$",
    description: "插入行内公式",
    text: "$  $",
    cursorBackOffset: 2,
  },
  {
    id: "block-math",
    label: "$$",
    description: "插入独立公式块",
    text: "\n$$\n\n$$\n",
    cursorBackOffset: 4,
  },
  {
    id: "align",
    label: "align",
    description: "多行对齐推导",
    text: "\n$$\n\\begin{aligned}\nf(x) &= a \\\\\n&= b\n\\end{aligned}\n$$\n",
  },
  {
    id: "matrix",
    label: "矩阵",
    description: "插入 bmatrix 矩阵",
    text: "\n$$\nA = \\begin{bmatrix}\na_{11} & a_{12} \\\\\na_{21} & a_{22}\n\\end{bmatrix}\n$$\n",
  },
  {
    id: "cases",
    label: "分段",
    description: "插入分段函数",
    text: "\n$$\nf(x) = \\begin{cases}\nx^2, & x \\ge 0 \\\\\n0, & x < 0\n\\end{cases}\n$$\n",
  },
  {
    id: "integral",
    label: "∫",
    description: "定积分",
    text: "\\int_{a}^{b} f(x)\\dx",
  },
  {
    id: "limit",
    label: "lim",
    description: "极限表达式",
    text: "\\lim_{x \\to 0} \\frac{f(x)}{x}",
  },
  {
    id: "mermaid",
    label: "Mermaid",
    description: "插入流程图",
    text: "\n```mermaid\nflowchart TD\n    A[\"条件分析\"] --> B{\"是否满足定理条件?\"}\n    B -- 是 --> C[\"得出结论\"]\n    B -- 否 --> D[\"补充边界讨论\"]\n```\n",
  },
  {
    id: "pitfall",
    label: "坑点",
    description: "插入易错提示",
    text: "\n> **坑点提示**：注意验证区间端点连续性与边界条件。\n",
  },
  {
    id: "solution",
    label: "解法分隔",
    description: "插入多解法标记",
    text: "\n<!-- solution: 解法二 -->\n\n",
  },
];

export interface StarterTemplate {
  id: string;
  name: string;
  content: string;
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
