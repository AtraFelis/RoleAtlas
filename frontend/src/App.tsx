import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { DashboardPage } from './pages/DashboardPage';
import { ExperienceGapPage } from './pages/ExperienceGapPage';
import { GatedPlaceholderPage } from './pages/GatedPlaceholderPage';
import { PersonalGapPage } from './pages/PersonalGapPage';
import { RoleComparePage } from './pages/RoleComparePage';

export const AppRoutes: React.FC = () => {
  return (
    <Routes>
      <Route path="/" element={<DashboardPage />} />
      <Route path="/roles/:roleCode" element={<DashboardPage />} />
      <Route path="/compare" element={<RoleComparePage />} />
      <Route path="/experience-gap" element={<ExperienceGapPage />} />
      <Route path="/personal-gap" element={<PersonalGapPage />} />
      <Route
        path="/trends"
        element={
          <GatedPlaceholderPage
            featureKey="trends"
            title="기술 수요 추이"
            description="월별·분기별 공고 기준일에 따라 주요 기술 요구 비율과 변화폭(%p)을 추적합니다."
          />
        }
      />
      <Route
        path="/companies"
        element={
          <GatedPlaceholderPage
            featureKey="companies"
            title="기업별 역량 분석"
            description="최근 12개월 기업별 공고에서 반복적으로 요구되는 기술과 역량을 분석합니다."
          />
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
};

export default App;
