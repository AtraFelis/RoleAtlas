export type RequirementTypeFilter = 'ALL' | 'REQUIRED' | 'PREFERRED';

export type SeniorityFilter = 'ALL' | 'ENTRY_INTERN' | 'JUNIOR' | 'EXPERIENCED';

export type RequirementType = 'REQUIRED' | 'PREFERRED' | 'UNSPECIFIED';

export type SkillItemType = 'TECH_STACK' | 'COMPETENCY';

export type PostingStatus = 'OPEN' | 'CLOSED' | 'UNAVAILABLE';

export type AtsType = 'GREENHOUSE' | 'LEVER' | 'ASHBY';

export type BatchRunStatus =
  | 'RUNNING'
  | 'COMPLETED'
  | 'PAUSED_RATE_LIMIT'
  | 'FAILED';

export type FeatureKey =
  | 'trends'
  | 'companies'
  | 'experienceGap'
  | 'roleComparison'
  | 'personalGap';

export interface FeatureStatusDto {
  enabled: boolean;
  currentCount: number;
  requiredCount: number;
  reasonCode: string;
}

export interface FeaturesResponse {
  computedAt: string;
  features: Record<FeatureKey, FeatureStatusDto>;
}

export interface SkillCatalogItemDto {
  skillId: number;
  canonicalName: string;
  itemType: SkillItemType;
  aliases: string[];
}

export interface SkillCatalogResponse {
  skills: SkillCatalogItemDto[];
}

export interface RoleSummaryItemDto {
  roleCode: string;
  roleName: string;
  totalPostings: number;
}

export interface RolesResponse {
  defaultRoleCode: string;
  sourceScopeLabel: string;
  windowMonths: number;
  lastCollectedAt: string | null;
  roles: RoleSummaryItemDto[];
}

export interface SampleCompositionDto {
  entryInternCount: number;
  juniorCount: number;
  experiencedCount: number;
  unspecifiedCount: number;
  entryJuniorSharePct: number | null;
}

export interface DemandItemDto {
  skillId: number;
  canonicalName: string;
  postingCount: number;
  percentage: number | null;
  requiredCount: number;
  preferredCount: number;
}

export interface RoleDemandResponse {
  roleCode: string;
  roleName: string;
  requirementType: RequirementTypeFilter;
  appliedSeniority?: SeniorityFilter;
  totalPostings: number;
  excludedUnspecifiedCount?: number;
  lowSampleWarning?: boolean;
  originalTitles: string[];
  lastCollectedAt: string | null;
  sourceScopeLabel: string;
  sampleComposition: SampleCompositionDto;
  techStacks: DemandItemDto[];
  competencies: DemandItemDto[];
}

export interface SourceLinkDto {
  atsType: AtsType;
  url: string;
  active: boolean;
}

export interface EvidencePostingDto {
  postingId: number;
  companyName: string;
  originalTitle: string;
  requirementTypes: RequirementType[];
  originalSpellings: string[];
  sourceLinks: SourceLinkDto[];
  status: PostingStatus;
  evidenceSnippets: string[];
}

export interface EvidenceResponse {
  roleCode: string;
  skillId: number;
  canonicalName: string;
  requirementType: RequirementTypeFilter;
  totalCount: number;
  page: number;
  size: number;
  items: EvidencePostingDto[];
}

export interface HealthResponse {
  status: 'UP' | 'DOWN';
  db: 'UP' | 'DOWN';
  lastBatchStatus: BatchRunStatus | null;
  lastCollectedAt: string | null;
}

export interface ApiErrorResponse {
  code: string;
  message: string;
  status: number;
  timestamp: string;
}

export interface AssociatedSkillDto {
  skillId: number;
  canonicalName: string;
  itemType: SkillItemType;
  coOccurrenceCount: number;
  coOccurrencePct: number;
}

export interface SkillAssociationsResponse {
  roleCode: string;
  roleName: string;
  appliedSeniority: SeniorityFilter;
  roleTotalPostings: number;
  baseSkill: {
    skillId: number;
    canonicalName: string;
    itemType: SkillItemType;
  };
  basePostingCount: number;
  minBasePostings: number;
  sufficientSample: boolean;
  associatedItems: AssociatedSkillDto[];
}

export interface ComparedRoleHeaderDto {
  roleCode: string;
  roleName: string;
  totalPostings: number;
  excludedUnspecifiedCount: number;
  lowSampleWarning: boolean;
}

export interface RoleMetricDto {
  roleCode: string;
  postingCount: number;
  percentage: number | null;
  requiredCount: number;
  preferredCount: number;
}

export interface ComparedSkillItemDto {
  skillId: number;
  canonicalName: string;
  itemType: SkillItemType;
  presentRoleCount: number;
  roleMetrics: RoleMetricDto[];
}

export interface RoleComparisonResponse {
  requirementType: RequirementTypeFilter;
  appliedSeniority: SeniorityFilter;
  roles: ComparedRoleHeaderDto[];
  sampleSkewWarning: boolean;
  commonTechStacks: ComparedSkillItemDto[];
  distinctTechStacks: ComparedSkillItemDto[];
  commonCompetencies: ComparedSkillItemDto[];
  distinctCompetencies: ComparedSkillItemDto[];
}
