import type {
  EvidenceResponse,
  RoleDemandResponse,
  RolesResponse,
} from '../api/types';

export const MOCK_ROLES_RESPONSE: RolesResponse = {
  defaultRoleCode: 'BACKEND',
  sourceScopeLabel: '공개 ATS 테크 기업 표본',
  windowMonths: 6,
  lastCollectedAt: '2026-12-23T06:00:00Z',
  roles: [
    { roleCode: 'BACKEND', roleName: '백엔드', totalPostings: 40 },
    { roleCode: 'FRONTEND', roleName: '프런트엔드', totalPostings: 24 },
    { roleCode: 'FULLSTACK', roleName: '풀스택', totalPostings: 12 },
    { roleCode: 'MOBILE', roleName: '모바일', totalPostings: 8 },
    { roleCode: 'DATA_AI_ML', roleName: '데이터·AI/ML', totalPostings: 18 },
    { roleCode: 'DEVOPS_INFRA', roleName: '데브옵스·인프라', totalPostings: 14 },
    { roleCode: 'SECURITY', roleName: '보안', totalPostings: 5 },
    { roleCode: 'QA_TEST', roleName: 'QA·테스트', totalPostings: 0 },
    { roleCode: 'EMBEDDED_GAME', roleName: '임베디드·게임', totalPostings: 3 },
    { roleCode: 'OTHER', roleName: '기타·미분류', totalPostings: 6 },
  ],
};

export const BACKEND_ALL_DEMAND: RoleDemandResponse = {
  roleCode: 'BACKEND',
  roleName: '백엔드',
  requirementType: 'ALL',
  totalPostings: 40,
  originalTitles: ['Backend Engineer', '서버 개발자', 'Platform Engineer'],
  lastCollectedAt: '2026-12-23T06:00:00Z',
  sourceScopeLabel: '공개 ATS 테크 기업 표본',
  sampleComposition: {
    entryInternCount: 4,
    juniorCount: 6,
    experiencedCount: 22,
    unspecifiedCount: 8,
    entryJuniorSharePct: 25.0,
  },
  techStacks: [
    {
      skillId: 101,
      canonicalName: 'Java',
      postingCount: 16,
      percentage: 40.0,
      requiredCount: 12,
      preferredCount: 4,
    },
    {
      skillId: 102,
      canonicalName: 'PostgreSQL',
      postingCount: 10,
      percentage: 25.0,
      requiredCount: 6,
      preferredCount: 4,
    },
  ],
  competencies: [
    {
      skillId: 201,
      canonicalName: '대규모 트래픽 처리',
      postingCount: 12,
      percentage: 30.0,
      requiredCount: 8,
      preferredCount: 4,
    },
  ],
};

export const BACKEND_REQUIRED_DEMAND: RoleDemandResponse = {
  ...BACKEND_ALL_DEMAND,
  requirementType: 'REQUIRED',
  techStacks: [
    {
      skillId: 101,
      canonicalName: 'Java',
      postingCount: 12,
      percentage: 30.0,
      requiredCount: 12,
      preferredCount: 0,
    },
  ],
  competencies: [
    {
      skillId: 201,
      canonicalName: '대규모 트래픽 처리',
      postingCount: 8,
      percentage: 20.0,
      requiredCount: 8,
      preferredCount: 0,
    },
  ],
};

export const BACKEND_PREFERRED_DEMAND: RoleDemandResponse = {
  ...BACKEND_ALL_DEMAND,
  requirementType: 'PREFERRED',
  techStacks: [
    {
      skillId: 102,
      canonicalName: 'PostgreSQL',
      postingCount: 4,
      percentage: 10.0,
      requiredCount: 0,
      preferredCount: 4,
    },
  ],
  competencies: [],
};

