import { Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import ProtectedRoute from "./components/ProtectedRoute";
import LoginPage from "./pages/LoginPage";
import SurveysPage from "./pages/SurveysPage";
import SurveyBuilderPage from "./pages/SurveyBuilderPage";
import AnalyticsPage from "./pages/AnalyticsPage";

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="/surveys" replace />} />
        <Route path="surveys" element={<SurveysPage />} />
        <Route path="surveys/new" element={<SurveyBuilderPage />} />
        <Route path="surveys/:surveyId/edit" element={<SurveyBuilderPage />} />
        <Route path="surveys/:surveyId/analytics" element={<AnalyticsPage />} />
      </Route>
    </Routes>
  );
}
