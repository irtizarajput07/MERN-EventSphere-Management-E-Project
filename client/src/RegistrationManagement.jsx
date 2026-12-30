import { useEffect, useRef, useState } from "react";
import {
  getAllExpoRegistrations,
  adminCancelExpoRegistration,
  getAllSessionRegistrations,
  adminCancelSessionRegistration,
  getAllExpos,
  getAllSessions,
} from "./services/api";

import "./RegistrationManagement.css";

function getId(value) {
  if (!value) return "";

  if (typeof value === "string") {
    return value;
  }

  return String(value._id || value.id || "");
}

function getList(data, key) {
  if (Array.isArray(data)) {
    return data;
  }

  if (Array.isArray(data?.[key])) {
    return data[key];
  }

  if (Array.isArray(data?.data?.[key])) {
    return data.data[key];
  }

  throw new Error(`Invalid ${key} response received.`);
}

function formatDate(value, includeTime = false) {
  if (!value) {
    return "Not available";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  const options = {
    day: "2-digit",
    month: "short",
    year: "numeric",
  };

  if (includeTime) {
    options.hour = "2-digit";
    options.minute = "2-digit";
    options.hour12 = true;
  }

  return date.toLocaleString("en-GB", options);
}

function getStatistics(registrations) {
  const list = registrations || [];

  return {
    total: list.length,
    active: list.filter(
      (registration) => registration.status === "registered"
    ).length,
    cancelled: list.filter(
      (registration) => registration.status === "cancelled"
    ).length,
  };
}

function getRegistrationExpo(registration, type) {
  return type === "expo"
    ? registration.expo
    : registration.session?.expo;
}

function RegistrationStatus({ status }) {
  const normalizedStatus = String(
    status || "unknown"
  ).toLowerCase();

  return (
    <span
      className={`admin-registration-status registration-${normalizedStatus}`}
    >
      {normalizedStatus}
    </span>
  );
}

function RegistrationDetail({ label, children }) {
  return (
    <div>
      <span>{label}</span>
      <strong>{children}</strong>
    </div>
  );
}

function SessionCapacity({ session }) {
  if (!session) {
    return null;
  }

  const capacity = Number(session.capacity || 0);

  const registeredCount = Number(
    session.registeredCount || 0
  );

  const remainingSeats = Math.max(
    0,
    Number(
      session.remainingSeats ??
        capacity - registeredCount
    )
  );

  const percentage =
    capacity > 0
      ? Math.min(
          100,
          (registeredCount / capacity) * 100
        )
      : 0;

  return (
    <div className="admin-registration-capacity">
      <div className="admin-registration-capacity-heading">
        <h4>Session Capacity</h4>

        <span
          className={
            remainingSeats > 0
              ? "registration-seats-available"
              : "registration-seats-full"
          }
        >
          {remainingSeats > 0
            ? `${remainingSeats} Seats Available`
            : "Session Full"}
        </span>
      </div>

      <div
        className="admin-registration-progress-track"
        role="progressbar"
        aria-label="Session capacity usage"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(percentage)}
      >
        <div
          className={`admin-registration-progress-bar ${
            remainingSeats === 0
              ? "registration-progress-full"
              : ""
          }`}
          style={{
            width: `${percentage}%`,
          }}
        />
      </div>

      <div className="admin-registration-capacity-grid">
        <div>
          <span>Capacity</span>
          <strong>{capacity}</strong>
        </div>

        <div>
          <span>Registered</span>
          <strong>{registeredCount}</strong>
        </div>

        <div>
          <span>Remaining</span>
          <strong>{remainingSeats}</strong>
        </div>
      </div>
    </div>
  );
}

