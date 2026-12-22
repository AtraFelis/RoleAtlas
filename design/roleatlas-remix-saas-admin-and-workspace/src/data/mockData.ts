/* ==========================================================================
   RoleAtlas — 한국 IT 채용 공고 기반 더미(Mock) 요구 역량 데이터셋
   최근 30일 국내 IT·플랫폼·핀테크·B2B SaaS 채용 공고 480건 분석 모델
   직무: 전체(all), 백엔드(backend), 프론트엔드(frontend), 데이터(data), DevOps(devops)
   ※ 추후 실제 API 연동 시 이 파일의 상수/조회 함수를 API 응답으로 교체하면 됩니다.
   ========================================================================== */

import type {
  CompareItem,
  DatasetMeta,
  ExperienceId,
  ExperienceLevel,
  KeywordRow,
  LearningStage,
  RoleId,
  RoleInfo,
  StackItem,
} from '../types/roleAtlas';

export const META: DatasetMeta = {
  datasetLabel: '국내 IT 채용 공고 가상 집계',
  periodLabel: '2026년 11월~12월 (최근 30일)',
  totalPostings: 480,
  companyCount: 164,
  regions: '판교 · 강남 · 여의도 · 성수 · 원격',
};

/* ==========================================================================
   [추천 직군 슬롯 정책 — 고정값 아님]
   상단 필터 바의 '전체' 옆 4개 직군 탭은 고정된 목록이 아니라,
   사용자 기반으로 동적 추천되어 채워지는 슬롯(RECOMMENDED_ROLE_SLOT_COUNT = 4)입니다.
   - 로그인 상태: 사용자 프로필·관심 직군·지원/열람 이력 기반 추천 API 응답으로 교체
   - 비로그인 상태: 쿠키(ra_role_affinity) 또는 로컬 스토리지의 직군 탐색·검색 빈도 기반 추천
   - 초기 방문(Cold Start): 아래 DEFAULT_RECOMMENDED_ROLE_IDS를 기본 폴백으로 사용
   ========================================================================== */
export const RECOMMENDED_ROLE_SLOT_COUNT = 4;
export const DEFAULT_RECOMMENDED_ROLE_IDS: Array<Exclude<RoleId, 'all'>> = [
  'backend',
  'frontend',
  'data',
  'devops',
];

export const EXPERIENCE_LEVELS: ExperienceLevel[] = [
  { id: 'all', label: '전체 연차', shortLabel: '전체' },
  { id: 'junior', label: '신입 (0~2년)', shortLabel: '신입' },
  { id: 'senior', label: '경력 (3년+)', shortLabel: '경력' },
];

export const STAGE_LABELS: Record<LearningStage, string> = {
  1: '1단계 · 필수 핵심',
  2: '2단계 · 실무 확장',
  3: '3단계 · 차별화 우대',
};

export const ROLES: RoleInfo[] = [
  {
    id: 'all',
    label: '전체',
    shortLabel: '전체 직무',
    aliases: ['전체', 'all', '모든 직군', '개발', 'IT', '풀스택'],
    postings: 480,
    juniorPostings: 132,
    seniorPostings: 348,
    avgSkillsPerPost: 6.8,
    leadSkill: 'AWS / 클라우드',
    leadSkillPct: 68,
    description:
      '국내 IT 기업 채용 공고 480건에서 추출한 백엔드·프론트엔드·데이터·DevOps 전 직무의 핵심 기술 및 경력별 요구 역량 분포입니다.',
    juniorTakeaway:
      '신입(0~2년) 공고는 언어 기본기(Java·TypeScript·Python), SQL 쿼리 작성, Git 협업과 REST API 이해도를 핵심 평가 기준으로 제시합니다.',
    seniorTakeaway:
      '경력(3년+) 공고는 대용량 트래픽·데이터 파이프라인 설계, Kubernetes·클라우드 운영, 관측성(Observability) 및 아키텍처 주도 경험의 요구 비중이 40%p 이상 높습니다.',
  },
  {
    id: 'backend',
    label: '백엔드',
    shortLabel: '백엔드 개발',
    aliases: [
      '백엔드',
      'backend',
      'be',
      '서버',
      'server',
      'java',
      '자바',
      'spring',
      '스프링',
      'kotlin',
      '코틀린',
      'node',
      'api',
    ],
    postings: 168,
    juniorPostings: 44,
    seniorPostings: 124,
    avgSkillsPerPost: 7.4,
    leadSkill: 'Java / Spring Boot',
    leadSkillPct: 84,
    description:
      '국내 백엔드 공고 168건 분석 결과 Java·Spring Boot와 RDBMS가 여전히 표준이며, 경력직에서는 Kotlin·Kafka·분산 캐시(Redis)와 대용량 트래픽 처리 역량이 뚜렷하게 분화됩니다.',
    juniorTakeaway:
      '신입 백엔드 공고는 Java/Spring Boot 기반 CRUD 설계, JPA 활용, MySQL 인덱스·트랜잭션 이해와 테스트 코드 작성 역량을 가장 빈번히 요구합니다.',
    seniorTakeaway:
      '경력 백엔드 공고는 Kafka 이벤트 기반 아키텍처(+46%p), MSA 분산 트랜잭션 설계(+44%p), 장애 복구 및 성능 튜닝 경험이 핵심 변별 요소로 작용합니다.',
  },
  {
    id: 'frontend',
    label: '프론트엔드',
    shortLabel: '프론트엔드 개발',
    aliases: [
      '프론트엔드',
      '프론트',
      'frontend',
      'fe',
      '웹',
      'web',
      'react',
      '리액트',
      'typescript',
      '타입스크립트',
      'nextjs',
      'ui',
    ],
    postings: 126,
    juniorPostings: 42,
    seniorPostings: 84,
    avgSkillsPerPost: 6.5,
    leadSkill: 'TypeScript',
    leadSkillPct: 92,
    description:
      '국내 프론트엔드 공고 126건에서 TypeScript와 React는 사실상 필수 요건으로 자리 잡았으며, Next.js(SSR/App Router)·성능 최적화·디자인 시스템 구축 경험이 경력 우대 핵심입니다.',
    juniorTakeaway:
      '신입 프론트엔드 공고는 TypeScript·React 컴포넌트 설계, 모던 CSS/반응형 레이아웃, REST API 연동과 비동기 상태 처리 역량에 집중되어 있습니다.',
    seniorTakeaway:
      '경력 프론트엔드 공고는 Core Web Vitals 성능 최적화(+49%p), 디자인 시스템·모노레포 아키텍처(+42%p), E2E 테스트 자동화 및 접근성 기준 수립 경험이 크게 증가합니다.',
  },
  {
    id: 'data',
    label: '데이터',
    shortLabel: '데이터 엔지니어·사이언스',
    aliases: [
      '데이터',
      'data',
      'de',
      'da',
      'ds',
      '데이터 엔지니어',
      '데이터 분석',
      '사이언티스트',
      'ai',
      'ml',
      '머신러닝',
      'python',
      '파이썬',
      'sql',
      'spark',
    ],
    postings: 102,
    juniorPostings: 28,
    seniorPostings: 74,
    avgSkillsPerPost: 6.9,
    leadSkill: 'Python',
    leadSkillPct: 94,
    description:
      '국내 데이터 직무 공고 102건(데이터 엔지니어·애널리스트·ML)에서는 Python과 SQL이 공통 필수 기반이며, Airflow·Spark·dbt 기반의 배치/실시간 파이프라인 운영 경험이 경력 핵심입니다.',
    juniorTakeaway:
      '신입 데이터 공고는 Python 데이터 전처리, 고난도 SQL 지표 추출, BI 대시보드 시각화(Tableau/Looker)와 A/B 테스트 통계 기초를 중점적으로 확인합니다.',
    seniorTakeaway:
      '경력 데이터 공고는 Spark 대용량 분산 처리(+48%p), Airflow/dbt 데이터 거버넌스 및 모델링(+43%p), 실시간 스트리밍 파이프라인과 비용 최적화 역량을 강력히 요구합니다.',
  },
  {
    id: 'devops',
    label: 'DevOps',
    shortLabel: 'DevOps · SRE · 클라우드',
    aliases: [
      'devops',
      '데브옵스',
      'sre',
      '인프라',
      'infra',
      '클라우드',
      'cloud',
      'aws',
      'kubernetes',
      '쿠버네티스',
      'k8s',
      'terraform',
      '플랫폼 엔지니어',
    ],
    postings: 84,
    juniorPostings: 18,
    seniorPostings: 66,
    avgSkillsPerPost: 7.2,
    leadSkill: 'Kubernetes',
    leadSkillPct: 88,
    description:
      '국내 DevOps·SRE 공고 84건은 경력 채용 비중(78.6%)이 가장 높으며, Kubernetes·AWS·Terraform(IaC)·CI/CD 자동화와 Prometheus/Grafana 기반 관측성 구축이 필수 스택을 이룹니다.',
    juniorTakeaway:
      '신입 DevOps 공고는 Linux 시스템 기초, Docker 컨테이너 패키징, AWS 핵심 서비스(EC2/VPC/RDS)와 GitHub Actions 기반 CI/CD 파이프라인 이해를 우선 확인합니다.',
    seniorTakeaway:
      '경력 DevOps 공고는 멀티 클러스터 Kubernetes 운영(+47%p), Terraform 대규모 IaC 모듈화(+44%p), SLO/에러 버짓 기반 장애 대응 및 보안 컴플라이언스(ISMS-P) 경험이 핵심입니다.',
  },
];

