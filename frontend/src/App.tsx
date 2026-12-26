import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { CompaniesPage } from './pages/CompaniesPage';
import { DashboardPage } from './pages/DashboardPage';
import { ExperienceGapPage } from './pages/ExperienceGapPage';
import { PersonalGapPage } from './pages/PersonalGapPage';
import { RoleComparePage } from './pages/RoleComparePage';
import { TrendsPage } from './pages/TrendsPage';

export const AppRoutes: React.FC = () => {
  return (
    <Routes>
      <Route path="/" element={<DashboardPage />} />
      <Route path="/roles/:roleCode" element={<DashboardPage />} />
      <Route path="/compare" element={<RoleComparePage />} />
      <Route path="/experience-gap" element={<ExperienceGapPage />} />
      <Route path="/personal-gap" element={<PersonalGapPage />} />
      <Route path="/trends" element={<TrendsPage />} />
      <Route path="/companies" element={<CompaniesPage />} />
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
