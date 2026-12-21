import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useMemo } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./auth/AuthProvider";
import { confirmationPath } from "./auth/confirmation";
import { AppShell } from "./components/AppShell";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { AuthPage } from "./pages/AuthPage";
import { ConfirmationRoute } from "./pages/ConfirmEmailPage";
import { DashboardPage } from "./pages/DashboardPage";
import { GoalFormPage } from "./pages/GoalFormPage";
import { LandingPage } from "./pages/LandingPage";
import { MealDetailPage } from "./pages/MealDetailPage";
import { MealLogPage } from "./pages/MealLogPage";
import { ReviewPage } from "./pages/ReviewPage";
import { HistoryPage } from "./pages/HistoryPage";
import { EducationPage, educationEnabled } from "./pages/EducationPage";

export function App() {
  return <BrowserRouter><AuthProvider><AccountRoutes /></AuthProvider></BrowserRouter>;
}

function AccountRoutes() {
  const { user } = useAuth();
  const account = user?.id ?? "signed-out";
  const queryClient = useMemo(() => createAccountCache(account), [account]);
  return <QueryClientProvider key={account} client={queryClient}><Routes>
    <Route path="/" element={<ConfirmationRoute fallback={<LandingPage />} />} />
    <Route path="/login" element={<AuthPage mode="login" />} />
    <Route path="/register" element={<AuthPage mode="register" />} />
    <Route path={confirmationPath} element={<ConfirmationRoute />} />
    <Route path="/onboarding" element={<ProtectedRoute><GoalFormPage onboarding /></ProtectedRoute>} />
    <Route path="/app" element={<ProtectedRoute><AppShell /></ProtectedRoute>}>
      <Route index element={<DashboardPage />} />
      <Route path="goals" element={<GoalFormPage />} />
      <Route path="history" element={<HistoryPage />} />
      {educationEnabled && <Route path="education" element={<EducationPage />} />}
      <Route path="log" element={<MealLogPage />} />
      <Route path="review/:id" element={<ReviewPage />} />
      <Route path="meals/:id" element={<MealDetailPage />} />
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes></QueryClientProvider>;
}

function createAccountCache(account: string) {
  return new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 15_000, meta: { account } } } });
}