function RegistrationCard({
  registration,
  type,
  loading,
  cancelling,
  onCancel,
}) {
  const attendeeName =
    registration.attendee?.name || "Unknown Attendee";

  const attendeeEmail =
    registration.attendee?.email || "Email unavailable";

  const expo = getRegistrationExpo(
    registration,
    type
  );

  const session =
    type === "session"
      ? registration.session
      : null;

  const active =
    registration.status === "registered";

  const registrationId = getId(registration);

  return (
    <article className="admin-registration-card">
      <div className="admin-registration-card-top">
        <div className="admin-registration-attendee">
          <div
            className="admin-registration-avatar"
            aria-hidden="true"
          >
            {attendeeName.charAt(0).toUpperCase()}
          </div>

          <div>
            <h3>{attendeeName}</h3>
            <p>{attendeeEmail}</p>
          </div>
        </div>

        <RegistrationStatus
          status={registration.status}
        />
      </div>

      <div className="admin-registration-event">
        {type === "session" && (
          <span className="admin-registration-type-badge">
            {session?.type || "session"}
          </span>
        )}

        <h3>
          {type === "expo"
            ? expo?.title || "Expo information unavailable"
            : session?.title || "Session information unavailable"}
        </h3>

        {type === "session" && (
          <p>
            {expo?.title || "Expo information unavailable"}
          </p>
        )}

        <span>
          Registration ID: {registrationId || "Unavailable"}
        </span>
      </div>

      <div className="admin-registration-details">
        <RegistrationDetail label="Venue">
          {expo?.venue || "Not available"}
        </RegistrationDetail>

        <RegistrationDetail label="Location">
          {expo?.location || "Not available"}
        </RegistrationDetail>

        {type === "expo" ? (
          <>
            <RegistrationDetail label="Expo Start Date">
              {formatDate(expo?.startDate)}
            </RegistrationDetail>

            <RegistrationDetail label="Expo End Date">
              {formatDate(expo?.endDate)}
            </RegistrationDetail>
          </>
        ) : (
          <>
            <RegistrationDetail label="Session Date">
              {formatDate(session?.date)}
            </RegistrationDetail>

            <RegistrationDetail label="Session Time">
              {session?.startTime && session?.endTime
                ? `${session.startTime} - ${session.endTime}`
                : "Not available"}
            </RegistrationDetail>

            <RegistrationDetail label="Session Status">
              {session?.status || "Not available"}
            </RegistrationDetail>
          </>
        )}

        <RegistrationDetail label="Registered On">
          {formatDate(registration.createdAt, true)}
        </RegistrationDetail>

        <RegistrationDetail label="Last Updated">
          {formatDate(registration.updatedAt, true)}
        </RegistrationDetail>
      </div>

      {type === "session" && (
        <SessionCapacity session={session} />
      )}

      <div className="admin-registration-card-footer">
        {active ? (
          <button
            type="button"
            className="admin-registration-cancel-button"
            disabled={
              loading ||
              Boolean(cancelling) ||
              !registrationId
            }
            onClick={() => onCancel(registration)}
          >
            {cancelling === registrationId
              ? "Cancelling..."
              : "Cancel Registration"}
          </button>
        ) : (
          <span className="admin-registration-history-note">
            {registration.status === "cancelled"
              ? "Registration cancelled"
              : "Registration unavailable"}
          </span>
        )}
      </div>
    </article>
  );
}

