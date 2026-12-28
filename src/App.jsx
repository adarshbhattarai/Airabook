import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Toaster } from '@/components/ui/toaster';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { ThemeProvider } from '@/context/ThemeContext';
import AppQueryProvider from '@/context/AppQueryProvider';
import { PendingDeletionProvider } from '@/context/PendingDeletionContext';
import AuthLayout from '@/layouts/AuthLayout';
import MarketingLayout from '@/layouts/MarketingLayout';
import AppShell from '@/layouts/AppShell';
import AdminShell from '@/layouts/AdminShell';
import WorkspaceChooser from '@/pages/WorkspaceChooser';
import Home from '@/pages/Home';
import AiraHome from '@/pages/AiraHome';
import Login from '@/pages/Login';
import Signup from '@/pages/Signup';
import ForgotPassword from '@/pages/ForgotPassword';
import EnterpriseHome from '@/pages/EnterpriseHome';
import EnterpriseWorkspaceHub from '@/pages/EnterpriseWorkspaceHub';
import Dashboard from '@/pages/Dashboard';
import Books from '@/pages/Books';
import MovieDetail from '@/pages/MovieDetail';
import Movies from '@/pages/Movies';
import Notifications from '@/pages/Notifications';
import AssetRegistry from '@/pages/Media';
import MyFiles from '@/pages/MyFiles';
import KnowledgeBase from '@/pages/KnowledgeBase';
import WebsiteAgent from '@/pages/WebsiteAgent';
import Notes from '@/pages/Notes';
import CreateBook from '@/pages/CreateBook';
import BabyJournalPreview from '@/pages/BabyJournalPreview';
import Donate from '@/pages/Donate';
import DonateSuccess from '@/pages/DonateSuccess';
import BookDetail from '@/pages/BookDetail';
import Publication from '@/pages/Publication';
import AlbumDetail from '@/pages/AlbumDetail';
import NoteDetail from '@/pages/NoteDetail';
import ErrorPage from '@/pages/ErrorPage';
import ProfileSettings from '@/pages/ProfileSettings';
import AdminDashboard from '@/pages/admin/AdminDashboard';
import EnterpriseApprovals from '@/pages/admin/EnterpriseApprovals';
import UsageCosts from '@/pages/admin/UsageCosts';
import AdminRoute from '@/components/AdminRoute';
import {
  EnterpriseRequestPending,
  EnterpriseSignup,
  PersonalLogin,
  PersonalSignup,
  V2AccountSelector,
} from '@/pages/auth/v2';

// A wrapper to protect routes that require authentication
const PrivateRoute = ({ children, loginPath = '/v2/login' }) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-white">
        <div className="w-8 h-8 border-4 border-app-iris/30 border-t-app-iris rounded-full animate-spin"></div>
      </div>
    );
  }

  return user ? children : <Navigate to={loginPath} replace state={{ from: location }} />;
};

const ThemedAppShell = ({ children }) => (
  <ThemeProvider>
    <AppShell>
      {children}
    </AppShell>
  </ThemeProvider>
);

const ThemedAdminShell = ({ children }) => (
  <ThemeProvider><AdminShell>{children}</AdminShell></ThemeProvider>
);

