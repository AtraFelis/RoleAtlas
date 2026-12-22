import React, { useMemo } from 'react';
import type {
  ExperienceId,
  ExperienceLevel,
  RoleInfo,
  StackItem,
  StackMode,
  TooltipPayload,
} from '../types/roleAtlas';
import { formatSignedDelta } from '../utils/roleHelpers';

interface StackFrequencySectionProps {
  roleInfo: RoleInfo;
  experience: ExperienceId;
  expInfo: ExperienceLevel;
  stacks: StackItem[];
  stackMode: StackMode;
  activePostings: number;
  ownedSet: Record<string, boolean>;
  animKey: string;
  onChangeStackMode: (mode: StackMode) => void;
  onResetExperienceToAll: () => void;
  onSelectBarKeyword: (keyword: string) => void;
  onShowTooltip: (payload: TooltipPayload) => void;
  onMoveTooltip: (x: number, y: number) => void;
  onHideTooltip: () => void;
}

export const StackFrequencySection: React.FC<StackFrequencySectionProps> = ({
  roleInfo,
  experience,
  expInfo,
  stacks,
  stackMode,
  activePostings,
  ownedSet,
  animKey,
  onChangeStackMode,
  onResetExperienceToAll,
  onSelectBarKeyword,
  onShowTooltip,
  onMoveTooltip,
  onHideTooltip,
}) => {
  const getValuePct = (it: StackItem): number => {
    if (experience === 'junior') return it.juniorPct;
    if (experience === 'senior') return it.seniorPct;
    if (stackMode === 'required') return it.requiredPct;
    if (stackMode === 'preferred') return it.preferredPct;
    return it.totalPct;
  };

  const sortedStacks = useMemo(
    () => [...stacks].sort((a, b) => getValuePct(b) - getValuePct(a)),
    [stacks, experience, stackMode]
  );

  const w = 920;
  const rowH = 42;
  const padL = 216;
  const padR = 166;
  const padT = 16;
  const padB = 34;
  const chartW = w - padL - padR;
  const chartH = sortedStacks.length * rowH;
  const h = padT + chartH + padB;

  let maxAxis = 100;
  if (experience === 'all' && stackMode === 'preferred') {
    const peakPref = Math.max(40, ...sortedStacks.map((it) => it.preferredPct));
    maxAxis = Math.min(100, Math.ceil(peakPref / 10) * 10 + 10);
  }

  const ticks =
    experience === 'all' && stackMode === 'preferred'
      ? [
          0,
          Math.round(maxAxis * 0.25),
          Math.round(maxAxis * 0.5),
          Math.round(maxAxis * 0.75),
          maxAxis,
        ]
      : [0, 20, 40, 60, 80, 100];

  return (
    <section
      id="section-stacks"
      className="surface-paper"
      aria-labelledby="sec1-title"
    >
      <div className="section-head">
        <div className="section-head__copy">
          <span className="section-kicker">01. 핵심 기술 스택 분석</span>
          <h2 id="sec1-title" className="section-title">
            {roleInfo.label}
            {experience !== 'all' ? ` · ${expInfo.shortLabel}` : ''} 핵심 기술 스택 출현 빈도
          </h2>
          <p className="section-desc">
            채용 공고에서 가장 자주 요구되는 상위 10개 기술 스택입니다. 막대를 클릭하면 하단 키워드 표에서 실제 공고 문구를 바로 조회합니다.
          </p>
        </div>

        {experience === 'all' ? (
          <div
            className="card-segmented"
            role="tablist"
            aria-label="기술 스택 집계 기준"
          >
            <button
              type="button"
              className={`card-segmented__btn${stackMode === 'all' ? ' is-active' : ''}`}
              onClick={() => onChangeStackMode('all')}
            >
              전체 (필수+우대)
            </button>
            <button
              type="button"
              className={`card-segmented__btn${stackMode === 'required' ? ' is-active' : ''}`}
              onClick={() => onChangeStackMode('required')}
            >
              필수 요건만
            </button>
            <button
              type="button"
              className={`card-segmented__btn${stackMode === 'preferred' ? ' is-active' : ''}`}
              onClick={() => onChangeStackMode('preferred')}
            >
              우대 사항만
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="card-action-btn"
            onClick={onResetExperienceToAll}
          >
            전체 연차로 필수·우대 분할 보기
          </button>
        )}
      </div>

      <div className="chart-stage">
        <svg
          key={animKey}
          className="chart-svg"
          viewBox={`0 0 ${w} ${h}`}
          role="img"
          aria-label="직무별 핵심 기술 스택 출현 빈도 가로 막대 차트"
        >
          {ticks.map((t) => {
            const x = padL + (t / maxAxis) * chartW;
            return (
              <g key={t}>
                <line
                  x1={x}
                  y1={padT}
                  x2={x}
                  y2={padT + chartH}
                  stroke="var(--chart-grid)"
                  strokeWidth={1}
                />
                <text
                  x={x}
                  y={padT + chartH + 20}
                  textAnchor="middle"
                  fill="var(--chart-ink-soft)"
                  fontSize={11}
                  fontFamily="var(--font-mono)"
                >
                  {t}%
                </text>
              </g>
            );
          })}

          <line
            x1={padL}
            y1={padT}
            x2={padL}
            y2={padT + chartH}
            stroke="var(--chart-axis)"
            strokeWidth={1}
          />

          {sortedStacks.map((it, idx) => {
            const y = padT + idx * rowH;
            const barY = y + 11;
            const barH = 20;
            const isTop = idx === 0;
            const isOwned = !!ownedSet[it.name];

            const valPct = getValuePct(it);
            const reqW = Math.max(0, (it.requiredPct / maxAxis) * chartW);
            const prefW = Math.max(0, (it.preferredPct / maxAxis) * chartW);
            const singleW = Math.max(4, (valPct / maxAxis) * chartW);

            const countForMode =
              experience === 'all' && stackMode === 'all'
                ? it.mentions
                : Math.max(1, Math.round((activePostings * valPct) / 100));

            const valueLabel = `${valPct}% (${countForMode}건)`;
            const tipTitle = `${it.name} (${it.category})`;
            const tipBody = `전체 ${it.totalPct}% · 필수 ${it.requiredPct}% · 우대 ${it.preferredPct}%`;
            const tipMeta = `신입 ${it.juniorPct}% vs 경력 ${it.seniorPct}% · 전월 대비 ${formatSignedDelta(
              it.trendDelta
            )}${isOwned ? ' · 보유 기술로 체크됨' : ' · 클릭 시 공고 키워드 검색'}`;

            const searchToken = it.name.split('/')[0].split('(')[0].trim();

            return (
              <g
                key={it.name}
                className="hbar-group"
                tabIndex={0}
                role="button"
                aria-label={`${it.name} 출현 빈도 ${valPct}%`}
                onClick={() => onSelectBarKeyword(searchToken)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectBarKeyword(searchToken);
                  }
                }}
                onMouseEnter={(e) =>
                  onShowTooltip({
                    title: tipTitle,
                    body: tipBody,
                    meta: tipMeta,
                    x: e.clientX,
                    y: e.clientY,
                  })
                }
                onMouseMove={(e) => onMoveTooltip(e.clientX, e.clientY)}
                onMouseLeave={onHideTooltip}
              >
                <rect
                  className="hbar-row-bg"
                  x={0}
                  y={y}
                  width={w}
                  height={rowH}
                  rx={8}
                />
                <text
                  x={padL - 14}
                  y={y + 25}
                  textAnchor="end"
                  fill="var(--chart-ink)"
                  fontSize={13}
                  fontWeight={isTop ? 700 : 600}
                  fontFamily="var(--font-sans)"
                >
                  {it.name}
                </text>
                <rect
                  x={padL}
                  y={barY}
                  width={chartW}
                  height={barH}
                  rx={4}
                  fill="var(--chart-track)"
                />

                {experience !== 'all' ? (
                  <rect
                    className="hbar-rect"
                    x={padL}
                    y={barY}
                    width={singleW}
                    height={barH}
                    rx={4}
                    fill={
                      experience === 'junior'
                        ? 'var(--accent-junior)'
                        : 'var(--accent-senior)'
                    }
                    fillOpacity={isTop ? 1 : 0.84}
                    style={{ animationDelay: `${idx * 35}ms` }}
                  />
                ) : stackMode === 'all' ? (
                  <>
                    <rect
                      className="hbar-rect"
                      x={padL}
                      y={barY}
                      width={reqW}
                      height={barH}
                      rx={4}
                      fill={
                        isTop
                          ? 'var(--chart-bar-peak)'
                          : 'var(--chart-bar-primary)'
                      }
                      style={{ animationDelay: `${idx * 35}ms` }}
                    />
                    {prefW > 1 && (
                      <rect
                        className="hbar-rect"
                        x={padL + reqW + 2}
                        y={barY}
                        width={Math.max(2, prefW - 2)}
                        height={barH}
                        rx={4}
                        fill="var(--chart-bar-secondary)"
                        style={{ animationDelay: `${idx * 35 + 60}ms` }}
                      />
                    )}
                  </>
                ) : (
                  <rect
                    className="hbar-rect"
                    x={padL}
                    y={barY}
                    width={singleW}
                    height={barH}
                    rx={4}
                    fill={
                      isTop
                        ? 'var(--chart-bar-peak)'
                        : stackMode === 'required'
                          ? 'var(--chart-bar-primary)'
                          : 'var(--chart-bar-secondary)'
                    }
                    style={{ animationDelay: `${idx * 35}ms` }}
                  />
                )}

                <text
                  x={padL + chartW + 14}
                  y={y + 25}
                  textAnchor="start"
                  fill="var(--chart-ink)"
                  fontSize={12.5}
                  fontWeight={600}
                  fontFamily="var(--font-mono)"
                >
                  {valueLabel}
                </text>

                {isOwned && (
                  <text
                    x={w - 8}
                    y={y + 25}
                    textAnchor="end"
                    fill="var(--accent-junior)"
                    fontSize={11.5}
                    fontWeight={700}
                    fontFamily="var(--font-sans)"
                  >
                    보유 ✓
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      <div className="chart-footer">
        <div className="legend-row">
          {experience === 'junior' ? (
            <>
              <span className="legend-item">
                <span
                  className="legend-swatch"
                  style={{ background: 'var(--accent-junior)' }}
                />
                신입 (0~2년) 공고 요구 비중(%)
              </span>
              <span className="legend-item">
                체크한 보유 기술은 우측에{' '}
                <strong style={{ color: 'var(--accent-junior)' }}>보유 ✓</strong>{' '}
                표시
              </span>
            </>
          ) : experience === 'senior' ? (
            <>
              <span className="legend-item">
                <span
                  className="legend-swatch"
                  style={{ background: 'var(--accent-senior)' }}
                />
                경력 (3년+) 공고 요구 비중(%)
              </span>
              <span className="legend-item">
                체크한 보유 기술은 우측에{' '}
                <strong style={{ color: 'var(--accent-junior)' }}>보유 ✓</strong>{' '}
                표시
              </span>
            </>
          ) : stackMode === 'all' ? (
            <>
              <span className="legend-item">
                <span
                  className="legend-swatch"
                  style={{ background: 'var(--chart-bar-peak)' }}
                />
                1위 핵심 기술(필수)
              </span>
              <span className="legend-item">
                <span
                  className="legend-swatch"
                  style={{ background: 'var(--chart-bar-primary)' }}
                />
                필수 요건 비중
              </span>
              <span className="legend-item">
                <span
                  className="legend-swatch"
                  style={{ background: 'var(--chart-bar-secondary)' }}
                />
                우대 사항 비중
              </span>
            </>
          ) : stackMode === 'required' ? (
            <span className="legend-item">
              <span
                className="legend-swatch"
                style={{ background: 'var(--chart-bar-primary)' }}
              />
              필수 요건 출현율(%)
            </span>
          ) : (
            <span className="legend-item">
              <span
                className="legend-swatch"
                style={{ background: 'var(--chart-bar-secondary)' }}
              />
              우대 사항 출현율(%)
            </span>
          )}
        </div>
        <span className="mono">
          모수: {activePostings}건 ({roleInfo.label} · {expInfo.label})
        </span>
      </div>
    </section>
  );
};