/* 섹션 1 & 맞춤 추천: 직무별 핵심 기술 스택 (단계·연관 조합·실무 가이드 포함) */
export const STACK_FREQUENCIES: Record<RoleId, StackItem[]> = {
  all: [
    { name: 'AWS / 클라우드', category: '인프라', stage: 2, comboWith: ['Docker', 'CI/CD 자동화', 'Kubernetes'], totalPct: 68, requiredPct: 42, preferredPct: 26, mentions: 326, juniorPct: 38, seniorPct: 79, trendDelta: 3.4, summary: '전 직무 공통 배포·운영 환경 표준', actionTip: '개인 프로젝트 배포를 EC2·RDS·S3 기반으로 직접 구성해 보면 실무 이해도가 크게 높아집니다.' },
    { name: 'Git / 협업 워크플로우', category: '협업', stage: 1, comboWith: ['CI/CD 자동화', '코드 리뷰'], totalPct: 65, requiredPct: 58, preferredPct: 7, mentions: 312, juniorPct: 76, seniorPct: 61, trendDelta: 0.4, summary: 'PR 기반 코드 리뷰 및 브랜치 전략', actionTip: '이슈 단위 브랜치 분기와 PR 템플릿·리뷰 기록을 포트폴리오에 남겨두면 좋습니다.' },
    { name: 'Python', category: '언어', stage: 1, comboWith: ['SQL', 'PyTorch', 'FastAPI'], totalPct: 54, requiredPct: 36, preferredPct: 18, mentions: 259, juniorPct: 50, seniorPct: 56, trendDelta: 4.8, summary: '데이터·AI·백엔드·자동화 전반 활용', actionTip: '데이터 처리 스크립트나 간단한 비동기 API까지 확장해 두면 직무 전환 폭이 넓어집니다.' },
    { name: 'Docker / 컨테이너', category: '인프라', stage: 2, comboWith: ['AWS / 클라우드', 'Kubernetes', 'CI/CD 자동화'], totalPct: 52, requiredPct: 31, preferredPct: 21, mentions: 250, juniorPct: 29, seniorPct: 61, trendDelta: 2.9, summary: '개발·배포 환경 표준화 및 컨테이너 운영', actionTip: '멀티스테이지 Dockerfile과 Docker Compose로 로컬·운영 환경 일치를 경험해 보세요.' },
    { name: 'SQL (MySQL·PostgreSQL)', category: '데이터베이스', stage: 1, comboWith: ['Java / Spring Boot', 'Python'], totalPct: 51, requiredPct: 43, preferredPct: 8, mentions: 245, juniorPct: 54, seniorPct: 50, trendDelta: 0.8, summary: '관계형 데이터 모델링 및 쿼리 튜닝', actionTip: '복합 인덱스와 실행 계획(EXPLAIN) 해석 능력을 갖추면 백엔드·데이터 공고 모두 유리합니다.' },
    { name: 'TypeScript', category: '언어', stage: 1, comboWith: ['React / Next.js', 'Node.js'], totalPct: 41, requiredPct: 33, preferredPct: 8, mentions: 197, juniorPct: 47, seniorPct: 39, trendDelta: 5.1, summary: '프론트엔드 필수 및 풀스택·Node 확산', actionTip: 'API 응답 스키마 타입 정의와 제네릭 활용으로 런타임 오류를 줄인 사례를 준비해 보세요.' },
    { name: 'Java / Spring Boot', category: '백엔드', stage: 1, comboWith: ['SQL', 'JPA / QueryDSL', 'Redis'], totalPct: 38, requiredPct: 32, preferredPct: 6, mentions: 182, juniorPct: 36, seniorPct: 39, trendDelta: -0.6, summary: '국내 대형 플랫폼·핀테크 백엔드 주력', actionTip: '계층형 구조와 트랜잭션 경계 설계, 통합 테스트 작성을 기본 역량으로 다져두세요.' },
    { name: 'Kubernetes', category: '인프라', stage: 3, comboWith: ['Docker / 컨테이너', 'AWS / 클라우드', 'Terraform'], totalPct: 36, requiredPct: 18, preferredPct: 18, mentions: 173, juniorPct: 11, seniorPct: 46, trendDelta: 4.2, summary: 'MSA 오케스트레이션 및 무중단 배포', actionTip: 'Deployment·Service·Ingress 흐름과 헬스체크 기반 롤링 업데이트 원리를 익혀두세요.' },
    { name: 'CI/CD 자동화', category: '운영', stage: 2, comboWith: ['Docker / 컨테이너', 'Git', 'AWS / 클라우드'], totalPct: 34, requiredPct: 19, preferredPct: 15, mentions: 163, juniorPct: 18, seniorPct: 40, trendDelta: 2.6, summary: 'GitHub Actions·Jenkins·ArgoCD 파이프라인', actionTip: '테스트 자동 실행 → 컨테이너 빌드 → 자동 배포 파이프라인을 직접 연결해 보세요.' },
    { name: 'React / Next.js', category: '프론트엔드', stage: 1, comboWith: ['TypeScript', 'TanStack Query', 'Tailwind CSS'], totalPct: 31, requiredPct: 25, preferredPct: 6, mentions: 149, juniorPct: 39, seniorPct: 28, trendDelta: 3.1, summary: '국내 웹 프론트엔드 사실상 표준 조합', actionTip: 'SSR·캐싱 전략과 컴포넌트 재사용 설계를 중심으로 실전 화면을 완성해 보세요.' },
  ],
  backend: [
    { name: 'Java / Spring Boot', category: '프레임워크', stage: 1, comboWith: ['MySQL / PostgreSQL', 'JPA / QueryDSL'], totalPct: 84, requiredPct: 74, preferredPct: 10, mentions: 141, juniorPct: 86, seniorPct: 83, trendDelta: -0.5, summary: '국내 백엔드 채용 공고 최다 요구 스택', actionTip: 'REST API 설계, 예외 처리 표준화, Spring 트랜잭션 전파 원리를 탄탄히 다져야 합니다.' },
    { name: 'MySQL / PostgreSQL', category: '데이터베이스', stage: 1, comboWith: ['Java / Spring Boot', 'JPA / QueryDSL', 'Redis'], totalPct: 81, requiredPct: 71, preferredPct: 10, mentions: 136, juniorPct: 82, seniorPct: 81, trendDelta: 1.2, summary: '인덱스 설계, 실행 계획 분석 및 트랜잭션', actionTip: '실행 계획(EXPLAIN)으로 슬로우 쿼리를 개선하고 동시성 락 경합을 해결한 경험이 강력합니다.' },
    { name: 'JPA / QueryDSL', category: 'ORM', stage: 1, comboWith: ['Java / Spring Boot', 'MySQL / PostgreSQL'], totalPct: 73, requiredPct: 55, preferredPct: 18, mentions: 123, juniorPct: 77, seniorPct: 71, trendDelta: 1.8, summary: '도메인 주도 영속성 계층 및 동적 쿼리', actionTip: 'N+1 조회 최적화, Fetch Join·배치 사이즈 튜닝과 동적 필터 쿼리 설계를 익혀두세요.' },
    { name: 'AWS 클라우드', category: '인프라', stage: 2, comboWith: ['Docker / Kubernetes', 'MySQL / PostgreSQL'], totalPct: 70, requiredPct: 41, preferredPct: 29, mentions: 118, juniorPct: 43, seniorPct: 80, trendDelta: 2.4, summary: 'EC2·RDS·ECS·SQS·S3 기반 프로덕션 운영', actionTip: 'RDS·S3·SQS를 연동해 실서비스와 유사한 배포 및 로그 수집 환경을 구성해 보세요.' },
    { name: 'Redis', category: '캐시·인메모리', stage: 2, comboWith: ['MySQL / PostgreSQL', 'Kafka / 메시징'], totalPct: 64, requiredPct: 33, preferredPct: 31, mentions: 108, juniorPct: 34, seniorPct: 75, trendDelta: 3.5, summary: '분산 락, 세션 캐싱 및 트래픽 병목 해소', actionTip: '조회 캐싱 전략(Look-Aside)과 Redisson 분산 락으로 재고·선착순 동시성을 다뤄보세요.' },
    { name: 'Kotlin', category: '언어', stage: 3, comboWith: ['Java / Spring Boot', 'JPA / QueryDSL'], totalPct: 58, requiredPct: 28, preferredPct: 30, mentions: 97, juniorPct: 36, seniorPct: 66, trendDelta: 6.4, summary: '플랫폼·핀테크 신규 서비스 전환 급증', actionTip: '기존 Spring Boot 프로젝트 일부를 Kotlin으로 작성해 Null 안전성과 코루틴 기초를 보여주세요.' },
    { name: 'Kafka / 메시징', category: '분산 처리', stage: 3, comboWith: ['MSA / 분산 아키텍처', 'Redis'], totalPct: 54, requiredPct: 21, preferredPct: 33, mentions: 91, juniorPct: 18, seniorPct: 67, trendDelta: 5.2, summary: '비동기 이벤트 파이프라인 및 MSA 결합도 완화', actionTip: '주문·알림 분리 같은 비동기 이벤트 흐름과 컨슈머 재처리(DLQ)·멱등성 설계를 정리해 두세요.' },
    { name: 'Docker / Kubernetes', category: '컨테이너', stage: 2, comboWith: ['AWS 클라우드', 'MSA / 분산 아키텍처'], totalPct: 51, requiredPct: 22, preferredPct: 29, mentions: 86, juniorPct: 25, seniorPct: 60, trendDelta: 2.9, summary: '컨테이너 기반 서비스 배포 및 스케일링', actionTip: 'Spring Boot 이미지를 경량화하고 컨테이너 헬스체크·환경변수 분리 배포를 경험해 보세요.' },
    { name: 'MSA / 분산 아키텍처', category: '아키텍처', stage: 3, comboWith: ['Kafka / 메시징', 'Docker / Kubernetes'], totalPct: 46, requiredPct: 19, preferredPct: 27, mentions: 77, juniorPct: 14, seniorPct: 58, trendDelta: 3.1, summary: '도메인 경계 설계 및 장애 격리 패턴', actionTip: '서킷브레이커, 장애 전파 차단, 분산 트레이싱 관점에서 서비스 분리 기준을 설명할 수 있어야 합니다.' },
    { name: 'Python / FastAPI · Node.js', category: '서브 런타임', stage: 3, comboWith: ['AWS 클라우드', 'Docker / Kubernetes'], totalPct: 34, requiredPct: 17, preferredPct: 17, mentions: 57, juniorPct: 32, seniorPct: 35, trendDelta: 4.9, summary: 'AI 백엔드·BFF 및 빠른 프로토타이핑 수요', actionTip: 'AI 기능 연동이나 경량 BFF 서버를 FastAPI·NestJS로 구축해 두면 스타트업 공고에 강점이 됩니다.' },
  ],
  frontend: [
    { name: 'TypeScript', category: '언어', stage: 1, comboWith: ['React', 'Next.js (SSR · App Router)'], totalPct: 92, requiredPct: 85, preferredPct: 7, mentions: 116, juniorPct: 88, seniorPct: 94, trendDelta: 4.3, summary: '정적 타입 기반 대규모 프론트엔드 필수 요건', actionTip: '엄격 모드(strict)에서 API 타입 추론과 제네릭 컴포넌트 설계를 자연스럽게 다뤄야 합니다.' },
    { name: 'React', category: '라이브러리', stage: 1, comboWith: ['TypeScript', 'TanStack Query / 상태관리'], totalPct: 90, requiredPct: 84, preferredPct: 6, mentions: 113, juniorPct: 90, seniorPct: 89, trendDelta: 0.9, summary: '국내 웹 서비스 프론트엔드 핵심 프레임워크', actionTip: '렌더링 최적화, 커스텀 훅 분리, 에러 바운더리 설계까지 실전 패턴으로 정리해 두세요.' },
    { name: 'Next.js (SSR · App Router)', category: '프레임워크', stage: 2, comboWith: ['TypeScript', 'React', '웹 성능 최적화 (CWV)'], totalPct: 74, requiredPct: 48, preferredPct: 26, mentions: 93, juniorPct: 64, seniorPct: 79, trendDelta: 6.8, summary: 'SEO·서버 컴포넌트·풀스택 렌더링 표준화', actionTip: '서버/클라이언트 컴포넌트 경계 설계와 캐싱(ISR/Revalidate) 전략을 프로젝트에 적용해 보세요.' },
    { name: 'TanStack Query / 상태관리', category: '상태 관리', stage: 2, comboWith: ['React', 'TypeScript'], totalPct: 69, requiredPct: 45, preferredPct: 24, mentions: 87, juniorPct: 57, seniorPct: 75, trendDelta: 5.4, summary: '서버 상태 캐싱(React Query) 및 Zustand·Recoil', actionTip: '서버 상태와 UI 전역 상태를 분리하고 낙관적 업데이트·캐시 무효화를 구현해 보세요.' },
    { name: 'HTML / CSS · Tailwind CSS', category: '스타일링', stage: 1, comboWith: ['React', '웹 접근성 / 크로스브라우징'], totalPct: 67, requiredPct: 56, preferredPct: 11, mentions: 84, juniorPct: 79, seniorPct: 61, trendDelta: 3.7, summary: '반응형 UI, 시맨틱 마크업 및 유틸리티 스타일', actionTip: '반응형 브레이크포인트, 다크/라이트 토큰 체계, 시맨틱 마크업을 꼼꼼히 챙기세요.' },
    { name: '웹 성능 최적화 (CWV)', category: '최적화', stage: 3, comboWith: ['Next.js (SSR · App Router)', 'Webpack / Vite · 모노레포'], totalPct: 58, requiredPct: 24, preferredPct: 34, mentions: 73, juniorPct: 24, seniorPct: 75, trendDelta: 4.1, summary: '번들 다이어트, 렌더링 병목 및 LCP/INP 개선', actionTip: 'Lighthouse 전·후 수치와 코드 스플리팅·이미지 최적화 개선 결과를 숫자로 정리하세요.' },
    { name: '테스트 자동화 (Jest·Playwright)', category: '품질', stage: 3, comboWith: ['TypeScript', 'React'], totalPct: 52, requiredPct: 19, preferredPct: 33, mentions: 66, juniorPct: 21, seniorPct: 68, trendDelta: 4.6, summary: '단위·통합·E2E 테스트 및 회귀 방지', actionTip: '핵심 결제·로그인 플로우에 Playwright E2E와 MSW 모킹 테스트를 붙이면 경력 어필이 확실합니다.' },
    { name: '디자인 시스템 / Storybook', category: '아키텍처', stage: 3, comboWith: ['TypeScript', 'Webpack / Vite · 모노레포'], totalPct: 48, requiredPct: 17, preferredPct: 31, mentions: 60, juniorPct: 19, seniorPct: 62, trendDelta: 3.8, summary: '공통 UI 컴포넌트 라이브러리 구축 및 문서화', actionTip: '접근성을 갖춘 공용 버튼·모달·테이블 컴포넌트를 Storybook으로 문서화해 보세요.' },
    { name: '웹 접근성 / 크로스브라우징', category: '품질', stage: 2, comboWith: ['HTML / CSS · Tailwind CSS', '디자인 시스템 / Storybook'], totalPct: 41, requiredPct: 18, preferredPct: 23, mentions: 52, juniorPct: 31, seniorPct: 46, trendDelta: 1.5, summary: 'WAI-ARIA 준수, 모바일 웹뷰 호환성 대응', actionTip: '키보드 포커스 이동, ARIA 속성, iOS/Android 웹뷰 이슈 대응 경험을 정리해 두세요.' },
    { name: 'Webpack / Vite · 모노레포', category: '빌드 도구', stage: 3, comboWith: ['디자인 시스템 / Storybook', '웹 성능 최적화 (CWV)'], totalPct: 38, requiredPct: 13, preferredPct: 25, mentions: 48, juniorPct: 14, seniorPct: 50, trendDelta: 3.2, summary: 'Turborepo·pnpm 기반 멀티 패키지 빌드 최적화', actionTip: '빌드 시간 단축과 번들 청크 분리 구성을 경험해 두면 시니어 공고에서 높은 평가를 받습니다.' },
  ],
  data: [
    { name: 'Python', category: '언어', stage: 1, comboWith: ['SQL (BigQuery · Presto)', 'Apache Airflow'], totalPct: 94, requiredPct: 88, preferredPct: 6, mentions: 96, juniorPct: 96, seniorPct: 93, trendDelta: 1.6, summary: '데이터 파이프라인·분석·모델링 전 영역 필수', actionTip: 'Pandas·Polars 전처리부터 재사용 가능한 패키지 구조와 테스트 코드 작성까지 익혀두세요.' },
    { name: 'SQL (BigQuery · Presto)', category: '쿼리', stage: 1, comboWith: ['Python', 'dbt / 데이터 모델링', 'Tableau / Looker · BI'], totalPct: 91, requiredPct: 84, preferredPct: 7, mentions: 93, juniorPct: 93, seniorPct: 91, trendDelta: 1.1, summary: '대규모 데이터 웨어하우스 추출 및 쿼리 최적화', actionTip: '윈도우 함수·코호트 쿼리와 파티션 프루닝을 통한 스캔 비용 절감 사례를 준비하세요.' },
    { name: 'Apache Airflow', category: '오케스트레이션', stage: 2, comboWith: ['Python', 'Apache Spark', 'AWS / GCP 데이터 스택'], totalPct: 67, requiredPct: 42, preferredPct: 25, mentions: 68, juniorPct: 39, seniorPct: 77, trendDelta: 3.9, summary: '배치 워크플로우 스케줄링 및 DAG 운영', actionTip: '재시도·백필(Backfill)·알람이 포함된 DAG를 구성해 파이프라인 운영 감각을 쌓으세요.' },
    { name: 'Apache Spark', category: '분산 처리', stage: 2, comboWith: ['Apache Airflow', 'AWS / GCP 데이터 스택'], totalPct: 63, requiredPct: 35, preferredPct: 28, mentions: 64, juniorPct: 29, seniorPct: 76, trendDelta: 2.7, summary: '대용량 분산 ETL 및 레이크하우스 데이터 처리', actionTip: 'PySpark 파티션 설계와 셔플·데이터 스큐(Skew) 튜닝 원리를 정리해 두면 경력 면접에 유리합니다.' },
    { name: 'AWS / GCP 데이터 스택', category: '클라우드', stage: 2, comboWith: ['Apache Airflow', 'Apache Spark'], totalPct: 61, requiredPct: 36, preferredPct: 25, mentions: 62, juniorPct: 36, seniorPct: 70, trendDelta: 3.4, summary: 'S3·Athena·EMR·BigQuery·Dataflow 인프라', actionTip: '오브젝트 스토리지(S3/GCS) + Parquet 포맷 + 서버리스 쿼리 연동 구조를 직접 다뤄보세요.' },
    { name: 'dbt / 데이터 모델링', category: '데이터 마트', stage: 3, comboWith: ['SQL (BigQuery · Presto)', 'Apache Airflow'], totalPct: 54, requiredPct: 24, preferredPct: 30, mentions: 55, juniorPct: 25, seniorPct: 65, trendDelta: 7.2, summary: '분석 마트 표준화, 데이터 품질 테스트·계보 관리', actionTip: '최근 30일 가장 빠르게 늘고 있는 스킬입니다. 스키마 테스트와 마트 계층 설계를 실습해 보세요.' },
    { name: 'Kafka / 실시간 스트리밍', category: '스트리밍', stage: 3, comboWith: ['Apache Spark', 'AWS / GCP 데이터 스택'], totalPct: 49, requiredPct: 18, preferredPct: 31, mentions: 50, juniorPct: 14, seniorPct: 62, trendDelta: 4.5, summary: '실시간 로그 수집·Flink/Spark Streaming 처리', actionTip: '배치 한계를 넘어 실시간 이벤트 집계와 스키마 레지스트리 연동 흐름을 익혀두세요.' },
    { name: 'PyTorch / 머신러닝·LLM', category: 'AI · ML', stage: 3, comboWith: ['Python', 'SQL (BigQuery · Presto)'], totalPct: 45, requiredPct: 23, preferredPct: 22, mentions: 46, juniorPct: 46, seniorPct: 45, trendDelta: 8.1, summary: '추천·예측 모델링 및 RAG/LLM 평가 파이프라인', actionTip: '단순 모델 학습보다 오프라인·온라인 지표 평가와 서빙 파이프라인 연계 경험이 돋보입니다.' },
    { name: 'Tableau / Looker · BI', category: '시각화', stage: 1, comboWith: ['SQL (BigQuery · Presto)', 'dbt / 데이터 모델링'], totalPct: 42, requiredPct: 22, preferredPct: 20, mentions: 43, juniorPct: 57, seniorPct: 36, trendDelta: -1.2, summary: '핵심 비즈니스 KPI 대시보드 및 셀프 BI', actionTip: '신입 데이터 분석 공고 비중이 높습니다. 비즈니스 액션으로 이어지는 퍼널 대시보드를 구성하세요.' },
    { name: '데이터 거버넌스 / 카탈로그', category: '거버넌스', stage: 3, comboWith: ['dbt / 데이터 모델링', 'AWS / GCP 데이터 스택'], totalPct: 35, requiredPct: 12, preferredPct: 23, mentions: 36, juniorPct: 11, seniorPct: 45, trendDelta: 4.0, summary: '개인정보 비식별화, 스키마 관리 및 비용 거버넌스', actionTip: '데이터 품질 지표 모니터링과 권한 통제 경험을 정리하면 시니어 데이터 엔지니어 공고에 강합니다.' },
  ],
  devops: [
    { name: 'Kubernetes (EKS · GKE)', category: '오케스트레이션', stage: 2, comboWith: ['Docker / 컨테이너 보안', 'Terraform / IaC', 'Helm / Service Mesh (Istio)'], totalPct: 88, requiredPct: 71, preferredPct: 17, mentions: 74, juniorPct: 50, seniorPct: 98, trendDelta: 4.4, summary: '컨테이너 클러스터 아키텍처 및 무중단 운영', actionTip: '경력 공고 98%에서 요구합니다. HPA·Karpenter 오토스케일링과 클러스터 업그레이드 전략을 익히세요.' },
    { name: 'AWS 클라우드 아키텍처', category: '클라우드', stage: 1, comboWith: ['Terraform / IaC', 'Kubernetes (EKS · GKE)'], totalPct: 86, requiredPct: 76, preferredPct: 10, mentions: 72, juniorPct: 78, seniorPct: 88, trendDelta: 1.9, summary: 'VPC 네트워크, 멀티 AZ 고가용성 및 비용 최적화', actionTip: 'VPC 서브넷·보안그룹·IAM 최소권한과 멀티 AZ 고가용성 설계를 기본기로 갖추세요.' },
    { name: 'Terraform / IaC', category: '자동화', stage: 2, comboWith: ['AWS 클라우드 아키텍처', 'CI/CD (GitHub Actions·ArgoCD)'], totalPct: 79, requiredPct: 56, preferredPct: 23, mentions: 66, juniorPct: 44, seniorPct: 88, trendDelta: 5.6, summary: '코드 기반 인프라 프로비저닝 및 상태 관리', actionTip: '원격 State 잠금, 환경별 모듈 분리, PR 기반 Plan 자동화 파이프라인을 구성해 보세요.' },
    { name: 'CI/CD (GitHub Actions·ArgoCD)', category: '배포 파이프라인', stage: 1, comboWith: ['Docker / 컨테이너 보안', 'Kubernetes (EKS · GKE)'], totalPct: 77, requiredPct: 62, preferredPct: 15, mentions: 65, juniorPct: 72, seniorPct: 79, trendDelta: 3.3, summary: 'GitOps 기반 자동 빌드·카나리·블루그린 배포', actionTip: 'GitHub Actions 빌드와 ArgoCD 선언적 배포를 연결해 자동 롤백 흐름을 구현해 보세요.' },
    { name: 'Docker / 컨테이너 보안', category: '컨테이너', stage: 1, comboWith: ['Linux / 네트워크 트러블슈팅', 'CI/CD (GitHub Actions·ArgoCD)'], totalPct: 75, requiredPct: 65, preferredPct: 10, mentions: 63, juniorPct: 83, seniorPct: 73, trendDelta: 0.7, summary: '경량 이미지 최적화 및 취약점 스캔 파이프라인', actionTip: '신입 공고 출현율 1위입니다. Distroless 이미지와 Trivy 취약점 스캔을 파이프라인에 붙여보세요.' },
    { name: 'Prometheus / Grafana · Datadog', category: '관측성', stage: 2, comboWith: ['Kubernetes (EKS · GKE)', 'Linux / 네트워크 트러블슈팅'], totalPct: 71, requiredPct: 45, preferredPct: 26, mentions: 60, juniorPct: 39, seniorPct: 80, trendDelta: 4.1, summary: '메트릭·로그·트레이스 통합 모니터링 및 알람', actionTip: 'SLO 기반 경보 설계와 장애 원인을 메트릭·로그로 추적한 트러블슈팅 사례를 준비하세요.' },
    { name: 'Linux / 네트워크 트러블슈팅', category: '시스템', stage: 1, comboWith: ['Docker / 컨테이너 보안', 'AWS 클라우드 아키텍처'], totalPct: 68, requiredPct: 55, preferredPct: 13, mentions: 57, juniorPct: 72, seniorPct: 67, trendDelta: 0.5, summary: '커널 파라미터, DNS/TLS/로드밸런싱 장애 분석', actionTip: 'TCP/DNS/TLS 핸드셰이크와 리눅스 리소스 병목 진단 명령어 활용 능력이 면접 단골입니다.' },
    { name: 'Python / Go 운영 자동화', category: '스크립팅', stage: 3, comboWith: ['Terraform / IaC', 'CI/CD (GitHub Actions·ArgoCD)'], totalPct: 60, requiredPct: 33, preferredPct: 27, mentions: 50, juniorPct: 44, seniorPct: 64, trendDelta: 2.8, summary: '반복 운영 작업 자동화 도구 및 오퍼레이터 개발', actionTip: '반복 수작업을 CLI 도구나 사내 자동화 봇으로 줄인 정량적 시간 절감 사례가 효과적입니다.' },
    { name: 'Helm / Service Mesh (Istio)', category: '클라우드 네이티브', stage: 3, comboWith: ['Kubernetes (EKS · GKE)', 'Prometheus / Grafana · Datadog'], totalPct: 52, requiredPct: 23, preferredPct: 29, mentions: 44, juniorPct: 17, seniorPct: 62, trendDelta: 3.6, summary: '차트 템플릿 표준화 및 마이크로서비스 트래픽 제어', actionTip: '공용 Helm 차트 템플릿과 카나리 트래픽 분배 구조를 이해해 두면 대규모 플랫폼에 유리합니다.' },
    { name: '클라우드 보안 / IAM · ISMS-P', category: '보안', stage: 3, comboWith: ['AWS 클라우드 아키텍처', 'Terraform / IaC'], totalPct: 48, requiredPct: 21, preferredPct: 27, mentions: 40, juniorPct: 17, seniorPct: 56, trendDelta: 4.7, summary: '최소 권한 IAM, KMS 암호화 및 보안 인증 대응', actionTip: '시크릿 관리(Vault/Secrets Manager)와 감사 로그 자동 수집 체계를 정리해 두세요.' },
  ],
};