export const FRONTEND_ALL_DEMAND: RoleDemandResponse = {
  roleCode: 'FRONTEND',
  roleName: '프런트엔드',
  requirementType: 'ALL',
  totalPostings: 24,
  originalTitles: ['Frontend Engineer', '웹 프런트엔드 개발자'],
  lastCollectedAt: '2026-12-23T06:00:00Z',
  sourceScopeLabel: '공개 ATS 테크 기업 표본',
  sampleComposition: {
    entryInternCount: 2,
    juniorCount: 4,
    experiencedCount: 14,
    unspecifiedCount: 4,
    entryJuniorSharePct: 25.0,
  },
  techStacks: [
    {
      skillId: 110,
      canonicalName: 'React',
      postingCount: 18,
      percentage: 75.0,
      requiredCount: 15,
      preferredCount: 3,
    },
  ],
  competencies: [
    {
      skillId: 210,
      canonicalName: '웹 성능 최적화',
      postingCount: 9,
      percentage: 37.5,
      requiredCount: 5,
      preferredCount: 4,
    },
  ],
};

export const QA_EMPTY_DEMAND: RoleDemandResponse = {
  roleCode: 'QA_TEST',
  roleName: 'QA·테스트',
  requirementType: 'ALL',
  totalPostings: 0,
  originalTitles: [],
  lastCollectedAt: '2026-12-23T06:00:00Z',
  sourceScopeLabel: '공개 ATS 테크 기업 표본',
  sampleComposition: {
    entryInternCount: 0,
    juniorCount: 0,
    experiencedCount: 0,
    unspecifiedCount: 0,
    entryJuniorSharePct: null,
  },
  techStacks: [],
  competencies: [],
};

export const JAVA_REQUIRED_EVIDENCE_12: EvidenceResponse = {
  roleCode: 'BACKEND',
  skillId: 101,
  canonicalName: 'Java',
  requirementType: 'REQUIRED',
  totalCount: 12,
  page: 0,
  size: 20,
  items: Array.from({ length: 12 }, (_, idx) => ({
    postingId: 1000 + idx,
    companyName: `테크기업 ${idx + 1}`,
    originalTitle: `Backend Engineer ${idx + 1}`,
    requirementTypes: ['REQUIRED'],
    originalSpellings: ['Java 17'],
    sourceLinks:
      idx === 0
        ? [
            {
              atsType: 'GREENHOUSE',
              url: 'https://boards.greenhouse.io/example/jobs/1',
              active: true,
            },
            {
              atsType: 'LEVER',
              url: 'https://jobs.lever.co/example/1',
              active: true,
            },
          ]
        : [
            {
              atsType: 'GREENHOUSE',
              url: `https://boards.greenhouse.io/example/jobs/${idx + 1}`,
              active: idx !== 1,
            },
          ],
    status: idx === 1 ? 'CLOSED' : idx === 2 ? 'UNAVAILABLE' : 'OPEN',
    evidenceSnippets: [],
  })),
};

export const STATUS_MIXED_EVIDENCE_3: EvidenceResponse = {
  roleCode: 'BACKEND',
  skillId: 102,
  canonicalName: 'PostgreSQL',
  requirementType: 'ALL',
  totalCount: 3,
  page: 0,
  size: 20,
  items: [
    {
      postingId: 2001,
      companyName: '알파랩스',
      originalTitle: '데이터 백엔드 엔지니어',
      requirementTypes: ['REQUIRED', 'PREFERRED'],
      originalSpellings: ['PostgreSQL 16'],
      sourceLinks: [
        {
          atsType: 'GREENHOUSE',
          url: 'https://boards.greenhouse.io/alpha/jobs/2001',
          active: true,
        },
      ],
      status: 'OPEN',
      evidenceSnippets: [],
    },
    {
      postingId: 2002,
      companyName: '베타시스템',
      originalTitle: '플랫폼 서버 개발자',
      requirementTypes: ['REQUIRED'],
      originalSpellings: ['Postgres'],
      sourceLinks: [
        {
          atsType: 'LEVER',
          url: 'https://jobs.lever.co/beta/2002',
          active: false,
        },
      ],
      status: 'CLOSED',
      evidenceSnippets: [],
    },
    {
      postingId: 2003,
      companyName: '감마테크',
      originalTitle: '코어 백엔드 개발자',
      requirementTypes: ['PREFERRED'],
      originalSpellings: ['PostgreSQL'],
      sourceLinks: [
        {
          atsType: 'ASHBY',
          url: 'https://jobs.ashbyhq.com/gamma/2003',
          active: false,
        },
      ],
      status: 'UNAVAILABLE',
      evidenceSnippets: ['허용 출처에서 수집한 근거 문장 예시'],
    },
  ],
};
