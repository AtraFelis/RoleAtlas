import React from 'react';
import type {
  CompareItem,
  CompareView,
  ExperienceId,
  RoleInfo,
  TooltipPayload,
} from '../types/roleAtlas';

interface ExperienceCompareSectionProps {
  roleInfo: RoleInfo;
  experience: ExperienceId;
  compareItems: CompareItem[];
  compareView: CompareView;
  animKey: string;
  onChangeCompareView: (view: CompareView) => void;
  onShowTooltip: (payload: TooltipPayload) => void;
  onMoveTooltip: (x: number, y: number) => void;
  onHideTooltip: () => void;
}

export const ExperienceCompareSection: React.FC<ExperienceCompareSectionProps> = ({
  roleInfo,
  experience,
  compareItems,
  compareView,
  animKey,
  onChangeCompareView,
  onShowTooltip,
  onMoveTooltip,
  onHideTooltip,
}) => {
  const w = 920;
  const rowH = 48;
  const padL = 248;
  const padR = 112;
  const padT = 18;
  const padB = 34;
  const chartW = w - padL - padR;
  const chartH = compareItems.length * rowH;
  const h = padT + chartH + padB;
  const ticks = [0, 20, 40, 60, 80, 100];

  const junRadius = experience === 'junior' ? 8.5 : 7;
  const senRadius = experience === 'senior' ? 8.5 : 7;
  const junOpacity = experience === 'senior' ? 0.45 : 1;
  const senOpacity = experience === 'junior' ? 0.45 : 1;

  return (
    <section
      id="section-compare"
      className="surface-paper"
      aria-labelledby="sec2-title"
    >
      <div className="section-head">
        <div className="section-head__copy">
          <span className="section-kicker">02. 연차별 역량 격차</span>
          <h2 id="sec2-title" className="section-title">
            신입(0~2년) vs 경력(3년+) 요구 역량 비교
          </h2>
          <p className="section-desc">
            신입과 경력 채용 공고 사이에서 요구 비중이 크게 벌어지는 핵심 기술·설계·운영 역량을 비교합니다.
          </p>
        </div>

        <div className="card-segmented" role="tablist" aria-label="비교 보기 방식">
          <button
            type="button"
            className={`card-segmented__btn${compareView === 'chart' ? ' is-active' : ''}`}
            onClick={() => onChangeCompareView('chart')}
          >
            비교 차트
          </button>
          <button
            type="button"
            className={`card-segmented__btn${compareView === 'matrix' ? ' is-active' : ''}`}
            onClick={() => onChangeCompareView('matrix')}
          >
            역량 매트릭스
          </button>
        </div>
      </div>

      {compareView === 'chart' ? (
        <>
          <div className="chart-stage">
            <svg
              key={animKey}
              className="chart-svg"
              viewBox={`0 0 ${w} ${h}`}
              role="img"
              aria-label="신입과 경력 채용 공고의 요구 역량 비교 차트"
            >
              {ticks.map((t) => {
                const x = padL + (t / 100) * chartW;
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
              <text
                x={w - 14}
                y={padT - 4}
                textAnchor="end"
                fill="var(--chart-ink-soft)"
                fontSize={11}
                fontWeight={600}
                fontFamily="var(--font-sans)"
              >
                경력 격차
              </text>

              {compareItems.map((it, idx) => {
                const y = padT + idx * rowH;
                const cy = y + rowH / 2;
                const xJun = padL + (it.juniorPct / 100) * chartW;
                const xSen = padL + (it.seniorPct / 100) * chartW;
                const xLeft = Math.min(xJun, xSen);
                const segW = Math.max(2, Math.abs(xSen - xJun));
                const diff = it.seniorPct - it.juniorPct;
                const diffText =
                  diff > 0 ? `+${diff}%p` : diff < 0 ? `${diff}%p` : '0%p';
                const diffColor =
                  diff >= 15
                    ? 'var(--accent-senior)'
                    : diff <= -8
                      ? 'var(--accent-junior)'
                      : 'var(--chart-ink-soft)';
                const connColor =
                  diff >= 0 ? 'var(--accent-senior)' : 'var(--accent-junior)';

                const junLabelX = xJun <= xSen ? xJun - 13 : xJun + 13;
                const junAnchor = xJun <= xSen ? 'end' : 'start';
                const senLabelX = xSen >= xJun ? xSen + 13 : xSen - 13;
                const senAnchor = xSen >= xJun ? 'start' : 'end';

                const tipTitle = `${it.name} · ${it.domain}`;
                const tipBody = `신입(0~2년) ${it.juniorPct}%  vs  경력(3년+) ${it.seniorPct}% (${diffText})`;
                const tipMeta = `신입: ${it.juniorExpectation} / 경력: ${it.seniorExpectation}`;

                return (
                  <g
                    key={it.name}
                    className="dumbbell-group"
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
                      className="dumbbell-row-bg"
                      x={0}
                      y={y}
                      width={w}
                      height={rowH}
                      rx={8}
                    />
                    <text
                      x={padL - 14}
                      y={cy - 2}
                      textAnchor="end"
                      fill="var(--chart-ink)"
                      fontSize={13}
                      fontWeight={600}
                      fontFamily="var(--font-sans)"
                    >
                      {it.name}
                    </text>
                    <text
                      x={padL - 14}
                      y={cy + 13}
                      textAnchor="end"
                      fill="var(--chart-ink-soft)"
                      fontSize={11}
                      fontFamily="var(--font-sans)"
                    >
                      {it.domain}
                    </text>
                    <line
                      x1={padL}
                      y1={cy}
                      x2={padL + chartW}
                      y2={cy}
                      stroke="var(--chart-track)"
                      strokeWidth={4}
                      strokeLinecap="round"
                    />
                    <rect
                      className="dumbbell-connector"
                      x={xLeft}
                      y={cy - 3}
                      width={segW}
                      height={6}
                      rx={3}
                      fill={connColor}
                      fillOpacity={0.34}
                      style={{ animationDelay: `${idx * 40}ms` }}
                    />
                    <circle
                      className="dumbbell-dot"
                      cx={xJun}
                      cy={cy}
                      r={junRadius}
                      fill="var(--accent-junior)"
                      fillOpacity={junOpacity}
                      stroke="var(--chart-dot-stroke)"
                      strokeWidth={2}
                      style={{ animationDelay: `${idx * 40 + 40}ms` }}
                    />
                    <circle
                      className="dumbbell-dot"
                      cx={xSen}
                      cy={cy}
                      r={senRadius}
                      fill="var(--accent-senior)"
                      fillOpacity={senOpacity}
                      stroke="var(--chart-dot-stroke)"
                      strokeWidth={2}
                      style={{ animationDelay: `${idx * 40 + 90}ms` }}
                    />
                    <text
                      x={junLabelX}
                      y={cy + 4}
                      textAnchor={junAnchor}
                      fill="var(--accent-junior)"
                      fillOpacity={junOpacity}
                      fontSize={11}
                      fontWeight={experience === 'junior' ? 700 : 600}
                      fontFamily="var(--font-mono)"
                    >
                      {it.juniorPct}%
                    </text>
                    <text
                      x={senLabelX}
                      y={cy + 4}
                      textAnchor={senAnchor}
                      fill="var(--accent-senior)"
                      fillOpacity={senOpacity}
                      fontSize={11}
                      fontWeight={experience === 'senior' ? 700 : 600}
                      fontFamily="var(--font-mono)"
                    >
                      {it.seniorPct}%
                    </text>
                    <text
                      x={w - 14}
                      y={cy + 4}
                      textAnchor="end"
                      fill={diffColor}
                      fontSize={12.5}
                      fontWeight={600}
                      fontFamily="var(--font-mono)"
                    >
                      {diffText}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="chart-footer">
            <div className="legend-row">
              <span className="legend-item">
                <span
                  className="legend-swatch legend-swatch--dot"
                  style={{ background: 'var(--accent-junior)' }}
                />
                신입 (0~2년) 요구 비중
              </span>
              <span className="legend-item">
                <span
                  className="legend-swatch legend-swatch--dot"
                  style={{ background: 'var(--accent-senior)' }}
                />
                경력 (3년+) 요구 비중
              </span>
            </div>
            <span className="mono">
              각 행에 마우스를 올리면 연차별 기대 역량 요약 표시
            </span>
          </div>
        </>
      ) : (
        <div className="matrix-wrap">
          <table className="matrix-table">
            <thead>
              <tr>
                <th>역량 영역</th>
                <th className={experience === 'junior' ? 'matrix-col-focus' : ''}>
                  신입 (0~2년) 요구 비중 및 기대치
                </th>
                <th className={experience === 'senior' ? 'matrix-col-focus' : ''}>
                  경력 (3년+) 요구 비중 및 기대치
                </th>
                <th className="is-right">경력 격차</th>
              </tr>
            </thead>
            <tbody>
              {compareItems.map((it, idx) => {
                const diff = it.seniorPct - it.juniorPct;
                const diffStr =
                  diff > 0 ? `+${diff}%p` : diff < 0 ? `${diff}%p` : '0%p';
                const diffClass =
                  diff >= 15
                    ? 'gap-text--senior'
                    : diff <= -8
                      ? 'gap-text--junior'
                      : 'gap-text--even';
                const diffLabel =
                  diff >= 15
                    ? '경력 핵심'
                    : diff <= -8
                      ? '신입 비중↑'
                      : '공통 필수';

                return (
                  <tr key={it.name}>
                    <td style={{ width: '24%' }}>
                      <div className="matrix-skill-name">{it.name}</div>
                      <div className="matrix-domain">{it.domain}</div>
                    </td>
                    <td
                      style={{
                        width: '31%',
                        opacity: experience === 'senior' ? 0.55 : 1,
                      }}
                    >
                      <div className="matrix-meter-cell">
                        <div className="matrix-meter-head">
                          <span
                            className="mono"
                            style={{
                              fontWeight: 600,
                              color: 'var(--accent-junior)',
                            }}
                          >
                            {it.juniorPct}%
                          </span>
                        </div>
                        <div className="matrix-meter-track">
                          <div
                            className="matrix-meter-fill"
                            style={{
                              width: `${it.juniorPct}%`,
                              background: 'var(--accent-junior)',
                              animationDelay: `${idx * 35}ms`,
                            }}
                          />
                        </div>
                        <div className="matrix-expectation">
                          {it.juniorExpectation}
                        </div>
                      </div>
                    </td>
                    <td
                      style={{
                        width: '31%',
                        opacity: experience === 'junior' ? 0.55 : 1,
                      }}
                    >
                      <div className="matrix-meter-cell">
                        <div className="matrix-meter-head">
                          <span
                            className="mono"
                            style={{
                              fontWeight: 600,
                              color: 'var(--accent-senior)',
                            }}
                          >
                            {it.seniorPct}%
                          </span>
                        </div>
                        <div className="matrix-meter-track">
                          <div
                            className="matrix-meter-fill"
                            style={{
                              width: `${it.seniorPct}%`,
                              background: 'var(--accent-senior)',
                              animationDelay: `${idx * 35 + 45}ms`,
                            }}
                          />
                        </div>
                        <div className="matrix-expectation">
                          {it.seniorExpectation}
                        </div>
                      </div>
                    </td>
                    <td className="is-right" style={{ width: '14%' }}>
                      <div className={`gap-text ${diffClass}`}>{diffStr}</div>
                      <div className="matrix-domain">{diffLabel}</div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="compare-summary">
        <div className="compare-summary__col">
          <span className="compare-summary__label">
            신입 (0~2년) 핵심 평가 포인트
          </span>
          <p className="compare-summary__text">{roleInfo.juniorTakeaway}</p>
        </div>
        <div className="compare-summary__col">
          <span className="compare-summary__label">
            경력 (3년+) 핵심 변별 포인트
          </span>
          <p className="compare-summary__text">{roleInfo.seniorTakeaway}</p>
        </div>
      </div>
    </section>
  );
};
