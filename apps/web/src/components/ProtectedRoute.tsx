import type { PropsWithChildren } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";

export function ProtectedRoute({ children }: PropsWithChildren) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="page-loader" role="status">A preparar o teu diário…</div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + (location.pathname === "/app/education" ? location.hash : "") }} />;
  return children;
}

