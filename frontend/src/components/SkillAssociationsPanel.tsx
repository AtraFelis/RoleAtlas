import React from 'react';
import { useSkillAssociationsQuery } from '../api/queries';
import type { AssociatedSkillDto, SeniorityFilter } from '../api/types';
import { formatPercentage } from '../utils/format';

interface SkillAssociationsPanelProps {
  roleCode: string;
  skillId: number;
  canonicalName: string;
  seniority: SeniorityFilter;
  onOpenCoEvidence: (
    baseSkillId: number,
    baseSkillName: string,
    associated: AssociatedSkillDto,
  ) => void;
  onJumpToSkillRow: (skillId: number) => void;
}

export const SkillAssociationsPanel: React.FC<SkillAssociationsPanelProps> = ({
  roleCode,
  skillId,
  canonicalName,
  seniority,
  onOpenCoEvidence,
  onJumpToSkillRow,
}) => {
  const { data, isLoading, error } = useSkillAssociationsQuery(
    roleCode,
    skillId,
    seniority,
    5,
  );

  return (
    <div
      className="assoc-panel"
      aria-label={`${canonicalName} 함께 자주 요구되는 기술 Top 5`}
    >
      <div className="assoc-panel__header">
        <span className="assoc-panel__title">함께 자주 요구되는 기술 Top 5</span>
        {data && (
          <span className="assoc-panel__meta mono tabular">
            전체 직무 {data.roleTotalPostings}건 중 {data.baseSkill.canonicalName}{' '}
            기준 공고 {data.basePostingCount}건
          </span>
        )}
      </div>

      {isLoading ? (
        <p className="assoc-panel__note">연관 기술 조합을 불러오는 중입니다...</p>
      ) : error ? (
        <p className="assoc-panel__note" role="alert">
          연관 기술을 불러오지 못했습니다.
        </p>
      ) : !data ? null : !data.sufficientSample ? (
        <p className="assoc-panel__note">
          기준 공고 {data.basePostingCount}건(권장 {data.minBasePostings}건
          이상)으로 동시 출현 비율을 표시하지 않습니다.
        </p>
      ) : data.associatedItems.length === 0 ? (
        <p className="assoc-panel__note">
          동시에 요구된 다른 기술·역량이 없습니다.
        </p>
      ) : (
        <ul className="assoc-list">
          {data.associatedItems.map((assoc) => {
            const pctText = formatPercentage(assoc.coOccurrencePct) ?? '0%';
            return (
              <li key={assoc.skillId} className="assoc-item">
                <button
                  type="button"
                  className="assoc-item__main"
                  onClick={() =>
                    onOpenCoEvidence(
                      data.baseSkill.skillId,
                      data.baseSkill.canonicalName,
                      assoc,
                    )
                  }
                >
                  <span className="assoc-item__name">{assoc.canonicalName}</span>
                  <span className="assoc-item__stat tabular">
                    {assoc.coOccurrenceCount}건 ({pctText})
                  </span>
                </button>
                <button
                  type="button"
                  className="assoc-item__jump"
                  onClick={() => onJumpToSkillRow(assoc.skillId)}
                >
                  표에서 보기
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
