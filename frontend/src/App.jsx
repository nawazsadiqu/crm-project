import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import RoleRoute from "./components/RoleRoute";

import { useEffect } from "react";
import api from "./services/api";

import LoginPage from "./pages/LoginPage";
import UnauthorizedPage from "./pages/UnauthorizedPage";
import AdminPage from "./pages/AdminPage";
import HrPage from "./pages/HrPage";
import HrCreateUserPage from "./pages/HrCreateUserPage";
import HrAttendancePage from "./pages/HrAttendancePage";
import HrPersonalDetailsPage from "./pages/HrPersonalDetailsPage";
import FrontendPage from "./pages/FrontendPage";
import TmcPage from "./pages/TmcPage";
import DataSheetMenuPage from "./pages/DataSheetMenuPage";
import DataSheetSubPage from "./pages/DataSheetSubPage";
import MainDataPage from "./pages/MainDataPage";
import CallDetailsPage from "./pages/CallDetailsPage";
import PresentationDetailsPage from "./pages/PresentationDetailsPage";
import AppointmentsPage from "./pages/AppointmentsPage";
import AppointmentVisitedPage from "./pages/AppointmentVisitedPage";
import FormsPage from "./pages/FormsPage";
import GoalsPage from "./pages/GoalsPage";
import HrAttendanceSummaryPage from "./pages/HrAttendanceSummaryPage";
import HrMonthlyPerformancePage from "./pages/HrMonthlyPerformancePage";
import FrontendProfilePage from "./pages/FrontendProfilePage";
import WebsiteDeveloperPage from "./pages/WebsiteDeveloperPage";
import WebsiteBusinessesPage from "./pages/WebsiteBusinessPage";
import WebsiteProjectPlannerPage from "./pages/WebsiteProjectPlannerPage";
import DigitalMarketingWorkPlannerPage from "./pages/DigitalMarketingWorkPlannerPage";
import DigitalMarketingBusinessesPage from "./pages/DigitalMarketingBusinessesPage";
import DigitalMarketingPage from "./pages/DigitalMarketingPage";
import FrontendLayout from "./pages/FrontendLayout";
import CallbackAppointmentsPage from "./pages/CallbackAppointmentsPage";
import RejectedAppointmentsPage from "./pages/RejectedAppointmentsPage";
import CrmPage from "./pages/CrmPage";
import CrmLayout from "./pages/CrmLayout";
import OptimizationPage from "./pages/OptimizationPage";
import ReviewReplyPage from "./pages/ReviewReplyPage";
import PhotoshootPage from "./pages/PhotoshootPage";
import ContactNumberPage from "./pages/ContactNumberPage";
import SuspendedPage from "./pages/SuspendedPage";
import PageHandlingPage from "./pages/PageHandlingPage";
import GmbProfilePage from "./pages/GmbProfilePage";
import GoogleOtherServicesPage from "./pages/GoogleOtherServicesPage";
import HrTmcPage from "./pages/HrTmcPage";
import HrCallSummary from "./pages/HrCallSummary";
import AdminUsers from "./pages/AdminUsers";
import AdminAttendance from "./pages/AdminAttendance";
import AdminPerformance from "./pages/AdminPerformance";
import AdminBusinessDetails from "./pages/AdminBusinessDetails";
import AdminLeadManagement from "./pages/AdminLeadManagement";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import BaUpdatePage from "./pages/BaUpdatePage";
import AdminCallingDataPage from "./pages/AdminCallingDataPage";
import BaCallingDataPage from "./pages/BaCallingDataPage";
import HrCallingDataPage from "./pages/HrCallingDataPage";
import CrmGoalsPage from "./pages/CrmGoalsPage";
import CallbackPresentationsPage from "./pages/CallbackPresentationsPage";
import GmbQueriesPage from "./pages/GmbQueriesPage";
import HrDataSheetPage from "./pages/HrDataSheetPage";
import HrInterestedCandidatesPage from "./pages/HrInterestedCandidatesPage";
import HrCallbackCandidatesPage from "./pages/HrCallbackCandidatesPage";
import HrResumeGotCandidatesPage from "./pages/HrResumeGotCandidatesPage";
import HrScheduledInterviewsPage from "./pages/HrScheduledInterviewsPage";
import HrJoinedCandidatesPage from "./pages/HrJoinedCandidatesPage";
import HrGoalsPage from "./pages/HrGoalsPage";
import AdminDuplicateTransactionApprovals from "./pages/AdminDuplicateTransactionApprovals";
import RemindersPage from "./pages/RemindersPage";
import HrFirstRoundCandidatesPage from "./pages/HrFirstRoundCandidatesPage";
import HrSecondRoundCandidatesPage from "./pages/HrSecondRoundCandidatesPage";
import ClosedClientsPage from "./pages/ClosedClientsPage";
import TelecallerLayout from "./pages/TelecallerLayout";
import TelecallerDashboardPage from "./pages/TelecallerDashboardPage";
import TelecallerGoalsPage from "./pages/TelecallerGoalsPage";
import TelecallerPresentationDetailsPage from "./pages/TelecallerPresentationDetailsPage";
import TelecallerTmcPage from "./pages/TelecallerTmcPage";
import TelecallerCallbackPresentationsPage from "./pages/TelecallerCallbackPresentationsPage";
import TelecallerDataSheetMenuPage from "./pages/TelecallerDataSheetMenuPage";
import TelecallerCallingDataPage from "./pages/TelecallerCallingDataPage";
import AdminTelecallerAppointmentsPage from "./pages/AdminTelecallerAppointmentsPage";
import BaTelecallerAppointmentsPage from "./pages/BaTelecallerAppointmentsPage";
import TelecallerClosedDealsPage from "./pages/TelecallerClosedDealsPage";
import TelecallerAssignBaPage from "./pages/TelecallerAssignBaPage";
import TelecallerFormPage from "./pages/TelecallerFormPage";
import TelecallerUpdatesPage from "./pages/TelecallerUpdatesPage";
import TelecallerRemindersPage from "./pages/TelecallerRemindersPage";
import TelecallerProfilePage from "./pages/TelecallerProfilePage";


