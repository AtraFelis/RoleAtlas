import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { DashboardPage } from './pages/DashboardPage';
import { GatedPlaceholderPage } from './pages/GatedPlaceholderPage';

export const AppRoutes: React.FC = () => {
  return (
    <Routes>
      <Route path="/" element={<DashboardPage />} />
      <Route path="/roles/:roleCode" element={<DashboardPage />} />
      <Route
        path="/compare"
        element={
          <GatedPlaceholderPage
            featureKey="roleComparison"
            title="직무 간 비교"
            description="2~3개 IT 직무의 공통·특화 기술 스택과 직무 역량을 나란히 비교합니다."
          />
        }
      />
      <Route
        path="/experience-gap"
        element={
          <GatedPlaceholderPage
            featureKey="experienceGap"
            title="연차별 역량 격차 비교"
            description="동일 직무 내 신입·주니어(0~2년)와 경력(3년+) 간 요구 비율 격차를 비교합니다."
          />
        }
      />
      <Route
        path="/personal-gap"
        element={
          <GatedPlaceholderPage
            featureKey="personalGap"
            title="개인 역량 분석"
            description="보유 기술과 목표 직무 요구사항을 비교해 우선 학습 역량과 타 직군 적합도를 확인합니다."
          />
        }
      />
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
