export type ThemeId =
  | 'forest-ochre'
  | 'forest-dark'
  | 'lavender-press'
  | 'newsprint'
  | 'night-edition'
  | 'gazette-mono'
  | 'swiss-poster'
  | 'riso-pastel';

export interface ThemePreview {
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
  isDark: boolean;
  preview: ThemePreview;
}

export const THEME_STORAGE_KEY = 'roleatlas.theme';
export const DEFAULT_THEME_ID: ThemeId = 'forest-ochre';

export const THEMES: ThemeCatalogItem[] = [
  {
    id: 'forest-ochre',
    name: '포레스트 & 오커',
    description: '오트밀 지면 위 딥 포레스트 그린과 오커·러스트 톤의 안정적 기본 배색.',
    isDefault: true,
    isDark: false,
    preview: {
      headerBg: '#233A2E',
      headerLine: '#E8E3D6',
      canvasBg: '#F4F2EC',
      titleLine: '#1A2522',
      bars: ['#2F5E3A', '#B84E1A', '#856B53'],
      swatches: ['#E5E1D6', '#CBD4C7', '#89A68B', '#4F7A57', '#233A2E', '#B84E1A'],
    },
  },
  {
    id: 'forest-dark',
    name: '포레스트 다크',
    description: '딥 포레스트 그린 지면에 라임 골드·코랄 포인트를 더한 저눈부심 배색.',
    isDark: true,
    preview: {
      headerBg: '#23332C',
      headerLine: '#D4E07D',
      canvasBg: '#141C19',
      titleLine: '#ECECE4',
      bars: ['#D4E07D', '#EE874E', '#82C788'],
      swatches: ['#1D2723', '#2B3B34', '#495952', '#82C788', '#D4E07D', '#EE874E'],
    },
  },
  {
    id: 'lavender-press',
    name: '라벤더 프레스',
    description: '바이올렛 마스트헤드, 라일락 지면과 버밀리온 강조색의 에디토리얼 테마.',
    isDark: false,
    preview: {
      headerBg: '#6342F5',
      headerLine: '#FFFFFF',
      canvasBg: '#F2EFFA',
      titleLine: '#1D1833',
      bars: ['#5B67EA', '#E2583E', '#9461E8'],
      swatches: ['#E5DFF8', '#C9BCFA', '#A691F8', '#7B5FF6', '#6342F5', '#E2583E'],
    },
  },
  {
    id: 'newsprint',
    name: '뉴스프린트',
    description: '따뜻한 미코팅 신문지 톤, 블랙 헤더와 코발트·브릭 잉크 배색.',
    isDark: false,
    preview: {
      headerBg: '#1C1B18',
      headerLine: '#F3EFE6',
      canvasBg: '#F3EFE6',
      titleLine: '#1C1B18',
      bars: ['#234E8C', '#A93B2B', '#7C6A50'],
      swatches: ['#E6DFCE', '#C8C2B4', '#8DA0B8', '#4F6E99', '#234E8C', '#1C1B18'],
    },
  },
  {
    id: 'night-edition',
    name: '나이트 에디션 (다크)',
    description: '야간 가독성을 높인 차콜 다크 지면과 앰버 헤더 조합.',
    isDark: true,
    preview: {
      headerBg: '#F2B84B',
      headerLine: '#141519',
      canvasBg: '#121316',
      titleLine: '#F2F3F7',
      bars: ['#7C9BFF', '#F07E5A', '#C69BF5'],
      swatches: ['#1E2233', '#2E3654', '#4A5785', '#7C9BFF', '#F07E5A', '#F2B84B'],
    },
  },
  {
    id: 'gazette-mono',
    name: '가제트 모노',
    description: '순백 지면 위 흑백 명도 대비로 데이터 밀도에 집중하는 모노크롬 테마.',
    isDark: false,
    preview: {
      headerBg: '#111111',
      headerLine: '#FFFFFF',
      canvasBg: '#FFFFFF',
      titleLine: '#111111',
      bars: ['#3D3D3D', '#6E6E6E', '#9E9E9E'],
      swatches: ['#EAEAEA', '#CFCFCF', '#A8A8A8', '#7A7A7A', '#454545', '#111111'],
    },
  },
  {
    id: 'swiss-poster',
    name: '스위스 포스터',
    description: '국제 타이포그래피 양식의 레드·블랙과 코발트 포인트 대비.',
    isDark: false,
    preview: {
      headerBg: '#C9181A',
      headerLine: '#FFFFFF',
      canvasBg: '#F6F5F1',
      titleLine: '#111111',
      bars: ['#C9181A', '#1D4ED8', '#525252'],
      swatches: ['#F6D4D4', '#EBA4A4', '#DF6B6B', '#C9181A', '#1D4ED8', '#111111'],
    },
  },
  {
    id: 'riso-pastel',
    name: '리소 파스텔',
    description: '크림 용지 위 리소그래프 2도 인쇄 감성의 핑크·미디엄 블루 조합.',
    isDark: false,
    preview: {
      headerBg: '#C92166',
      headerLine: '#FFFFFF',
      canvasBg: '#FAF6EC',
      titleLine: '#1E2230',
      bars: ['#0077C2', '#D6246E', '#008B8B'],
      swatches: ['#DCEEF8', '#9FD1EE', '#56AEE0', '#0077C2', '#C92166', '#1E2230'],
    },
  },
];

const VALID_THEME_SET = new Set<string>(THEMES.map((item) => item.id));

export function isValidThemeId(value: string | null | undefined): value is ThemeId {
  return Boolean(value && VALID_THEME_SET.has(value));
}

export function normalizeStoredThemeId(value: string | null | undefined): ThemeId {
  if (value === 'light') return 'forest-ochre';
  if (value === 'dark') return 'forest-dark';
  if (isValidThemeId(value)) return value;
  return DEFAULT_THEME_ID;
}

export function getThemeById(id: ThemeId): ThemeCatalogItem {
  return THEMES.find((item) => item.id === id) ?? THEMES[0];
}