function App() {
  useEffect(() => {
    const sendActivityPing = async () => {
      try {
        await api.post("/user-activity/ping");
      } catch (error) {
        console.error("Activity ping failed", error);
      }
    };

    // Initial ping
    sendActivityPing();

    // Send every 60 seconds
    const interval = setInterval(sendActivityPing, 60000);

    return () => clearInterval(interval);
  }, []);
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Default */}
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/unauthorized" element={<UnauthorizedPage />} />

          {/* Admin */}
          <Route path="/admin" element={<ProtectedRoute><RoleRoute allowedRoles={["admin"]}><AdminPage /></RoleRoute></ProtectedRoute>}>
            <Route path="users" element={<AdminUsers />} />
            <Route path="attendance" element={<AdminAttendance />} />
            <Route path="performance" element={<AdminPerformance />} />
            <Route path="business-details" element={<AdminBusinessDetails />} />
            <Route path="lead-management" element={<AdminLeadManagement />} />
            <Route path="calling-data" element={<AdminCallingDataPage />} />
            <Route path="telecaller-appointments" element={<AdminTelecallerAppointmentsPage />} />
            <Route path="duplicate-transaction-approvals" element={<AdminDuplicateTransactionApprovals />} />
            <Route path="my-profile" element={<FrontendProfilePage />} />
          </Route>

          {/* HR */}
          <Route path="/hr" element={<ProtectedRoute><RoleRoute allowedRoles={["hr"]}><HrPage /></RoleRoute></ProtectedRoute>}>
            <Route index element={<div />} />
            <Route path="attendance" element={<HrAttendancePage />} />
            <Route path="create-user" element={<HrCreateUserPage />} />
            <Route path="personal-details" element={<HrPersonalDetailsPage />} />
            <Route path="attendance-summary" element={<HrAttendanceSummaryPage />} />
            <Route path="tmc" element={<HrTmcPage />} />
            <Route path="calling-data" element={<HrCallingDataPage />} />
            <Route path="goals" element={<HrGoalsPage />} />
            <Route path="call-summary" element={<HrCallSummary />} />
            {/* HR Data Sheet */}
            <Route path="data-sheet" element={<HrDataSheetPage />} />
            <Route path="data-sheet/interested-candidates" element={<HrInterestedCandidatesPage />} />
            <Route path="data-sheet/callback-candidates" element={<HrCallbackCandidatesPage />} />
            <Route path="data-sheet/scheduled-interviews" element={<HrScheduledInterviewsPage />} />
            <Route path="data-sheet/resume-got" element={<HrResumeGotCandidatesPage />} />
            <Route path="data-sheet/first-round-candidates" element={<HrFirstRoundCandidatesPage />} />
            <Route path="data-sheet/second-round-candidates" element={<HrSecondRoundCandidatesPage />} />
            <Route path="data-sheet/joined-candidates" element={<HrJoinedCandidatesPage />} />

            <Route path="my-profile" element={<FrontendProfilePage />} />
          </Route>

          {/* Frontend */}
          <Route path="/ba" element={<ProtectedRoute><RoleRoute allowedRoles={["ba"]}><FrontendLayout /></RoleRoute></ProtectedRoute>}>
            <Route index element={<FrontendPage />} />
            <Route path="goals" element={<GoalsPage />} />
            <Route path="tmc" element={<TmcPage />} />
            <Route path="data-sheet" element={<DataSheetMenuPage />} />
            <Route path="data-sheet/:pageId" element={<DataSheetSubPage />} />
            <Route path="data-sheet/main-data" element={<MainDataPage />} />
            <Route path="data-sheet/call-details" element={<CallDetailsPage />} />
            <Route path="data-sheet/presentation-details" element={<PresentationDetailsPage />} />
            <Route path="data-sheet/callback-presentations" element={<CallbackPresentationsPage />} />
            <Route path="appointments" element={<AppointmentsPage />} />
            <Route path="callback-appointments" element={<CallbackAppointmentsPage />} />
            <Route path="rejected-appointments" element={<RejectedAppointmentsPage />} />
            <Route path="visited-appointments" element={<AppointmentVisitedPage />} />
            <Route path="telecaller-appointments" element={<BaTelecallerAppointmentsPage />} />
            <Route path="forms" element={<FormsPage />} />
            <Route path="closed-clients" element={<ClosedClientsPage />} />
            <Route path="/ba/updates" element={<BaUpdatePage />} />
            <Route path="calling-data" element={<BaCallingDataPage />} />
            <Route path="/ba/reminders" element={<RemindersPage />} />
            <Route path="my-profile" element={<FrontendProfilePage />} />
          </Route>

          {/* Telecaller */}
          <Route path="/telecaller" element={<ProtectedRoute><RoleRoute allowedRoles={["telecaller"]}><TelecallerLayout /></RoleRoute></ProtectedRoute>}>
            <Route index element={<TelecallerDashboardPage />} />
            <Route path="goals" element={<TelecallerGoalsPage />} />
            <Route path="tmc" element={<TelecallerTmcPage />} />
            <Route path="calling-data" element={<TelecallerCallingDataPage />} />
            <Route path="data-sheet" element={<TelecallerDataSheetMenuPage />} />
            <Route path="data-sheet/main-data" element={<MainDataPage />} />
            <Route path="data-sheet/call-details" element={<CallDetailsPage />} />
            <Route path="data-sheet/presentation-details" element={<TelecallerPresentationDetailsPage />} />
            <Route path="data-sheet/callback-presentations" element={<TelecallerCallbackPresentationsPage />} />
            <Route path="appointments" element={<AppointmentsPage />} />
            <Route path="callback-appointments" element={<CallbackAppointmentsPage />} />
            <Route path="rejected-appointments" element={<RejectedAppointmentsPage />} />
            <Route path="visited-appointments" element={<AppointmentVisitedPage />} />
            <Route path="updates" element={<TelecallerUpdatesPage />} />
            <Route path="reminders" element={<TelecallerRemindersPage />} />
            <Route path="forms" element={<TelecallerFormPage />} />
            <Route path="assign-ba" element={<TelecallerAssignBaPage />}/>
            <Route path="closed-deals" element={<TelecallerClosedDealsPage />} />
            <Route path="my-profile" element={<TelecallerProfilePage />} />
          </Route>

          {/* Backend */}

          <Route path="/crm" element={<ProtectedRoute><RoleRoute allowedRoles={["crm"]}><CrmLayout /></RoleRoute></ProtectedRoute>}>
            <Route index element={<CrmPage />} />
            <Route path="gmb-profile" element={<GmbProfilePage />} />
            <Route path="goals" element={<CrmGoalsPage />} />
            <Route path="optimization" element={<OptimizationPage />} />
            <Route path="review-reply" element={<ReviewReplyPage />} />
            <Route path="photoshoot" element={<PhotoshootPage />} />
            <Route path="contact-number" element={<ContactNumberPage />} />
            <Route path="suspended-page" element={<SuspendedPage />} />
            <Route path="page-handling" element={<PageHandlingPage />} />
            <Route path="google-other-services" element={<GoogleOtherServicesPage />} />
            <Route path="my-profile" element={<FrontendProfilePage />} />
            <Route path="gmb-queries" element={<GmbQueriesPage />} />
          </Route>

          <Route path="/website-developer" element={<ProtectedRoute allowedRoles={["websiteDeveloper"]}><WebsiteDeveloperPage /></ProtectedRoute>}>
            <Route path="businesses" element={<WebsiteBusinessesPage />} />
            <Route path="project-planner" element={<WebsiteProjectPlannerPage />} />
            <Route path="my-profile" element={<FrontendProfilePage />} />
          </Route>

          <Route path="/digital-marketing" element={<ProtectedRoute allowedRoles={["digitalMarketing"]}><DigitalMarketingPage /></ProtectedRoute>}>
            <Route path="businesses" element={<DigitalMarketingBusinessesPage />} />
            <Route path="work-planner" element={<DigitalMarketingWorkPlannerPage />} />
            <Route path="my-profile" element={<FrontendProfilePage />} /></Route>

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;