/* 섹션 2: 신입(0~2년) vs 경력(3년+) 요구 역량 비교 */
export const EXPERIENCE_COMPARE: Record<RoleId, CompareItem[]> = {
  all: [
    { name: '주력 언어 및 프레임워크 구현', domain: '개발 기본기', juniorPct: 91, seniorPct: 89, juniorExpectation: '문법 이해 및 가이드 기반 기능 구현', seniorExpectation: '핵심 모듈 설계·레거시 마이그레이션 주도' },
    { name: 'Git 협업 · 코드 리뷰', domain: '협업 역량', juniorPct: 79, seniorPct: 72, juniorExpectation: 'PR 단위 협업 및 피드백 수용', seniorExpectation: '팀 코드 컨벤션 수립 및 리뷰 기준 리딩' },
    { name: 'SQL · 데이터 모델링 기초', domain: '데이터', juniorPct: 58, seniorPct: 66, juniorExpectation: '기본 CRUD 쿼리 및 스키마 이해', seniorExpectation: '복합 인덱스 튜닝 및 대규모 스키마 진화' },
    { name: '테스트 자동화 (단위·통합·E2E)', domain: '품질 보증', juniorPct: 34, seniorPct: 68, juniorExpectation: '주요 로직 단위 테스트 작성 경험', seniorExpectation: 'CI 연계 테스트 전략 수립 및 회귀 방어' },
    { name: '클라우드 인프라 배포·운영', domain: '인프라', juniorPct: 33, seniorPct: 77, juniorExpectation: '스테이징 배포 및 기본 리소스 활용', seniorExpectation: '프로덕션 아키텍처·오토스케일링·비용 최적화' },
    { name: '성능 병목 분석 및 최적화', domain: '아키텍처', juniorPct: 22, seniorPct: 74, juniorExpectation: '프로파일링 도구 개념 이해', seniorExpectation: '트래픽 급증·렌더링 지연의 정량적 개선 실적' },
    { name: '대규모 아키텍처·시스템 설계', domain: '아키텍처', juniorPct: 15, seniorPct: 71, juniorExpectation: '기존 구조 파악 및 소규모 기능 확장', seniorExpectation: '서비스 분리, 장애 격리 및 기술 의사결정' },
    { name: '장애 대응 · 관측성(모니터링)', domain: '안정성', juniorPct: 14, seniorPct: 64, juniorExpectation: '로그 확인 및 기본 이슈 재현', seniorExpectation: 'SLO 설정, 포스트모템 및 근본 원인 제거' },
  ],
  backend: [
    { name: 'Java / Spring Boot API 개발', domain: '백엔드 기본', juniorPct: 86, seniorPct: 83, juniorExpectation: 'REST API 및 계층형 아키텍처 구현', seniorExpectation: '도메인 경계 재설계 및 코어 플랫폼 고도화' },
    { name: 'RDBMS 트랜잭션 · 인덱스 튜닝', domain: '데이터베이스', juniorPct: 73, seniorPct: 85, juniorExpectation: '정규화, 기본 인덱스 및 트랜잭션 이해', seniorExpectation: '실행 계획 최적화, 락 경합 해소 및 샤딩 전략' },
    { name: 'JPA / QueryDSL 영속성 최적화', domain: '데이터 접근', juniorPct: 75, seniorPct: 71, juniorExpectation: '엔티티 매핑 및 N+1 문제 인지', seniorExpectation: '대량 배치 처리·조회 전용 모델 분리 설계' },
    { name: 'Redis 캐싱 · 동시성 제어', domain: '성능·확장성', juniorPct: 34, seniorPct: 76, juniorExpectation: '기본 캐시 구조 및 TTL 개념 이해', seniorExpectation: '분산 락, 캐시 스탬피드 방어 및 정합성 설계' },
    { name: 'Kotlin 프로덕션 개발·전환', domain: '언어 확장', juniorPct: 36, seniorPct: 66, juniorExpectation: '코틀린 문법 및 코루틴 기초 학습', seniorExpectation: 'Java→Kotlin 점진적 마이그레이션 및 관용 설계' },
    { name: 'Kafka 이벤트 기반 비동기 처리', domain: '분산 시스템', juniorPct: 18, seniorPct: 67, juniorExpectation: '메시지 큐 개념 및 Pub/Sub 이해', seniorExpectation: '멱등성 보장, DLQ 재처리 및 아웃박스 패턴' },
    { name: 'MSA 설계 및 대용량 트래픽 대응', domain: '아키텍처', juniorPct: 14, seniorPct: 62, juniorExpectation: '모놀리식과 MSA 차이 이해', seniorExpectation: '서킷브레이커, 부하 테스트 및 무중단 전환' },
    { name: 'APM 모니터링 · 장애 포스트모템', domain: '운영 안정성', juniorPct: 16, seniorPct: 59, juniorExpectation: '에러 로그 추적 및 이슈 리포팅', seniorExpectation: '병목 지표 시각화, 알람 설계 및 재발 방지' },
  ],
  frontend: [
    { name: 'TypeScript · React 컴포넌트 설계', domain: '핵심 구현', juniorPct: 90, seniorPct: 93, juniorExpectation: '재사용 컴포넌트 구현 및 타입 정의', seniorExpectation: '복잡한 도메인 상태 추상화 및 아키텍처 표준화' },
    { name: 'HTML/CSS · 반응형 UI 정밀 구현', domain: 'UI 엔지니어링', juniorPct: 81, seniorPct: 62, juniorExpectation: '디자인 시안 픽셀 단위 구현', seniorExpectation: '디자인 토큰 체계화 및 인터랙션 성능 제어' },
    { name: 'Next.js SSR · 서버 컴포넌트', domain: '프레임워크', juniorPct: 64, seniorPct: 79, juniorExpectation: '라우팅·SSR 기본 개념 및 페이지 구성', seniorExpectation: '캐싱 전략(ISR/Edge), SEO 및 BFF 최적화' },
    { name: '비동기 상태 관리 (TanStack Query)', domain: '상태 설계', juniorPct: 57, seniorPct: 76, juniorExpectation: 'API 패칭 및 로딩/에러 상태 처리', seniorExpectation: '낙관적 업데이트, 정규화 캐시 및 오프라인 복원' },
    { name: '웹 성능 최적화 (Core Web Vitals)', domain: '성능', juniorPct: 24, seniorPct: 75, juniorExpectation: '이미지 최적화 및 불필요 리렌더 인지', seniorExpectation: '코드 스플리팅, 번들 분석 및 LCP/INP 수치 개선' },
    { name: '단위·통합·E2E 테스트 자동화', domain: '품질', juniorPct: 21, seniorPct: 68, juniorExpectation: '주요 유틸·컴포넌트 단위 테스트', seniorExpectation: 'Playwright 기반 핵심 플로우 회귀 자동화' },
    { name: '디자인 시스템 · 모노레포 운영', domain: '아키텍처', juniorPct: 19, seniorPct: 62, juniorExpectation: '기존 디자인 시스템 컴포넌트 활용', seniorExpectation: '패키지 버전 관리, Storybook 문서화 및 전사 확산' },
    { name: '웹 접근성 · 크로스브라우징·웹뷰', domain: '사용성', juniorPct: 31, seniorPct: 49, juniorExpectation: '시맨틱 태그 및 주요 브라우저 대응', seniorExpectation: '네이티브 웹뷰 브릿지 설계 및 접근성 인증 대응' },
  ],
  data: [
    { name: 'Python 데이터 전처리·스크립팅', domain: '개발 기본', juniorPct: 96, seniorPct: 93, juniorExpectation: 'Pandas·NumPy 기반 데이터 정제', seniorExpectation: '프로덕션 패키징, 메모리 최적화 및 모듈화' },
    { name: '복합 SQL 추출 · 지표 정의', domain: '데이터 분석', juniorPct: 93, seniorPct: 91, juniorExpectation: '윈도우 함수·CTE 활용 지표 추출', seniorExpectation: '파티셔닝·클러스터링 기반 쿼리 비용 50% 절감' },
    { name: 'BI 대시보드 · 의사결정 리포팅', domain: '비즈니스 분석', juniorPct: 57, seniorPct: 38, juniorExpectation: 'Tableau/Looker 대시보드 제작', seniorExpectation: '전사 KPI 체계 설계 및 셀프서비스 데이터 문화' },
    { name: 'Airflow 배치 파이프라인 운영', domain: '오케스트레이션', juniorPct: 39, seniorPct: 77, juniorExpectation: '기본 DAG 작성 및 스케줄 관리', seniorExpectation: '동적 DAG 생성, 백필 자동화 및 장애 알람 설계' },
    { name: 'Spark 대용량 분산 처리', domain: '분산 엔진', juniorPct: 29, seniorPct: 76, juniorExpectation: 'PySpark 기본 문법 및 변환 작업', seniorExpectation: '스큐(Skew) 튜닝, 셔플 최소화 및 레이크하우스 설계' },
    { name: 'dbt 데이터 모델링 · 품질 검증', domain: '데이터 마트', juniorPct: 25, seniorPct: 65, juniorExpectation: 'SQL 모델 작성 및 기초 테스트', seniorExpectation: '계층형 마트 설계, 데이터 계보 및 SLA 보장' },
    { name: 'Kafka 실시간 스트리밍 파이프라인', domain: '실시간 처리', juniorPct: 14, seniorPct: 62, juniorExpectation: '스트리밍 개념 및 소비 구조 이해', seniorExpectation: '초당 수만 건 이벤트 처리 및 스키마 레지스트리 운영' },
    { name: 'MLOps · LLM 평가 파이프라인', domain: 'AI 운영', juniorPct: 32, seniorPct: 54, juniorExpectation: '모델 학습·실험 재현 및 리포팅', seniorExpectation: '피처 스토어, 모델 서빙 모니터링 및 RAG 정량 평가' },
  ],
  devops: [
    { name: 'Linux 시스템 · 네트워크 기초', domain: '시스템 기본', juniorPct: 78, seniorPct: 70, juniorExpectation: '쉘 스크립트, 프로세스 및 포트 진단', seniorExpectation: '커널 튜닝, 패킷 분석 및 대규모 네트워크 설계' },
    { name: 'Docker 컨테이너 빌드·최적화', domain: '컨테이너', juniorPct: 83, seniorPct: 74, juniorExpectation: 'Dockerfile 작성 및 멀티스테이지 빌드', seniorExpectation: '보안 취약점 차단, 이미지 경량화 및 레지스트리 정책' },
    { name: 'CI/CD 배포 자동화 (GitOps)', domain: '배포 파이프라인', juniorPct: 72, seniorPct: 81, juniorExpectation: 'GitHub Actions 빌드·테스트 구성', seniorExpectation: 'ArgoCD 기반 멀티 환경 카나리·자동 롤백 구축' },
    { name: 'AWS 멀티 리전·고가용성 설계', domain: '클라우드', juniorPct: 67, seniorPct: 89, juniorExpectation: 'VPC·EC2·RDS 기본 리소스 구성', seniorExpectation: '멀티 계정 거버넌스, DR 설계 및 FinOps 비용 절감' },
    { name: 'Kubernetes 프로덕션 운영', domain: '오케스트레이션', juniorPct: 50, seniorPct: 98, juniorExpectation: 'Deployment·Service 리소스 관리', seniorExpectation: '클러스터 업그레이드, 오토스케일링 및 장애 복구' },
    { name: 'Terraform IaC 모듈화·자동화', domain: '인프라 코드', juniorPct: 44, seniorPct: 88, juniorExpectation: '기존 테라폼 코드 수정 및 plan 확인', seniorExpectation: '전사 공용 모듈 설계, 드리프트 감지 및 파이프라인 통합' },
    { name: '관측성 (Prometheus·Grafana·OTel)', domain: '모니터링', juniorPct: 39, seniorPct: 81, juniorExpectation: '기본 메트릭 대시보드 조회·수정', seniorExpectation: '분산 트레이싱(OpenTelemetry), SLO 및 온콜 자동화' },
    { name: '클라우드 보안 · 컴플라이언스', domain: '보안·거버넌스', juniorPct: 17, seniorPct: 58, juniorExpectation: 'IAM 역할 분리 및 시크릿 관리', seniorExpectation: '제로트러스트, 취약점 대응 및 ISMS-P/ISO27001 심사' },
  ],
};

