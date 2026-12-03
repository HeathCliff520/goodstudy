export interface StarterCourseSeed {
  slug: string;
  subject: string;
  stage: string;
  title: string;
  description: string;
  sortOrder: number;
}

export const STARTER_COURSES: StarterCourseSeed[] = [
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
