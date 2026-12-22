export type RoleId = 'all' | 'backend' | 'frontend' | 'data' | 'devops';

export type ExperienceId = 'all' | 'junior' | 'senior';

export type ThemeId =
  | 'forest-ochre'
  | 'forest-dark'
  | 'lavender-press'
  | 'newsprint'
  | 'night-edition'
  | 'gazette-mono'
  | 'swiss-poster'
  | 'riso-pastel';

export interface ThemePreviewPalette {
  headerBg: string;
  headerLine: string;
  canvasBg: string;
  titleLine: string;
  bars: [string, string, string];
  swatches: [string, string, string, string, string, string];
}

export interface ThemeCatalogItem {
  id: ThemeId;
  name: string;
  description: string;
  isDefault?: boolean;
  isDark?: boolean;
  preview: ThemePreviewPalette;
}

export type StackMode = 'all' | 'required' | 'preferred';

export type CompareView = 'chart' | 'matrix';

export type RequirementType = '필수' | '우대';

export type ReqFilter = 'all' | RequirementType;

export type LearningStage = 1 | 2 | 3;

export type KeywordSortKey =
  | 'keyword'
  | 'requirementType'
  | 'frequencyPct'
  | 'requiredSharePct'
  | 'juniorPct'
  | 'seniorPct'
  | 'trendDelta';

export type SortDirection = 'asc' | 'desc';

export interface DatasetMeta {
  datasetLabel: string;
  periodLabel: string;
  totalPostings: number;
  companyCount: number;
  regions: string;
}

export interface ExperienceLevel {
  id: ExperienceId;
  label: string;
  shortLabel: string;
}

export interface RoleInfo {
  id: RoleId;
  label: string;
  shortLabel: string;
  aliases: string[];
  postings: number;
  juniorPostings: number;
  seniorPostings: number;
  avgSkillsPerPost: number;
  leadSkill: string;
  leadSkillPct: number;
  description: string;
  juniorTakeaway: string;
  seniorTakeaway: string;
}

export interface StackItem {
  name: string;
  category: string;
  stage: LearningStage;
  comboWith: string[];
  totalPct: number;
  requiredPct: number;
  preferredPct: number;
  mentions: number;
  juniorPct: number;
  seniorPct: number;
  trendDelta: number;
  summary: string;
  actionTip: string;
}

export interface CompareItem {
  name: string;
  domain: string;
  juniorPct: number;
  seniorPct: number;
  juniorExpectation: string;
  seniorExpectation: string;
}

export interface KeywordRow {
  id: string;
  keyword: string;
  role: Exclude<RoleId, 'all'>;
  roleLabel: string;
  category: string;
  requirementType: RequirementType;
  frequencyPct: number;
  requiredSharePct: number;
  mentions: number;
  juniorPct: number;
  seniorPct: number;
  trendDelta: number;
  relatedSkills: string[];
  sampleCompanyTypes: string;
  sampleSnippets: string[];
}

export interface CrossRoleSkillMatch {
  name: string;
  subLabel: string;
}

export interface RecommendationResult {
  totalCount: number;
  ownedCount: number;
  readinessPct: number;
  top3: StackItem[];
}

export interface TooltipPayload {
  title: string;
  body: string;
  meta?: string;
  x: number;
  y: number;
}

export interface ToastItem {
  id: number;
  message: string;
}
