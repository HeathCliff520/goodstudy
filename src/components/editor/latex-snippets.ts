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
