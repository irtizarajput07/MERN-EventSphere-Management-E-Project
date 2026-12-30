import { lazy, Suspense } from "react";

import "./ExpoManagement.css";
import "./BoothManagement.css";
import "./ExhibitorManagement.css";
import "./AttendeeManagement.css";
import "./SessionManagement.css";
import "./SpeakerManagement.css";
import "./ScheduleManagement.css";
import "./SupportTicketManagement.css";
import "./ApplicationManagement.css";
import "./FeedbackManagement.css";
import "./RegistrationManagement.css";
import "./LocationManagement.css";
import "./AttendeeSchedule.css";
import "./ExhibitorPortal.css";
import "./App.css";

const AdminApp = lazy(() => import("./AdminApp.jsx"));
const AttendeeSchedule = lazy(() => import("./AttendeeSchedule.jsx"));
const ExhibitorPortal = lazy(() => import("./ExhibitorPortal.jsx"));
const ResetPassword = lazy(() => import("./ResetPassword.jsx"));

function RouteContent() {
  const currentPath =
    window.location.pathname.replace(/\/+$/, "") || "/";

  if (currentPath.startsWith("/reset-password/")) {
    const token = currentPath.split("/")[2];

    if (!token) {
      return <h2>Invalid password reset link.</h2>;
    }

    return <ResetPassword token={token} />;
  }

  if (
    currentPath === "/attendee" ||
    currentPath === "/attendee-schedule"
  ) {
    return <AttendeeSchedule />;
  }

  if (currentPath === "/exhibitor") {
    return <ExhibitorPortal />;
  }

  return <AdminApp />;
}

function App() {
  return (
    <Suspense fallback={null}>
      <RouteContent />
    </Suspense>
  );
}

export default App;