function App() {
  return (
    <AuthProvider>
      <Router>
      <AppQueryProvider>
      <PendingDeletionProvider>
        <main>
          <Routes>
            {/* Public / marketing routes */}
            <Route path="/aira" element={<MarketingLayout><AiraHome /></MarketingLayout>} />
            <Route path="/" element={<ThemeProvider><Home /></ThemeProvider>} />
            <Route path="/p/:publicationId" element={<ThemeProvider><Publication /></ThemeProvider>} />
            {/* Existing auth routes remain unchanged. */}
            <Route path="/signup" element={<AuthLayout><Signup /></AuthLayout>} />
            <Route path="/login" element={<AuthLayout><Login /></AuthLayout>} />
            <Route path="/forgot-password" element={<AuthLayout><ForgotPassword /></AuthLayout>} />

            {/* Version 2 auth aliases and account-specific pages. */}
            <Route path="/v2/login" element={<V2AccountSelector />} />
            <Route path="/v2/personal-login" element={<PersonalLogin />} />
            <Route path="/v2/personal-signup" element={<PersonalSignup />} />
            <Route path="/v2/chooseWorkspace" element={<PrivateRoute loginPath="/v2/personal-login"><ThemeProvider><WorkspaceChooser /></ThemeProvider></PrivateRoute>} />
            <Route path="/v2/enterprise-login" element={<Navigate to="/v2/personal-login" replace />} />
            <Route
              path="/v2/enterprise-signup"
              element={
                <PrivateRoute loginPath="/v2/personal-login">
                  <ThemedAppShell>
                    <EnterpriseSignup />
                  </ThemedAppShell>
                </PrivateRoute>
              }
            />
            <Route
              path="/v2/enterprise-request-pending"
              element={
                <PrivateRoute loginPath="/v2/personal-login">
                  <ThemedAppShell>
                    <EnterpriseRequestPending />
                  </ThemedAppShell>
                </PrivateRoute>
              }
            />
            <Route
              path="/v2/enterprise-home"
              element={
                <PrivateRoute loginPath="/v2/personal-login">
                  <ThemedAppShell><Dashboard /></ThemedAppShell>
                </PrivateRoute>
              }
            />
            <Route
              path="/v2/enterprise-home/administration"
              element={
                <PrivateRoute loginPath="/v2/personal-login">
                  <ThemedAppShell><EnterpriseHome /></ThemedAppShell>
                </PrivateRoute>
              }
            />
            <Route
              path="/v2/enterprise-home/knowledge-base"
              element={<PrivateRoute loginPath="/v2/personal-login"><ThemedAppShell><KnowledgeBase /></ThemedAppShell></PrivateRoute>}
            />
            <Route
              path="/v2/enterprise-home/our-agent"
              element={<PrivateRoute loginPath="/v2/personal-login"><ThemedAppShell><WebsiteAgent /></ThemedAppShell></PrivateRoute>}
            />
            <Route
              path="/v2/workspaces"
              element={
                <PrivateRoute loginPath="/v2/personal-login">
                  <ThemedAppShell>
                    <EnterpriseWorkspaceHub />
                  </ThemedAppShell>
                </PrivateRoute>
              }
            />

            {/* Authenticated app routes */}
            <Route
              path="/dashboard"
              element={
                <PrivateRoute>
                  <ThemedAppShell>
                    <Dashboard />
                  </ThemedAppShell>
                </PrivateRoute>
              }
            />
            <Route
              path="/books"
              element={
                <PrivateRoute>
                  <ThemedAppShell>
                    <Books />
                  </ThemedAppShell>
                </PrivateRoute>
              }
            />
            <Route
              path="/movies"
              element={
                <PrivateRoute>
                  <ThemedAppShell>
                    <Movies />
                  </ThemedAppShell>
                </PrivateRoute>
              }
            />
            <Route
              path="/movies/:bookId/:movieId"
              element={
                <PrivateRoute>
                  <ThemedAppShell>
                    <MovieDetail />
                  </ThemedAppShell>
                </PrivateRoute>
              }
            />
            <Route
              path="/notifications"
              element={
                <PrivateRoute>
                  <ThemedAppShell>
                    <Notifications />
                  </ThemedAppShell>
                </PrivateRoute>
              }
            />
            <Route
              path="/files"
              element={<PrivateRoute><ThemedAppShell><MyFiles /></ThemedAppShell></PrivateRoute>}
            />
            <Route
              path="/media"
              element={
                <PrivateRoute>
                  <ThemedAppShell>
                    <AssetRegistry />
                  </ThemedAppShell>
                </PrivateRoute>
              }
            />
            <Route
              path="/media/album/:bookId"
              element={
                <PrivateRoute>
                  <ThemedAppShell>
                    <AlbumDetail />
                  </ThemedAppShell>
                </PrivateRoute>
              }
            />
            <Route
              path="/notes"
              element={
                <PrivateRoute>
                  <ThemedAppShell>
                    <Notes />
                  </ThemedAppShell>
                </PrivateRoute>
              }
            />
            <Route
              path="/notes/:id"
              element={
                <PrivateRoute>
                  <ThemedAppShell>
                    <NoteDetail />
                  </ThemedAppShell>
                </PrivateRoute>
              }
            />
            <Route
              path="/create-book"
              element={
                <PrivateRoute>
                  <ThemedAppShell>
                    <CreateBook />
                  </ThemedAppShell>
                </PrivateRoute>
              }
            />
            <Route
              path="/baby-journal-preview"
              element={
                <PrivateRoute>
                  <ThemedAppShell>
                    <BabyJournalPreview />
                  </ThemedAppShell>
                </PrivateRoute>
              }
            />
            <Route
              path="/book/:bookId"
              element={
                <PrivateRoute>
                  <ThemedAppShell>
                    <BookDetail />
                  </ThemedAppShell>
                </PrivateRoute>
              }
            />
            <Route
              path="/book/:bookId/view"
              element={
                <PrivateRoute>
                  <ThemedAppShell>
                    <BookDetail />
                  </ThemedAppShell>
                </PrivateRoute>
              }
            />
            <Route
              path="/billing"
              element={
                <PrivateRoute>
                  <ThemedAppShell>
                    <Donate />
                  </ThemedAppShell>
                </PrivateRoute>
              }
            />
            <Route
              path="/donate"
              element={
                <PrivateRoute>
                  <ThemedAppShell>
                    <Donate />
                  </ThemedAppShell>
                </PrivateRoute>
              }
            />
            <Route
              path="/billing/success"
              element={<ThemeProvider><DonateSuccess /></ThemeProvider>}
            />
            <Route
              path="/donate/success"
              element={<ThemeProvider><DonateSuccess /></ThemeProvider>}
            />
            <Route
              path="/settings"
              element={
                <PrivateRoute>
                  <ThemedAppShell>
                    <ProfileSettings />
                  </ThemedAppShell>
                </PrivateRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <AdminRoute>
                  <ThemedAdminShell>
                    <AdminDashboard />
                  </ThemedAdminShell>
                </AdminRoute>
              }
            />
            <Route
              path="/admin/usage"
              element={
                <AdminRoute>
                  <ThemedAdminShell>
                    <UsageCosts />
                  </ThemedAdminShell>
                </AdminRoute>
              }
            />
            <Route
              path="/admin/enterprise-approvals"
              element={
                <AdminRoute>
                  <ThemedAdminShell>
                    <EnterpriseApprovals />
                  </ThemedAdminShell>
                </AdminRoute>
              }
            />
            <Route path="/error" element={<ErrorPage />} />
            <Route path="*" element={<Navigate to="/error" replace />} />
          </Routes>
        </main>
        <Toaster />
      </PendingDeletionProvider>
      </AppQueryProvider>
      </Router>
    </AuthProvider>
  );
}

export default App;