function RegistrationManagement({ onStatsChange }) {
  const [activeTab, setActiveTab] = useState("expo");

  const [records, setRecords] = useState({
    expo: null,
    session: null,
  });

  const [expos, setExpos] = useState([]);
  const [sessions, setSessions] = useState([]);

  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState("");
  const [refreshVersion, setRefreshVersion] = useState(0);

  const [errors, setErrors] = useState({
    expo: "",
    session: "",
  });

  const [catalogError, setCatalogError] = useState("");
  const [actionError, setActionError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [expoFilter, setExpoFilter] = useState("all");
  const [sessionFilter, setSessionFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");

  const mountedRef = useRef(false);
  const actionLockRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const currentToken = localStorage.getItem("token");

    let active = true;

    const requestIsCurrent = () =>
      active &&
      !controller.signal.aborted &&
      localStorage.getItem("token") === currentToken;

    const loadRegistrations = async () => {
      setLoading(true);
      setErrors({
        expo: "",
        session: "",
      });
      setCatalogError("");

      try {
        const [
          expoResult,
          sessionResult,
          expoCatalogResult,
          sessionCatalogResult,
        ] = await Promise.allSettled([
          getAllExpoRegistrations({
            signal: controller.signal,
          }).then((data) =>
            getList(data, "registrations")
          ),

          getAllSessionRegistrations({
            signal: controller.signal,
          }).then((data) =>
            getList(data, "registrations")
          ),

          getAllExpos().then((data) =>
            getList(data, "expos")
          ),

          getAllSessions().then((data) =>
            getList(data, "sessions")
          ),
        ]);

        if (!requestIsCurrent()) return;

        const nextErrors = {
          expo: "",
          session: "",
        };

        if (expoResult.status === "fulfilled") {
          const registrations = expoResult.value;

          setRecords((previous) => ({
            ...previous,
            expo: registrations,
          }));

          onStatsChange?.(
            "expo",
            getStatistics(registrations)
          );
        } else {
          nextErrors.expo =
            expoResult.reason?.message ||
            "Unable to load Expo registrations.";
        }

        if (sessionResult.status === "fulfilled") {
          const registrations = sessionResult.value;

          setRecords((previous) => ({
            ...previous,
            session: registrations,
          }));

          onStatsChange?.(
            "session",
            getStatistics(registrations)
          );
        } else {
          nextErrors.session =
            sessionResult.reason?.message ||
            "Unable to load Session registrations.";
        }

        if (expoCatalogResult.status === "fulfilled") {
          setExpos(expoCatalogResult.value);
        }

        if (sessionCatalogResult.status === "fulfilled") {
          setSessions(sessionCatalogResult.value);
        }

        if (
          expoCatalogResult.status === "rejected" ||
          sessionCatalogResult.status === "rejected"
        ) {
          setCatalogError(
            "Some filter options could not be loaded. You can still use information from the registration records."
          );
        }

        setErrors(nextErrors);
      } catch (err) {
        if (requestIsCurrent()) {
          const message =
            err.message || "Unable to load registrations.";

          setErrors({
            expo: message,
            session: message,
          });
        }
      } finally {
        if (requestIsCurrent()) {
          setLoading(false);
        }
      }
    };

    loadRegistrations();

    return () => {
      active = false;
      controller.abort();
    };
  }, [refreshVersion, onStatsChange]);

  const clearFilters = () => {
    setSearch("");
    setExpoFilter("all");
    setSessionFilter("all");
    setStatusFilter("all");
    setTypeFilter("all");
  };

  const handleTabChange = (tab) => {
    if (tab === activeTab) return;

    setActiveTab(tab);
    clearFilters();
    setSuccess("");
    setActionError("");
  };

  const handleRefresh = () => {
    if (loading || actionLockRef.current) return;

    setSuccess("");
    setActionError("");
    setLoading(true);

    setRefreshVersion(
      (previous) => previous + 1
    );
  };

  const handleCancelRegistration = async (registration) => {
    const id = getId(registration);

    if (
      !id ||
      loading ||
      actionLockRef.current ||
      errors[activeTab] ||
      registration.status !== "registered"
    ) {
      return;
    }

    const registrationType = activeTab;

    const attendeeName =
      registration.attendee?.name ||
      "this attendee";

    const eventName =
      registrationType === "expo"
        ? registration.expo?.title || "this Expo"
        : registration.session?.title || "this Session";

    const confirmed = window.confirm(
      `Are you sure you want to cancel ${attendeeName}'s registration for ${eventName}? The registration history will be preserved.`
    );

    if (!confirmed) return;

    const currentToken = localStorage.getItem("token");

    const requestIsCurrent = () =>
      mountedRef.current &&
      localStorage.getItem("token") === currentToken;

    actionLockRef.current = true;

    setCancellingId(id);
    setActionError("");
    setSuccess("");

    try {
      const result =
        registrationType === "expo"
          ? await adminCancelExpoRegistration(id)
          : await adminCancelSessionRegistration(id);

      if (!requestIsCurrent()) return;

      const previousRegistrations =
        records[registrationType] || [];

      const updatedSession = result.session;

      const updatedRegistrations =
        previousRegistrations.map((item) => {
          const isCancelledRegistration =
            getId(item) === id;

          let updatedItem = item;

          if (isCancelledRegistration) {
            updatedItem = {
              ...item,
              status: "cancelled",
              updatedAt:
                result.registration?.updatedAt ||
                new Date().toISOString(),
            };
          }

          if (
            registrationType === "session" &&
            updatedSession &&
            getId(item.session) === getId(updatedSession)
          ) {
            const remainingSeats = Math.max(
              0,
              Number(updatedSession.remainingSeats)
            );

            updatedItem = {
              ...updatedItem,
              session: {
                ...item.session,
                capacity: updatedSession.capacity,
                registeredCount:
                  updatedSession.registeredCount,
                remainingSeats,
                isFull: remainingSeats === 0,
              },
            };
          }

          return updatedItem;
        });

      setRecords((previous) => ({
        ...previous,
        [registrationType]: updatedRegistrations,
      }));

      onStatsChange?.(
        registrationType,
        getStatistics(updatedRegistrations)
      );

      setSuccess(
        result.message ||
          "Registration cancelled successfully."
      );
    } catch (err) {
      if (requestIsCurrent()) {
        setActionError(
          err.message || "Unable to cancel registration."
        );
      }
    } finally {
      actionLockRef.current = false;

      if (requestIsCurrent()) {
        setCancellingId("");
        setLoading(true);

        setRefreshVersion(
          (previous) => previous + 1
        );
      }
    }
  };

  const expoOptionsMap = new Map();
  const sessionOptionsMap = new Map();

  const addExpoOption = (expo) => {
    const id = getId(expo);

    if (!id) return;

    expoOptionsMap.set(id, {
      id,
      title:
        expo?.title ||
        expoOptionsMap.get(id)?.title ||
        "Expo",
    });
  };

  expos.forEach(addExpoOption);

  (records.expo || []).forEach((registration) => {
    addExpoOption(registration.expo);
  });

  (records.session || []).forEach((registration) => {
    addExpoOption(registration.session?.expo);
  });

  const addSessionOption = (session) => {
    const id = getId(session);

    if (!id) return;

    sessionOptionsMap.set(id, {
      id,
      title: session.title || "Session",
      expoId: getId(session.expo),
    });
  };

  sessions.forEach(addSessionOption);

  (records.session || []).forEach((registration) => {
    addSessionOption(registration.session);
  });

  const expoOptions = Array.from(
    expoOptionsMap.values()
  ).sort((first, second) =>
    first.title.localeCompare(second.title)
  );

  const sessionOptions = Array.from(
    sessionOptionsMap.values()
  )
    .filter(
      (session) =>
        expoFilter === "all" ||
        (
          expoFilter === "missing" &&
          !session.expoId
        ) ||
        session.expoId === expoFilter
    )
    .sort((first, second) =>
      first.title.localeCompare(second.title)
    );

  const currentRegistrations =
    records[activeTab] || [];

  const stats = getStatistics(
    currentRegistrations
  );

  const workshopCount = currentRegistrations.filter(
    (registration) =>
      registration.session?.type === "workshop"
  ).length;

  const sessionCount = currentRegistrations.filter(
    (registration) =>
      registration.session?.type === "session"
  ).length;

  const filteredRegistrations =
    currentRegistrations.filter((registration) => {
      const expo = getRegistrationExpo(
        registration,
        activeTab
      );

      const expoId = getId(expo);

      const sessionId =
        getId(registration.session);

      const matchesExpo =
        expoFilter === "all" ||
        (
          expoFilter === "missing" &&
          !expoId
        ) ||
        expoFilter === expoId;

      const matchesSession =
        activeTab === "expo" ||
        sessionFilter === "all" ||
        (
          sessionFilter === "missing" &&
          !sessionId
        ) ||
        sessionFilter === sessionId;

      const matchesStatus =
        statusFilter === "all" ||
        registration.status === statusFilter;

      const matchesType =
        activeTab === "expo" ||
        typeFilter === "all" ||
        registration.session?.type === typeFilter;

      const searchableText = [
        getId(registration),
        registration.attendee?.name,
        registration.attendee?.email,
        expo?.title,
        expo?.venue,
        expo?.location,
        registration.session?.title,
        registration.status,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      const matchesSearch =
        searchableText.includes(
          search.trim().toLowerCase()
        );

      return (
        matchesExpo &&
        matchesSession &&
        matchesStatus &&
        matchesType &&
        matchesSearch
      );
    });

  const isBusy =
    loading || Boolean(cancellingId);

  return (
    <div className="admin-registration">
      <div className="admin-registration-heading">
        <div>
          <h2>Registration Management</h2>
          <p>
            Manage attendee Expo, Session and Workshop registrations.
          </p>
        </div>

        <button
          type="button"
          className="admin-registration-primary-button"
          onClick={handleRefresh}
          disabled={isBusy}
        >
          {loading
            ? "Refreshing..."
            : "Refresh Registrations"}
        </button>
      </div>

      <div
        className="admin-registration-tabs"
        role="group"
        aria-label="Registration type"
      >
        <button
          type="button"
          className={
            activeTab === "expo" ? "active" : ""
          }
          aria-pressed={activeTab === "expo"}
          onClick={() => handleTabChange("expo")}
          disabled={Boolean(cancellingId)}
        >
          Expo Registrations

          <span>
            {records.expo?.length ?? "—"}
          </span>
        </button>

        <button
          type="button"
          className={
            activeTab === "session" ? "active" : ""
          }
          aria-pressed={activeTab === "session"}
          onClick={() => handleTabChange("session")}
          disabled={Boolean(cancellingId)}
        >
          Session & Workshop Registrations

          <span>
            {records.session?.length ?? "—"}
          </span>
        </button>
      </div>

      {errors[activeTab] && (
        <div
          className="admin-registration-alert admin-registration-error"
          role="alert"
        >
          {errors[activeTab]}
          {records[activeTab] &&
            " Previously loaded data is shown. Refresh to get the latest records."}
        </div>
      )}

      {catalogError && (
        <div
          className="admin-registration-alert admin-registration-warning"
          role="status"
        >
          {catalogError}
        </div>
      )}

      {actionError && (
        <div
          className="admin-registration-alert admin-registration-error"
          role="alert"
        >
          {actionError}
        </div>
      )}

      {success && (
        <div
          className="admin-registration-alert admin-registration-success"
          role="status"
        >
          {success}
        </div>
      )}

      {records[activeTab] === null ? (
        <div className="admin-registration-empty">
          <h3>
            {loading
              ? "Loading Registrations..."
              : "Unable to Load Registrations"}
          </h3>

          {!loading && (
            <button
              type="button"
              className="admin-registration-secondary-button"
              onClick={handleRefresh}
            >
              Try Again
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="admin-registration-stat-grid">
            <div className="admin-registration-stat-card">
              <span>Total Registrations</span>
              <strong>{stats.total}</strong>
            </div>

            <div className="admin-registration-stat-card registration-stat-active">
              <span>Registered</span>
              <strong>{stats.active}</strong>
            </div>

            <div className="admin-registration-stat-card registration-stat-cancelled">
              <span>Cancelled</span>
              <strong>{stats.cancelled}</strong>
            </div>

            {activeTab === "session" && (
              <>
                <div className="admin-registration-stat-card">
                  <span>Session Registrations</span>
                  <strong>{sessionCount}</strong>
                  <small>Includes cancelled registrations</small>
                </div>

                <div className="admin-registration-stat-card">
                  <span>Workshop Registrations</span>
                  <strong>{workshopCount}</strong>
                  <small>Includes cancelled registrations</small>
                </div>
              </>
            )}
          </div>

          <div className="admin-registration-filter-card">
            <div className="admin-registration-filter-grid">
              <div className="admin-registration-field">
                <label htmlFor="registration-search">
                  Search Registrations
                </label>

                <input
                  id="registration-search"
                  type="search"
                  placeholder="Search attendee, email or event..."
                  value={search}
                  onChange={(e) =>
                    setSearch(e.target.value)
                  }
                />
              </div>

              <div className="admin-registration-field">
                <label htmlFor="registration-expo-filter">
                  Filter by Expo
                </label>

                <select
                  id="registration-expo-filter"
                  value={expoFilter}
                  onChange={(e) => {
                    setExpoFilter(e.target.value);
                    setSessionFilter("all");
                  }}
                >
                  <option value="all">
                    All Expos
                  </option>

                  <option value="missing">
                    Expo Information Unavailable
                  </option>

                  {expoFilter !== "all" &&
                    expoFilter !== "missing" &&
                    !expoOptionsMap.has(expoFilter) && (
                      <option value={expoFilter}>
                        Previously Selected Expo
                      </option>
                    )}

                  {expoOptions.map((expo) => (
                    <option
                      key={expo.id}
                      value={expo.id}
                    >
                      {expo.title}
                    </option>
                  ))}
                </select>
              </div>

              {activeTab === "session" && (
                <div className="admin-registration-field">
                  <label htmlFor="registration-session-filter">
                    Filter by Session
                  </label>

                  <select
                    id="registration-session-filter"
                    value={sessionFilter}
                    onChange={(e) =>
                      setSessionFilter(e.target.value)
                    }
                  >
                    <option value="all">
                      All Sessions
                    </option>

                    <option value="missing">
                      Session Information Unavailable
                    </option>

                    {sessionFilter !== "all" &&
                      sessionFilter !== "missing" &&
                      !sessionOptions.some(
                        (session) =>
                          session.id === sessionFilter
                      ) && (
                        <option value={sessionFilter}>
                          Previously Selected Session
                        </option>
                      )}

                    {sessionOptions.map((session) => (
                      <option
                        key={session.id}
                        value={session.id}
                      >
                        {session.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="admin-registration-field">
                <label htmlFor="registration-status-filter">
                  Filter by Status
                </label>

                <select
                  id="registration-status-filter"
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value)
                  }
                >
                  <option value="all">All Statuses</option>
                  <option value="registered">Registered</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              {activeTab === "session" && (
                <div className="admin-registration-field">
                  <label htmlFor="registration-type-filter">
                    Activity Type
                  </label>

                  <select
                    id="registration-type-filter"
                    value={typeFilter}
                    onChange={(e) =>
                      setTypeFilter(e.target.value)
                    }
                  >
                    <option value="all">All Types</option>
                    <option value="session">Session</option>
                    <option value="workshop">Workshop</option>
                  </select>
                </div>
              )}
            </div>

            <div className="admin-registration-filter-footer">
              <span>
                Showing {filteredRegistrations.length} of{" "}
                {currentRegistrations.length} registrations
              </span>

              <button
                type="button"
                className="admin-registration-secondary-button"
                onClick={clearFilters}
              >
                Clear Filters
              </button>
            </div>
          </div>

          <div className="admin-registration-list-heading">
            <div>
              <h3>
                {activeTab === "expo"
                  ? "Expo Registrations"
                  : "Session & Workshop Registrations"}
              </h3>

              <p>
                View registration information and manage active registrations.
              </p>
            </div>

            <span className="admin-registration-count">
              {filteredRegistrations.length}{" "}
              {filteredRegistrations.length === 1
                ? "Registration"
                : "Registrations"}
            </span>
          </div>

          {loading && (
            <p
              className="admin-registration-refresh-note"
              role="status"
            >
              Updating registration records...
            </p>
          )}

          {filteredRegistrations.length === 0 ? (
            <div className="admin-registration-empty">
              <h3>
                {currentRegistrations.length === 0
                  ? "No Registrations Available"
                  : "No Matching Registrations"}
              </h3>

              <p>
                {currentRegistrations.length === 0
                  ? "Attendee registrations will appear here."
                  : "Try changing the search or selected filters."}
              </p>

              {currentRegistrations.length > 0 && (
                <button
                  type="button"
                  className="admin-registration-secondary-button"
                  onClick={clearFilters}
                >
                  Clear Filters
                </button>
              )}
            </div>
          ) : (
            <div className="admin-registration-list">
              {filteredRegistrations.map(
                (registration) => (
                  <RegistrationCard
                    key={getId(registration)}
                    registration={registration}
                    type={activeTab}
                    loading={
                      loading ||
                      Boolean(errors[activeTab])
                    }
                    cancelling={cancellingId}
                    onCancel={handleCancelRegistration}
                  />
                )
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default RegistrationManagement;