/* 섹션 3: 최근 공고 기반 필수/우대 키워드 전체 테이블 */
export const KEYWORDS: KeywordRow[] = [
  /* 백엔드 */
  {
    id: 'kw_be_1', keyword: 'Java / Spring Boot', role: 'backend', roleLabel: '백엔드', category: '프레임워크',
    requirementType: '필수', frequencyPct: 84, requiredSharePct: 88, mentions: 141, juniorPct: 86, seniorPct: 83, trendDelta: -0.5,
    relatedSkills: ['JPA', 'QueryDSL', 'Gradle', 'MySQL'],
    sampleCompanyTypes: '대형 플랫폼 · 핀테크 · 커머스',
    sampleSnippets: [
      '[필수] Java 17+ 및 Spring Boot 기반의 프로덕션 API 서버 개발 및 운영 경험',
      '[필수] 객체지향 설계 원칙과 Spring 트랜잭션·DI 메커니즘에 대한 깊은 이해',
      '[우대] Spring WebFlux 또는 가상 스레드 기반 고동시성 처리 경험',
    ],
  },
  {
    id: 'kw_be_2', keyword: 'MySQL / PostgreSQL 튜닝', role: 'backend', roleLabel: '백엔드', category: '데이터베이스',
    requirementType: '필수', frequencyPct: 81, requiredSharePct: 87, mentions: 136, juniorPct: 82, seniorPct: 81, trendDelta: 1.2,
    relatedSkills: ['실행 계획', '인덱스 설계', '트랜잭션 격리수준'],
    sampleCompanyTypes: '전 산업군 백엔드 공통',
    sampleSnippets: [
      '[필수] RDBMS 데이터 모델링 및 슬로우 쿼리·실행 계획(EXPLAIN) 기반 성능 개선 경험',
      '[필수] 대용량 테이블 환경에서 인덱스 설계와 데드락 트러블슈팅 경험',
    ],
  },
  {
    id: 'kw_be_3', keyword: 'JPA / QueryDSL', role: 'backend', roleLabel: '백엔드', category: 'ORM',
    requirementType: '필수', frequencyPct: 73, requiredSharePct: 75, mentions: 123, juniorPct: 77, seniorPct: 71, trendDelta: 1.8,
    relatedSkills: ['Hibernate', 'Spring Data JPA', '도메인 모델링'],
    sampleCompanyTypes: '플랫폼 · 핀테크 · B2B SaaS',
    sampleSnippets: [
      '[필수] Spring Data JPA 및 QueryDSL을 활용한 복잡한 조회 쿼리 작성 및 N+1 문제 해결',
      '[우대] 영속성 컨텍스트 동작 원리를 바탕으로 대량 배치 성능 개선 경험',
    ],
  },
  {
    id: 'kw_be_4', keyword: 'Redis 분산 캐시·락', role: 'backend', roleLabel: '백엔드', category: '캐시·성능',
    requirementType: '우대', frequencyPct: 64, requiredSharePct: 52, mentions: 108, juniorPct: 34, seniorPct: 75, trendDelta: 3.5,
    relatedSkills: ['Redisson', 'Lua Script', 'Rate Limiting'],
    sampleCompanyTypes: '커머스 · 결제/핀테크 · 모빌리티',
    sampleSnippets: [
      '[필수] 트래픽 급증 구간에 Redis 캐싱 전략을 적용해 DB 부하를 절감한 경험',
      '[우대] 선착순 이벤트·재고 차감 환경에서 Redis 분산 락으로 동시성 제어 구현',
    ],
  },
  {
    id: 'kw_be_5', keyword: 'Kotlin 서버 개발', role: 'backend', roleLabel: '백엔드', category: '언어',
    requirementType: '우대', frequencyPct: 58, requiredSharePct: 48, mentions: 97, juniorPct: 36, seniorPct: 66, trendDelta: 6.4,
    relatedSkills: ['Spring Boot', 'Coroutines', 'Exposed'],
    sampleCompanyTypes: '핀테크 · 슈퍼앱 · 스타트업',
    sampleSnippets: [
      '[필수] Kotlin + Spring Boot 환경에서 안정적인 백엔드 서비스 개발 경험',
      '[우대] 기존 Java 레거시 서비스를 Kotlin으로 점진적 마이그레이션한 경험',
    ],
  },
  {
    id: 'kw_be_6', keyword: 'Apache Kafka 이벤트 아키텍처', role: 'backend', roleLabel: '백엔드', category: '분산 처리',
    requirementType: '우대', frequencyPct: 54, requiredSharePct: 39, mentions: 91, juniorPct: 18, seniorPct: 67, trendDelta: 5.2,
    relatedSkills: ['MSA', 'Transactional Outbox', 'DLQ'],
    sampleCompanyTypes: '대형 커머스 · 결제 · 물류 플랫폼',
    sampleSnippets: [
      '[우대] Kafka 기반 비동기 이벤트 파이프라인 설계 및 컨슈머 멱등성·재처리 구현',
      '[우대] 정산·주문 도메인에서 분산 트랜잭션 정합성(Saga/Outbox) 설계 경험',
    ],
  },
  {
    id: 'kw_be_7', keyword: 'MSA · 대용량 트래픽 처리', role: 'backend', roleLabel: '백엔드', category: '아키텍처',
    requirementType: '우대', frequencyPct: 46, requiredSharePct: 41, mentions: 77, juniorPct: 14, seniorPct: 58, trendDelta: 3.1,
    relatedSkills: ['Circuit Breaker', '부하 테스트', 'gRPC'],
    sampleCompanyTypes: '대형 플랫폼 · 금융 IT · 게임 백엔드',
    sampleSnippets: [
      '[필수] 분당 수십만 요청 규모의 트래픽 병목을 분석하고 아키텍처를 개선한 경험',
      '[우대] 모놀리식 시스템의 도메인 분리(MSA) 및 무중단 전환 리딩 경험',
    ],
  },
  {
    id: 'kw_be_8', keyword: 'Python / FastAPI · Node.js', role: 'backend', roleLabel: '백엔드', category: '서브 런타임',
    requirementType: '우대', frequencyPct: 34, requiredSharePct: 50, mentions: 57, juniorPct: 32, seniorPct: 35, trendDelta: 4.9,
    relatedSkills: ['FastAPI', 'NestJS', 'AsyncIO', 'AI 서빙'],
    sampleCompanyTypes: 'AI 스타트업 · B2B SaaS · 콘텐츠',
    sampleSnippets: [
      '[필수] Python(FastAPI) 또는 TypeScript(NestJS) 기반 비동기 백엔드 API 구축 경험',
      '[우대] LLM 추론·스트리밍 응답을 위한 게이트웨이 및 백엔드 오케스트레이션 경험',
    ],
  },

  /* 프론트엔드 */
  {
    id: 'kw_fe_1', keyword: 'TypeScript', role: 'frontend', roleLabel: '프론트엔드', category: '언어',
    requirementType: '필수', frequencyPct: 92, requiredSharePct: 92, mentions: 116, juniorPct: 88, seniorPct: 94, trendDelta: 4.3,
    relatedSkills: ['제네릭', '타입 추론', 'Strict Mode'],
    sampleCompanyTypes: '전 산업군 프론트엔드 공통',
    sampleSnippets: [
      '[필수] TypeScript를 활용한 대규모 웹 애플리케이션 설계 및 유지보수 경험',
      '[우대] API 스키마(OpenAPI/GraphQL) 기반 타입 자동 생성 파이프라인 구축 경험',
    ],
  },
  {
    id: 'kw_fe_2', keyword: 'React', role: 'frontend', roleLabel: '프론트엔드', category: '라이브러리',
    requirementType: '필수', frequencyPct: 90, requiredSharePct: 93, mentions: 113, juniorPct: 90, seniorPct: 89, trendDelta: 0.9,
    relatedSkills: ['Hooks', 'Suspense', 'Concurrent Rendering'],
    sampleCompanyTypes: '대형 플랫폼 · 커머스 · SaaS',
    sampleSnippets: [
      '[필수] React의 렌더링 원리와 상태 라이프사이클에 대한 깊은 이해 및 실무 활용',
      '[필수] 재사용성과 유지보수성을 고려한 컴포넌트 계층 구조 설계 능력',
    ],
  },
  {
    id: 'kw_fe_3', keyword: 'Next.js (SSR · App Router)', role: 'frontend', roleLabel: '프론트엔드', category: '프레임워크',
    requirementType: '필수', frequencyPct: 74, requiredSharePct: 65, mentions: 93, juniorPct: 64, seniorPct: 79, trendDelta: 6.8,
    relatedSkills: ['RSC', 'ISR', 'SEO', 'Edge Runtime'],
    sampleCompanyTypes: '커머스 · 미디어 · B2C 플랫폼',
    sampleSnippets: [
      '[필수] Next.js(App Router/Pages Router) 기반 SSR 서비스 개발 및 운영 경험',
      '[우대] 서버 컴포넌트와 캐싱 전략을 활용한 초기 로딩 속도 및 SEO 개선 성과',
    ],
  },
  {
    id: 'kw_fe_4', keyword: 'TanStack Query / Zustand', role: 'frontend', roleLabel: '프론트엔드', category: '상태 관리',
    requirementType: '필수', frequencyPct: 69, requiredSharePct: 65, mentions: 87, juniorPct: 57, seniorPct: 75, trendDelta: 5.4,
    relatedSkills: ['React Query', 'Zustand', 'Jotai', '캐시 무효화'],
    sampleCompanyTypes: '핀테크 · B2B SaaS · 커머스',
    sampleSnippets: [
      '[필수] 서버 상태(TanStack Query)와 클라이언트 전역 상태를 명확히 분리해 설계한 경험',
      '[우대] 낙관적 업데이트(Optimistic Update) 및 무한 스크롤 캐싱 최적화 경험',
    ],
  },
  {
    id: 'kw_fe_5', keyword: 'Tailwind CSS / 모던 CSS', role: 'frontend', roleLabel: '프론트엔드', category: '스타일링',
    requirementType: '필수', frequencyPct: 67, requiredSharePct: 84, mentions: 84, juniorPct: 79, seniorPct: 61, trendDelta: 3.7,
    relatedSkills: ['CSS Variables', '반응형 레이아웃', 'Vanilla Extract'],
    sampleCompanyTypes: '스타트업 · 디자인 중심 제품팀',
    sampleSnippets: [
      '[필수] HTML5 시맨틱 마크업과 반응형 CSS·Tailwind CSS 기반 정밀 UI 구현 능력',
      '[우대] 다크/라이트 테마 토큰 설계 및 Zero-Runtime CSS 전환 경험',
    ],
  },
  {
    id: 'kw_fe_6', keyword: '웹 성능 최적화 (Core Web Vitals)', role: 'frontend', roleLabel: '프론트엔드', category: '성능',
    requirementType: '우대', frequencyPct: 58, requiredSharePct: 41, mentions: 73, juniorPct: 24, seniorPct: 75, trendDelta: 4.1,
    relatedSkills: ['Lighthouse', 'LCP/INP', '번들 최적화'],
    sampleCompanyTypes: '대형 커머스 · 포털 · 핀테크',
    sampleSnippets: [
      '[우대] Chrome DevTools·Lighthouse를 활용해 LCP/INP/CLS 지표를 정량 개선한 경험',
      '[우대] 코드 스플리팅, 트리 쉐이킹, 가상 리스트(Virtualization)로 렌더링 병목 해결',
    ],
  },
  {
    id: 'kw_fe_7', keyword: '프론트엔드 테스트 (Jest · Playwright)', role: 'frontend', roleLabel: '프론트엔드', category: '품질',
    requirementType: '우대', frequencyPct: 52, requiredSharePct: 37, mentions: 66, juniorPct: 21, seniorPct: 68, trendDelta: 4.6,
    relatedSkills: ['Testing Library', 'Vitest', 'MSW', 'CI 연동'],
    sampleCompanyTypes: '핀테크 · 엔터프라이즈 SaaS',
    sampleSnippets: [
      '[우대] Testing Library·Vitest 단위 테스트 및 Playwright E2E 회귀 테스트 자동화 구축',
      '[우대] MSW를 활용해 백엔드 의존성 없이 안정적인 통합 테스트 환경 운영',
    ],
  },
  {
    id: 'kw_fe_8', keyword: '디자인 시스템 / Storybook', role: 'frontend', roleLabel: '프론트엔드', category: '아키텍처',
    requirementType: '우대', frequencyPct: 48, requiredSharePct: 35, mentions: 60, juniorPct: 19, seniorPct: 62, trendDelta: 3.8,
    relatedSkills: ['Figma 토큰', 'Radix/ARIA', 'Turborepo'],
    sampleCompanyTypes: '대형 플랫폼 · 멀티 프로덕트 기업',
    sampleSnippets: [
      '[우대] 디자이너와 협업하여 전사 공용 디자인 시스템 및 Storybook 문서화 주도',
      '[우대] 모노레포(pnpm/Turborepo) 환경에서 UI 패키지 배포 및 버전 관리 경험',
    ],
  },

  /* 데이터 */
  {
    id: 'kw_da_1', keyword: 'Python (데이터 파이프라인·분석)', role: 'data', roleLabel: '데이터', category: '언어',
    requirementType: '필수', frequencyPct: 94, requiredSharePct: 94, mentions: 96, juniorPct: 96, seniorPct: 93, trendDelta: 1.6,
    relatedSkills: ['Pandas', 'Polars', 'PySpark', 'Poetry'],
    sampleCompanyTypes: '전 산업군 데이터팀 공통',
    sampleSnippets: [
      '[필수] Python을 활용한 대용량 데이터 수집·전처리·분석 자동화 스크립트 개발 역량',
      '[필수] 재현 가능하고 유지보수 가능한 프로덕션 수준 Python 코드 작성 경험',
    ],
  },
  {
    id: 'kw_da_2', keyword: 'SQL (BigQuery · Presto · Redshift)', role: 'data', roleLabel: '데이터', category: '데이터 웨어하우스',
    requirementType: '필수', frequencyPct: 91, requiredSharePct: 92, mentions: 93, juniorPct: 93, seniorPct: 91, trendDelta: 1.1,
    relatedSkills: ['윈도우 함수', '파티셔닝', '쿼리 비용 최적화'],
    sampleCompanyTypes: '플랫폼 · 커머스 · 게임 · 핀테크',
    sampleSnippets: [
      '[필수] BigQuery·Snowflake·Presto 환경에서 복잡한 비즈니스 지표를 SQL로 정의 및 추출',
      '[우대] 파티션/클러스터링 설계로 대규모 DW 스캔 비용 및 실행 시간을 절감한 경험',
    ],
  },
  {
    id: 'kw_da_3', keyword: 'Apache Airflow', role: 'data', roleLabel: '데이터', category: '오케스트레이션',
    requirementType: '필수', frequencyPct: 67, requiredSharePct: 63, mentions: 68, juniorPct: 39, seniorPct: 77, trendDelta: 3.9,
    relatedSkills: ['DAG 설계', 'MWAA', 'Cloud Composer'],
    sampleCompanyTypes: '플랫폼 · 핀테크 · 커머스',
    sampleSnippets: [
      '[필수] Airflow 기반 배치 데이터 파이프라인(DAG) 설계·운영 및 장애 복구 경험',
      '[우대] 동적 DAG 생성과 데이터 품질 체크 오퍼레이터를 통한 파이프라인 안정화',
    ],
  },
  {
    id: 'kw_da_4', keyword: 'Apache Spark / 레이크하우스', role: 'data', roleLabel: '데이터', category: '분산 처리',
    requirementType: '필수', frequencyPct: 63, requiredSharePct: 56, mentions: 64, juniorPct: 29, seniorPct: 76, trendDelta: 2.7,
    relatedSkills: ['Iceberg', 'Delta Lake', 'EMR', 'Databricks'],
    sampleCompanyTypes: '대형 플랫폼 · 금융 · 광고 애드테크',
    sampleSnippets: [
      '[필수] 테라바이트 규모 로그 데이터를 Spark 기반으로 분산 ETL 처리 및 튜닝한 경험',
      '[우대] Apache Iceberg 또는 Delta Lake 기반 레이크하우스 아키텍처 구축 경험',
    ],
  },
  {
    id: 'kw_da_5', keyword: 'dbt / 데이터 모델링·마트', role: 'data', roleLabel: '데이터', category: '데이터 마트',
    requirementType: '우대', frequencyPct: 54, requiredSharePct: 44, mentions: 55, juniorPct: 25, seniorPct: 65, trendDelta: 7.2,
    relatedSkills: ['Dimensional Modeling', 'Data Lineage', '데이터 품질'],
    sampleCompanyTypes: '모던 데이터 스택 스타트업 · 핀테크',
    sampleSnippets: [
      '[우대] dbt를 도입해 원천 데이터→정제→비즈니스 마트 계층을 표준화하고 테스트 자동화',
      '[우대] 데이터 카탈로그 및 계보(Lineage) 관리로 분석가 셀프서비스 환경 구축',
    ],
  },
  {
    id: 'kw_da_6', keyword: 'PyTorch / LLM · RAG 평가', role: 'data', roleLabel: '데이터', category: 'AI · ML',
    requirementType: '우대', frequencyPct: 45, requiredSharePct: 51, mentions: 46, juniorPct: 46, seniorPct: 45, trendDelta: 8.1,
    relatedSkills: ['벡터 검색', 'MLflow', '피처 스토어', 'A/B 테스트'],
    sampleCompanyTypes: 'AI 서비스 · 검색/추천 플랫폼',
    sampleSnippets: [
      '[필수] 추천·예측 모델 학습 및 온라인 A/B 테스트를 통한 비즈니스 지표 검증 경험',
      '[우대] LLM/RAG 파이프라인의 정량 평가 체계 구축 및 검색 정확도 개선 경험',
    ],
  },
  {
    id: 'kw_da_7', keyword: 'Tableau / Looker · BI 시각화', role: 'data', roleLabel: '데이터', category: '시각화',
    requirementType: '우대', frequencyPct: 42, requiredSharePct: 52, mentions: 43, juniorPct: 57, seniorPct: 36, trendDelta: -1.2,
    relatedSkills: ['Redash', 'Superset', '코호트 분석'],
    sampleCompanyTypes: '커머스 · 콘텐츠 · 그로스팀',
    sampleSnippets: [
      '[필수] 핵심 서비스 퍼널·리텐션 지표를 Tableau 또는 Looker 대시보드로 시각화',
      '[우대] 비개발 직군이 직접 지표를 탐색할 수 있는 시맨틱 레이어 구성 경험',
    ],
  },

  /* DevOps */
  {
    id: 'kw_do_1', keyword: 'Kubernetes (EKS · GKE)', role: 'devops', roleLabel: 'DevOps', category: '오케스트레이션',
    requirementType: '필수', frequencyPct: 88, requiredSharePct: 81, mentions: 74, juniorPct: 50, seniorPct: 98, trendDelta: 4.4,
    relatedSkills: ['Karpenter', 'Ingress', 'HPA', 'RBAC'],
    sampleCompanyTypes: '전 산업군 클라우드 네이티브 기업',
    sampleSnippets: [
      '[필수] 프로덕션 Kubernetes(EKS/GKE) 클러스터 구축·업그레이드 및 장애 대응 경험',
      '[우대] Karpenter·Spot 인스턴스를 활용한 노드 오토스케일링 및 클라우드 비용 최적화',
    ],
  },
  {
    id: 'kw_do_2', keyword: 'AWS 클라우드 인프라', role: 'devops', roleLabel: 'DevOps', category: '클라우드',
    requirementType: '필수', frequencyPct: 86, requiredSharePct: 88, mentions: 72, juniorPct: 78, seniorPct: 88, trendDelta: 1.9,
    relatedSkills: ['VPC', 'IAM', 'RDS', 'CloudFront', 'FinOps'],
    sampleCompanyTypes: '플랫폼 · 핀테크 · B2B SaaS',
    sampleSnippets: [
      '[필수] AWS 멀티 AZ 네트워크(VPC/Transit Gateway) 및 고가용성 아키텍처 설계·운영',
      '[우대] AWS Organizations 기반 멀티 계정 거버넌스 및 월간 클라우드 비용 거버넌스',
    ],
  },
  {
    id: 'kw_do_3', keyword: 'Terraform / IaC 자동화', role: 'devops', roleLabel: 'DevOps', category: '자동화',
    requirementType: '필수', frequencyPct: 79, requiredSharePct: 71, mentions: 66, juniorPct: 44, seniorPct: 88, trendDelta: 5.6,
    relatedSkills: ['Terragrunt', 'Atlantis', 'Drift 감지'],
    sampleCompanyTypes: '핀테크 · SaaS · 대형 플랫폼',
    sampleSnippets: [
      '[필수] Terraform으로 전체 클라우드 리소스를 코드화(IaC)하고 모듈 단위로 운영한 경험',
      '[우대] PR 기반 Terraform Plan/Apply 승인 파이프라인(Atlantis 등) 구축 경험',
    ],
  },
  {
    id: 'kw_do_4', keyword: 'GitOps · CI/CD (ArgoCD · GitHub Actions)', role: 'devops', roleLabel: 'DevOps', category: '배포 파이프라인',
    requirementType: '필수', frequencyPct: 77, requiredSharePct: 81, mentions: 65, juniorPct: 72, seniorPct: 79, trendDelta: 3.3,
    relatedSkills: ['Argo Rollouts', 'Canary', 'Blue/Green'],
    sampleCompanyTypes: '전 산업군 DevOps 공통',
    sampleSnippets: [
      '[필수] GitHub Actions·ArgoCD 기반 GitOps 무중단 배포 파이프라인 설계 및 운영',
      '[우대] 카나리(Canary) 배포 및 메트릭 기반 자동 롤백 체계 구축 경험',
    ],
  },
  {
    id: 'kw_do_5', keyword: '관측성 (Prometheus · Grafana · Datadog)', role: 'devops', roleLabel: 'DevOps', category: '모니터링',
    requirementType: '필수', frequencyPct: 71, requiredSharePct: 63, mentions: 60, juniorPct: 39, seniorPct: 80, trendDelta: 4.1,
    relatedSkills: ['OpenTelemetry', 'Loki', 'Alertmanager', 'SLO'],
    sampleCompanyTypes: '대형 플랫폼 · 금융 · SRE 팀',
    sampleSnippets: [
      '[필수] Prometheus·Grafana·Datadog을 활용한 통합 모니터링 및 장애 경보 체계 운영',
      '[우대] OpenTelemetry 기반 분산 트레이싱 구축 및 서비스 SLO/에러 버짓 관리',
    ],
  },
  {
    id: 'kw_do_6', keyword: 'Helm / Service Mesh (Istio)', role: 'devops', roleLabel: 'DevOps', category: '클라우드 네이티브',
    requirementType: '우대', frequencyPct: 52, requiredSharePct: 44, mentions: 44, juniorPct: 17, seniorPct: 62, trendDelta: 3.6,
    relatedSkills: ['Kustomize', 'Envoy', 'mTLS', '트래픽 제어'],
    sampleCompanyTypes: '대규모 MSA 플랫폼 · 핀테크',
    sampleSnippets: [
      '[우대] Helm Chart 템플릿 표준화를 통해 다수 마이크로서비스 배포 규격 통일',
      '[우대] Istio/Envoy 기반 서비스 간 mTLS 암호화 및 트래픽 미러링 운영 경험',
    ],
  },
  {
    id: 'kw_do_7', keyword: '클라우드 보안 · ISMS-P 대응', role: 'devops', roleLabel: 'DevOps', category: '보안',
    requirementType: '우대', frequencyPct: 48, requiredSharePct: 44, mentions: 40, juniorPct: 17, seniorPct: 56, trendDelta: 4.7,
    relatedSkills: ['IAM 최소권한', 'Vault', 'WAF', '취약점 스캔'],
    sampleCompanyTypes: '핀테크 · 금융 IT · 엔터프라이즈 SaaS',
    sampleSnippets: [
      '[우대] 컨테이너 이미지·IaC 정적 취약점 스캔을 CI 단계에 통합한 DevSecOps 경험',
      '[우대] ISMS-P·ISO 27001 보안 인증 심사 대응 및 망분리·감사 로그 체계 구축',
    ],
  },
];

export function isValidRole(roleId: string): roleId is RoleId {
  return ROLES.some((r) => r.id === roleId);
}

export function getRole(roleId: RoleId | string): RoleInfo {
  return ROLES.find((r) => r.id === roleId) ?? ROLES[0];
}

export function isValidExperience(expId: string): expId is ExperienceId {
  return EXPERIENCE_LEVELS.some((e) => e.id === expId);
}

export function getExperience(expId: ExperienceId | string): ExperienceLevel {
  return EXPERIENCE_LEVELS.find((e) => e.id === expId) ?? EXPERIENCE_LEVELS[0];
}
