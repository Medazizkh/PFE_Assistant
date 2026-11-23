import { Routes, Route, Navigate } from "react-router-dom";

import Login from "../pages/login";
import ProtectedRoute from "../auth/ProtectedRoute";
import ChangePassword from '../pages/ChangePassword';
import Dashboard from "../pages/Dashboard";
import Chat from "../pages/Chat";
import Documents from '../pages/Documents';
import NotFound from "../pages/NotFound";

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Login />} />

      <Route path="/login" element={<Login />} />

      <Route path="/register" element={<Navigate to="/login" replace />} />

      <Route element={<ProtectedRoute />}>
        <Route path="/change-password" element={<ChangePassword />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/chat" element={<Chat />} />
        <Route path="/documents" element={<Documents />} />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

export default AppRoutes;
