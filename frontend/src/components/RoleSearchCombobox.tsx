import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { RoleSummaryItemDto } from '../api/types';
import { ROLE_SEARCH_ALIASES } from '../utils/format';

interface RoleSearchComboboxProps {
  roles: RoleSummaryItemDto[];
  selectedRoleCode: string;
  activeOriginalTitles?: string[];
  onSelectRole: (roleCode: string) => void;
}

export const RoleSearchCombobox: React.FC<RoleSearchComboboxProps> = ({
  roles,
  selectedRoleCode,
  activeOriginalTitles = [],
  onSelectRole,
}) => {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const blurTimerRef = useRef<number | null>(null);
  const listboxId = useId();
  const inputId = useId();

  useEffect(() => {
    return () => {
      if (blurTimerRef.current !== null) {
        window.clearTimeout(blurTimerRef.current);
      }
    };
  }, []);

  const filteredRoles = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return roles;
    return roles.filter((role) => {
      const aliases = ROLE_SEARCH_ALIASES[role.roleCode] ?? [];
      const extraTitles =
        role.roleCode === selectedRoleCode ? activeOriginalTitles : [];
      const haystack = [
        role.roleName,
        role.roleCode,
        ...aliases,
        ...extraTitles,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(trimmed);
    });
  }, [activeOriginalTitles, query, roles, selectedRoleCode]);

  const safeHighlight =
    filteredRoles.length > 0
      ? Math.min(highlightedIndex, filteredRoles.length - 1)
      : -1;

  const handleSelect = (roleCode: string) => {
    onSelectRole(roleCode);
    setQuery('');
    setIsOpen(false);
    setHighlightedIndex(0);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        setHighlightedIndex(0);
        return;
      }
      if (filteredRoles.length > 0) {
        setHighlightedIndex((prev) => (prev + 1) % filteredRoles.length);
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        setHighlightedIndex(Math.max(0, filteredRoles.length - 1));
        return;
      }
      if (filteredRoles.length > 0) {
        setHighlightedIndex(
          (prev) => (prev - 1 + filteredRoles.length) % filteredRoles.length,
        );
      }
    } else if (event.key === 'Enter') {
      if (isOpen && safeHighlight >= 0 && filteredRoles[safeHighlight]) {
        event.preventDefault();
        handleSelect(filteredRoles[safeHighlight].roleCode);
      }
    } else if (event.key === 'Escape') {
      setIsOpen(false);
    }
  };

  const activeDescendant =
    isOpen && safeHighlight >= 0 && filteredRoles[safeHighlight]
      ? `${listboxId}-opt-${filteredRoles[safeHighlight].roleCode}`
      : undefined;

  return (
    <div className="role-combobox">
      <label htmlFor={inputId} className="visually-hidden">
        직군 검색 (직무명 또는 별칭 입력)
      </label>
      <input
        id={inputId}
        type="text"
        role="combobox"
        className="role-combobox__input"
        placeholder="직군 빠른 검색 (예: 서버, 프론트, MLOps, 보안)"
        value={query}
        aria-expanded={isOpen}
        aria-controls={listboxId}
        aria-autocomplete="list"
        aria-activedescendant={activeDescendant}
        onFocus={() => {
          if (blurTimerRef.current !== null) {
            window.clearTimeout(blurTimerRef.current);
            blurTimerRef.current = null;
          }
          setIsOpen(true);
        }}
        onBlur={() => {
          blurTimerRef.current = window.setTimeout(() => {
            blurTimerRef.current = null;
            setIsOpen(false);
          }, 120);
        }}
        onChange={(event) => {
          setQuery(event.target.value);
          setIsOpen(true);
          setHighlightedIndex(0);
        }}
        onKeyDown={handleKeyDown}
      />

      {isOpen && (
        <ul
          id={listboxId}
          role="listbox"
          aria-label="직군 검색 결과"
          className="role-combobox__list"
        >
          {filteredRoles.length === 0 ? (
            <li className="role-combobox__empty" role="presentation">
              일치하는 직군이 없습니다
            </li>
          ) : (
            filteredRoles.map((role, index) => {
              const isHighlighted = index === safeHighlight;
              const isCurrent = role.roleCode === selectedRoleCode;
              return (
                <li
                  key={role.roleCode}
                  id={`${listboxId}-opt-${role.roleCode}`}
                  role="option"
                  aria-selected={isHighlighted}
                  className={`role-combobox__option${
                    isHighlighted ? ' is-highlighted' : ''
                  }${isCurrent ? ' is-current' : ''}`}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    handleSelect(role.roleCode);
                  }}
                >
                  <span className="role-combobox__name">{role.roleName}</span>
                  <span className="role-combobox__meta mono">
                    {role.roleCode} · {role.totalPostings}건
                  </span>
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
};
