import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import { ToastProvider } from '@/context/ToastContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { ProtectedRoute, AdminRoute, UserOnlyRoute } from '@/components/ProtectedRoute';
import { Login } from '@/pages/Login';
import { Register } from '@/pages/Register';
import { ForgotPassword } from '@/pages/ForgotPassword';
import { ResetPassword } from '@/pages/ResetPassword';
import { Dashboard } from '@/pages/Dashboard';
import { UploadDataset } from '@/pages/UploadDataset';
import { EventAnalysis } from '@/pages/EventAnalysis';
import { AnalysisHistory } from '@/pages/AnalysisHistory';
import { Reports } from '@/pages/Reports';
import { AWSServices } from '@/pages/AWSServices';
import { Settings } from '@/pages/Settings';
import { AdminPanel } from '@/pages/AdminPanel';

export function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />

            <Route
              path="/dashboard"
              element={
                <UserOnlyRoute>
                  <Dashboard />
                </UserOnlyRoute>
              }
            />
            <Route
              path="/upload"
              element={
                <UserOnlyRoute>
                  <UploadDataset />
                </UserOnlyRoute>
              }
            />
            <Route
              path="/analysis"
              element={
                <UserOnlyRoute>
                  <EventAnalysis />
                </UserOnlyRoute>
              }
            />
            <Route
              path="/history"
              element={
                <UserOnlyRoute>
                  <AnalysisHistory />
                </UserOnlyRoute>
              }
            />
            <Route
              path="/reports"
              element={
                <UserOnlyRoute>
                  <Reports />
                </UserOnlyRoute>
              }
            />
            <Route
              path="/aws-services"
              element={
                <ProtectedRoute>
                  <AWSServices />
                </ProtectedRoute>
              }
            />
            <Route
              path="/settings"
              element={
                <ProtectedRoute>
                  <Settings />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <AdminRoute>
                  <AdminPanel />
                </AdminRoute>
              }
            />

            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </AuthProvider>
      </ToastProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}

export default App;
