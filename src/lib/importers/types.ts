export type ImportTargetKind = "article" | "question";
export type DuplicatePolicy = "skip" | "overwrite" | "keep_both";

export interface StagedImportItem {
  uid: string;
  targetKind: ImportTargetKind;
  sourceFile: string;
  title: string;
  subject: string;
  stage: string;
  chapter: string;
  difficulty: "easy" | "medium" | "hard";
  tags: string[];
  questionType?: string;
  rawMd: string;
  contentHash: string;
  duplicateStatus?: "new" | "same" | "conflict";
  existingId?: number;
}

export interface TabularPreview {
  filename: string;
  headers: string[];
  rows: Record<string, string>[];
}

export interface TabularColumnMapping {
  targetKind: ImportTargetKind;
  subjectFallback: string;
  titleOrStemCol: string;
  optionsCol?: string;
  optionACol?: string;
  optionBCol?: string;
  optionCCol?: string;
  optionDCol?: string;
  answerCol?: string;
  solutionCol?: string;
  subjectCol?: string;
  typeCol?: string;
  difficultyCol?: string;
  tagsCol?: string;
}
