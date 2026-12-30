import PortalSidebar from "./PortalSidebar.jsx";
import { useEffect, useRef, useState } from "react";
import {
  attendeeLogin,
  attendeeSignup,
  getPublishedExposForAttendee,
  getAttendeeExpoSchedule,
  getMyExpoRegistrations,
  registerForExpo,
  cancelExpoRegistration,
  forgotPassword,
  createAttendeeSupportTicket,
  getMyAttendeeSupportTickets,
  getAttendeeExhibitorDirectory,
  getAttendeeExhibitorDetails,
  getAttendeeSessions,
  getMySessionRegistrations,
  registerForSession,
  cancelSessionRegistration,
  addExpoBookmark,
  getMyExpoBookmarks,
  removeExpoBookmark,
  addSessionBookmark,
  getMySessionBookmarks,
  removeSessionBookmark,
  createExpoReminder,
  getMyExpoReminders,
  updateExpoReminder,
  deleteExpoReminder,
  createSessionReminder,
  getMySessionReminders,
  updateSessionReminder,
  deleteSessionReminder,
  createAttendeeFeedback,
  getMyAttendeeFeedback,
  deleteAttendeeFeedback,
  getAttendeeLocations,
  getAttendeeBoothFloorPlan,
} from "./services/api";

import { attendeeLogout } from "./services/sessionApi.js";
import "./AttendeeSchedule.css";
import "./PortalTheme.css";

const directoryInitialFilters = {
  search: "",
  industry: "",
  expoId: "",
};

const getDirectoryUrl = (value) => {
  try {
    const url = new URL(value);

    return ["http:", "https:"].includes(url.protocol)
      ? url.href
      : "";
  } catch {
    return "";
  }
};

function DirectoryImage({ src, alt, fallback, className }) {
  const [failed, setFailed] = useState(false);
  const safeUrl = getDirectoryUrl(src);

  return (
    <div className={className}>
      {safeUrl && !failed ? (
        <img
          src={safeUrl}
          alt={alt}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      ) : (
        <span>{fallback}</span>
      )}
    </div>
  );
}

function AttendeeExhibitorDirectory({ expos, formatDate }) {
  const [filters, setFilters] = useState(directoryInitialFilters);

  const [query, setQuery] = useState({
    ...directoryInitialFilters,
    page: 1,
    limit: 24,
  });

  const [directory, setDirectory] = useState(null);
  const [directoryLoading, setDirectoryLoading] = useState(true);
  const [directoryError, setDirectoryError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const [selectedProfileId, setSelectedProfileId] = useState("");
  const [selectedProfile, setSelectedProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [profileRefreshKey, setProfileRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    const loadDirectory = async () => {
      setDirectoryLoading(true);
      setDirectoryError("");
      setDirectory(null);

      try {
        const data = await getAttendeeExhibitorDirectory({
          ...query,
          signal: controller.signal,
        });

        if (!controller.signal.aborted) {
          setDirectory(data);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setDirectoryError(
            err.message || "Unable to load the exhibitor directory."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setDirectoryLoading(false);
        }
      }
    };

    loadDirectory();

    return () => controller.abort();
  }, [query, refreshKey]);

  useEffect(() => {
    if (!selectedProfileId) return;

    const controller = new AbortController();

    const loadProfile = async () => {
      setProfileLoading(true);
      setProfileError("");
      setSelectedProfile(null);

      try {
        const data = await getAttendeeExhibitorDetails(
          selectedProfileId,
          {
            expoId: query.expoId,
            signal: controller.signal,
          }
        );

        if (!controller.signal.aborted) {
          if (!data.exhibitor) {
            throw new Error("Exhibitor profile is unavailable.");
          }

          setSelectedProfile(data.exhibitor);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setProfileError(
            err.message || "Unable to load exhibitor details."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setProfileLoading(false);
        }
      }
    };

    loadProfile();

    return () => controller.abort();
  }, [selectedProfileId, query.expoId, profileRefreshKey]);

  const handleFilterChange = (e) => {
    const { name, value } = e.target;

    setFilters((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleSearch = (e) => {
    e.preventDefault();

    setQuery({
      search: filters.search.trim(),
      industry: filters.industry.trim(),
      expoId: filters.expoId,
      page: 1,
      limit: 24,
    });
  };

  const handleClearFilters = () => {
    setFilters(directoryInitialFilters);

    setQuery({
      ...directoryInitialFilters,
      page: 1,
      limit: 24,
    });
  };

  const handlePageChange = (page) => {
    if (page < 1 || page > (directory?.totalPages || 0)) {
      return;
    }

    setQuery((previous) => ({
      ...previous,
      page,
    }));
  };

  const handleViewProfile = (profileId) => {
    setSelectedProfile(null);
    setProfileError("");
    setProfileLoading(true);
    setSelectedProfileId(profileId);
  };

  const handleBackToDirectory = () => {
    setSelectedProfileId("");
    setSelectedProfile(null);
    setProfileError("");
    setProfileLoading(false);
  };

  const formatPrice = (price) => {
    const value = Number(price);

    if (!Number.isFinite(value)) {
      return "Price unavailable";
    }

    return `Rs. ${value.toLocaleString("en-PK", {
      maximumFractionDigits: 2,
    })}`;
  };

  const exhibitors = directory?.exhibitors || [];
  const totalExhibitors = directory?.totalExhibitors || 0;
  const totalPages = directory?.totalPages || 0;

  if (selectedProfileId) {
    return (
      <div className="attendee-directory">
        <section className="attendee-section">
          <button
            type="button"
            className="directory-secondary-button directory-back-button"
            onClick={handleBackToDirectory}
          >
            ← Back to Exhibitor Directory
          </button>

          {profileLoading ? (
            <div className="attendee-empty" role="status">
              Loading company profile...
            </div>
          ) : profileError ? (
            <>
              <p className="attendee-error" role="alert">
                {profileError}
              </p>

              <button
                type="button"
                className="directory-primary-button"
                onClick={() =>
                  setProfileRefreshKey((previous) => previous + 1)
                }
              >
                Try Again
              </button>
            </>
          ) : selectedProfile ? (
            <>
              <div className="directory-company-header">
                <DirectoryImage
                  key={`${selectedProfile._id}-${selectedProfile.logo}`}
                  className="directory-company-logo"
                  src={selectedProfile.logo}
                  alt={`${selectedProfile.companyName} logo`}
                  fallback={
                    (selectedProfile.companyName || "C")
                      .charAt(0)
                      .toUpperCase()
                  }
                />

                <div className="directory-company-name">
                  <h2>{selectedProfile.companyName}</h2>

                  <span className="directory-industry-badge">
                    {selectedProfile.industry || "Industry not specified"}
                  </span>
                </div>

                <span className="published-badge">
                  Approved Exhibitor
                </span>
              </div>

              <div className="directory-company-description">
                <h3>About the Company</h3>

                <p>
                  {selectedProfile.description ||
                    "No company description available."}
                </p>

                {getDirectoryUrl(selectedProfile.website) && (
                  <a
                    className="directory-website-link"
                    href={getDirectoryUrl(selectedProfile.website)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Visit Company Website ↗
                  </a>
                )}
              </div>

              <div className="directory-profile-stats">
                <div>
                  <span>Approved Expos</span>
                  <strong>{selectedProfile.totalExpos || 0}</strong>
                </div>

                <div>
                  <span>Reserved Booths</span>
                  <strong>{selectedProfile.totalBooths || 0}</strong>
                </div>

                <div>
                  <span>Active Products</span>
                  <strong>{selectedProfile.totalProducts || 0}</strong>
                </div>
              </div>
            </>
          ) : null}
        </section>

        {!profileLoading && !profileError && selectedProfile && (
          <>
            <section className="attendee-section">
              <div className="section-heading">
                <div>
                  <h2>Expo Participation & Booths</h2>
                  <p>
                    Find this company at its approved published expos.
                  </p>
                </div>

                <span className="schedule-count">
                  {selectedProfile.totalExpos || 0} Expos
                </span>
              </div>

              {(selectedProfile.expos || []).length === 0 ? (
                <div className="attendee-empty">
                  <h3>No Expo Participation</h3>
                  <p>No approved published expos are available.</p>
                </div>
              ) : (
                <div className="directory-participation-list">
                  {selectedProfile.expos.map((expo) => (
                    <article
                      key={expo._id}
                      className="directory-participation-card"
                    >
                      <div className="directory-participation-heading">
                        <h3>{expo.title}</h3>

                        <span className="published-badge">
                          Approved
                        </span>
                      </div>

                      <div className="directory-expo-meta">
                        <p>
                          <strong>Venue:</strong>{" "}
                          {expo.venue || "Not specified"}
                        </p>

                        <p>
                          <strong>Location:</strong>{" "}
                          {expo.location || "Not specified"}
                        </p>

                        <p>
                          <strong>Start Date:</strong>{" "}
                          {formatDate(expo.startDate)}
                        </p>

                        <p>
                          <strong>End Date:</strong>{" "}
                          {formatDate(expo.endDate)}
                        </p>
                      </div>

                      <div className="directory-booth-list">
                        <h4>Reserved Booths</h4>

                        {(expo.booths || []).length === 0 ? (
                          <p className="directory-no-booth">
                            No booth reserved for this expo yet.
                          </p>
                        ) : (
                          <div className="directory-booth-grid">
                            {expo.booths.map((booth) => (
                              <div
                                className="directory-booth-card"
                                key={booth._id}
                              >
                                <div className="directory-booth-heading">
                                  <strong>{booth.boothNumber}</strong>

                                  <span
                                    className={`directory-booth-status ${
                                      booth.status === "booked"
                                        ? "directory-booked"
                                        : "directory-reserved"
                                    }`}
                                  >
                                    {booth.status}
                                  </span>
                                </div>

                                <p>
                                  <strong>Size:</strong>{" "}
                                  {booth.size || "Not specified"}
                                </p>

                                <p>
                                  <strong>Floor Position:</strong>{" "}
                                  {booth.isPositioned
                                    ? `Row ${booth.floorRow}, Column ${booth.floorColumn}`
                                    : "Not Positioned"}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            <section className="attendee-section">
              <div className="section-heading">
                <div>
                  <h2>Products & Services</h2>

                  <p>
                    Explore the company's active product catalogue.
                  </p>
                </div>

                <span className="schedule-count">
                  {selectedProfile.totalProducts || 0} Products
                </span>
              </div>

              {(selectedProfile.products || []).length === 0 ? (
                <div className="attendee-empty">
                  <h3>No Products Available</h3>
                  <p>
                    This exhibitor has not published any active products.
                  </p>
                </div>
              ) : (
                <div className="directory-product-grid">
                  {selectedProfile.products.map((product) => (
                    <article
                      className="directory-product-card"
                      key={product._id}
                    >
                      <DirectoryImage
                        key={`${product._id}-${product.image}`}
                        className="directory-product-image"
                        src={product.image}
                        alt={product.name}
                        fallback="No image available"
                      />

                      <div className="directory-product-content">
                        <span className="directory-industry-badge">
                          {product.category || "Uncategorized"}
                        </span>

                        <h3>{product.name}</h3>

                        <p>
                          {product.description ||
                            "No description available."}
                        </p>

                        <div className="directory-product-footer">
                          <strong>{formatPrice(product.price)}</strong>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="attendee-directory">
      <section className="attendee-section">
        <div className="section-heading">
          <div>
            <h2>Exhibitor Directory</h2>
            <p>
              Discover companies participating in published expos,
              explore their booths, products and services.
            </p>
          </div>

          <button
            type="button"
            className="directory-secondary-button"
            onClick={() => setRefreshKey((previous) => previous + 1)}
            disabled={directoryLoading}
          >
            {directoryLoading ? "Loading..." : "Refresh"}
          </button>
        </div>

        <form
          className="directory-filter-form"
          onSubmit={handleSearch}
        >
          <div className="directory-filter-grid">
            <div className="directory-field">
              <label htmlFor="directorySearch">Search Company</label>

              <input
                id="directorySearch"
                name="search"
                type="search"
                placeholder="Enter company name"
                value={filters.search}
                onChange={handleFilterChange}
                maxLength={100}
              />
            </div>

            <div className="directory-field">
              <label htmlFor="directoryIndustry">Industry</label>

              <input
                id="directoryIndustry"
                name="industry"
                type="text"
                placeholder="e.g. Sports, Technology"
                value={filters.industry}
                onChange={handleFilterChange}
                maxLength={100}
              />
            </div>

            <div className="directory-field">
              <label htmlFor="directoryExpo">Filter by Expo</label>

              <select
                id="directoryExpo"
                name="expoId"
                value={filters.expoId}
                onChange={handleFilterChange}
              >
                <option value="">All Published Expos</option>

                {expos.map((expo) => (
                  <option value={expo._id} key={expo._id}>
                    {expo.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="directory-filter-actions">
            <button
              type="submit"
              className="directory-primary-button"
              disabled={directoryLoading}
            >
              {directoryLoading ? "Searching..." : "Search Exhibitors"}
            </button>

            <button
              type="button"
              className="directory-secondary-button"
              onClick={handleClearFilters}
              disabled={directoryLoading}
            >
              Clear Filters
            </button>
          </div>
        </form>
      </section>

      <section className="attendee-section">
        <div className="section-heading">
          <div>
            <h2>Participating Exhibitors</h2>
          </div>

          {!directoryLoading && !directoryError && (
            <span className="schedule-count">
              {totalExhibitors}{" "}
              {totalExhibitors === 1 ? "Exhibitor" : "Exhibitors"}
            </span>
          )}
        </div>

        {directoryLoading ? (
          <div className="attendee-empty" role="status">
            Loading exhibitors...
          </div>
        ) : directoryError ? (
          <>
            <p className="attendee-error" role="alert">
              {directoryError}
            </p>

            <button
              type="button"
              className="directory-primary-button"
              onClick={() =>
                setRefreshKey((previous) => previous + 1)
              }
            >
              Try Again
            </button>
          </>
        ) : exhibitors.length === 0 ? (
          <div className="attendee-empty">
            <h3>No Exhibitors Found</h3>

            <p>
              Try changing your search or clearing the selected filters.
            </p>

            <button
              type="button"
              className="directory-secondary-button"
              onClick={handleClearFilters}
            >
              Clear Filters
            </button>
          </div>
        ) : (
          <div className="directory-exhibitor-grid">
            {exhibitors.map((exhibitor) => (
              <article
                className="directory-exhibitor-card"
                key={exhibitor._id}
              >
                <div className="directory-exhibitor-top">
                  <DirectoryImage
                    key={`${exhibitor._id}-${exhibitor.logo}`}
                    src={exhibitor.logo}
                    alt={`${exhibitor.companyName} logo`}
                    fallback={
                      (exhibitor.companyName || "C")
                        .charAt(0)
                        .toUpperCase()
                    }
                    className="directory-company-logo"
                  />

                  <div className="directory-company-name">
                    <h3>{exhibitor.companyName}</h3>

                    <span className="directory-industry-badge">
                      {exhibitor.industry || "Industry not specified"}
                    </span>
                  </div>
                </div>

                <p className="directory-card-description">
                  {exhibitor.description ||
                    "No company description available."}
                </p>

                <div className="directory-card-stats">
                  <div>
                    <span>Approved Expos</span>
                    <strong>{exhibitor.totalExpos || 0}</strong>
                  </div>

                  <div>
                    <span>Reserved Booths</span>
                    <strong>{exhibitor.totalBooths || 0}</strong>
                  </div>
                </div>

                <div className="directory-card-expos">
                  <h4>Participating Expos</h4>

                  {(exhibitor.expos || []).map((expo) => (
                    <div
                      className="directory-card-expo"
                      key={expo._id}
                    >
                      <strong>{expo.title}</strong>

                      <span>
                        {(expo.booths || []).length > 0
                          ? `Booths: ${expo.booths
                              .map((booth) => booth.boothNumber)
                              .join(", ")}`
                          : "No booth reserved yet"}
                      </span>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  className="directory-primary-button directory-view-button"
                  onClick={() => handleViewProfile(exhibitor._id)}
                >
                  View Company Profile →
                </button>
              </article>
            ))}
          </div>
        )}

        {!directoryLoading &&
          !directoryError &&
          totalPages > 1 && (
            <div className="directory-pagination">
              <button
                type="button"
                className="directory-secondary-button"
                disabled={query.page <= 1}
                onClick={() => handlePageChange(query.page - 1)}
              >
                ← Previous
              </button>

              <span>
                Page {query.page} of {totalPages}
              </span>

              <button
                type="button"
                className="directory-secondary-button"
                disabled={query.page >= totalPages}
                onClick={() => handlePageChange(query.page + 1)}
              >
                Next →
              </button>
            </div>
          )}
      </section>
    </div>
  );
}

function AttendeeSessionCard({
  session,
  registration = null,
  formatDate,
  actionLoading,
  actionsDisabled,
  onRegister,
  onCancel,
  planner,
}) {
  const capacity = Math.max(0, Number(session.capacity) || 0);

  const registeredCount = Math.max(
    0,
    Number(session.registeredCount) || 0
  );

  const remainingSeats = Math.max(
    0,
    capacity - registeredCount
  );

  const isFull = session.isFull ?? remainingSeats === 0;

  const isRegistered = Boolean(
    registration || session.isRegistered
  );

  const registrationId =
    registration?._id || session.registrationId;

  const sessionUnavailable =
    !session._id || session.status !== "scheduled";

  const canRegister =
    !isRegistered &&
    !isFull &&
    !sessionUnavailable &&
    session.canRegister !== false;

  const activities = session.schedules || [];

  const speakers = session.speakers || [];

  const activityTypes = new Set(
    activities.map((activity) => activity.type)
  );

  if (session.type) {
    activityTypes.add(session.type);
  }

  if (activityTypes.size === 0 && session._id) {
    activityTypes.add("session");
  }

  const actionId = session._id || registrationId;

  return (
    <article className="attendee-session-card">
      <div className="session-card-top">
        <div className="session-type-list">
          {Array.from(activityTypes).map((type) => (
            <span
              className={`session-activity-badge ${
                type === "workshop" ? "session-workshop-badge" : ""
              }`}
              key={type}
            >
              {type}
            </span>
          ))}
        </div>

        <div className="session-status-list">
          {isRegistered && (
            <span className="registered-status">
              ✓ Registered
            </span>
          )}

          {sessionUnavailable ? (
            <span className="session-unavailable-badge">
              {session.status || "Unavailable"}
            </span>
          ) : isFull ? (
            <span className="session-full-badge">
              Session Full
            </span>
          ) : (
            <span className="session-available-badge">
              Seats Available
            </span>
          )}
        </div>
      </div>

      <h3>{session.title || "Session unavailable"}</h3>

      <p className="session-card-expo">
        {session.expo?.title || "Expo information unavailable"}
      </p>

      {session.description && (
        <p className="session-card-description">
          {session.description}
        </p>
      )}

      {session._id && (
        <>
          <div className="session-info-grid">
            <div>
              <span>Session Date</span>
              <strong>{formatDate(session.date)}</strong>
            </div>

            <div>
              <span>Session Time</span>
              <strong>
                {session.startTime || "Not specified"}
                {" – "}
                {session.endTime || "Not specified"}
              </strong>
            </div>

            <div>
              <span>Expo Venue</span>
              <strong>
                {session.expo?.venue || "Not specified"}
              </strong>
            </div>

            {activities.length === 0 && (
              <div>
                <span>Session Location</span>
                <strong>
                  {session.location || "Not specified"}
                </strong>
              </div>
            )}
          </div>

          {activities.length > 0 && (
            <div className="session-linked-activities">
              <h4>Scheduled Activities</h4>

              {activities.map((activity) => (
                <div
                  className="session-linked-activity"
                  key={activity._id}
                >
                  <span
                    className={`session-activity-badge ${
                      activity.type === "workshop"
                        ? "session-workshop-badge"
                        : ""
                    }`}
                  >
                    {activity.type || "Session"}
                  </span>

                  <strong>{activity.title}</strong>

                  <p>
                    {formatDate(activity.date)}{" | "}
                    {activity.startTime || "Not specified"}
                    {" – "}
                    {activity.endTime || "Not specified"}
                  </p>

                  <p>
                    <strong>Location:</strong>{" "}
                    {activity.location || "Not specified"}
                  </p>
                </div>
              ))}

              {activities.length > 1 && (
                <p className="session-shared-registration-note">
                  These activities share one session registration
                  and seat capacity.
                </p>
              )}
            </div>
          )}

          {speakers.length > 0 && (
            <div className="session-speaker-list">
              <h4>Speakers</h4>

              {speakers.map((speaker) => (
                <div
                  className="session-speaker-card"
                  key={speaker._id}
                >
                  <DirectoryImage
                    key={`${speaker._id}-${speaker.image}`}
                    className="session-speaker-photo"
                    src={speaker.image}
                    alt={speaker.name || "Speaker"}
                    fallback={
                      (speaker.name || "S")
                        .charAt(0)
                        .toUpperCase()
                    }
                  />

                  <div className="session-speaker-details">
                    <strong>{speaker.name}</strong>

                    {speaker.designation && (
                      <p>{speaker.designation}</p>
                    )}

                    {speaker.company && (
                      <p>{speaker.company}</p>
                    )}

                    {speaker.bio && (
                      <details className="session-speaker-bio">
                        <summary>About Speaker</summary>
                        <p>{speaker.bio}</p>
                      </details>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="session-capacity-box">
            <div className="session-capacity-heading">
              <h4>Seat Availability</h4>

              <strong
                className={
                  isFull
                    ? "session-seats-full"
                    : "session-seats-available"
                }
              >
                {remainingSeats} Seats Left
              </strong>
            </div>

            <progress
              className={`session-capacity-progress ${
                isFull ? "session-capacity-full" : ""
              }`}
              max={Math.max(capacity, 1)}
              value={Math.min(registeredCount, Math.max(capacity, 1))}
              aria-label={`${registeredCount} of ${capacity} seats registered`}
            />

            <div className="session-capacity-stats">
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
        </>
      )}

      {!session._id && registration && (
        <p className="session-card-description">
          This session is no longer available. You can still cancel
          its existing registration.
        </p>
      )}

      <div className="session-card-actions">
        {isRegistered ? (
          <>
            <button
              type="button"
              className="session-disabled-button"
              disabled
            >
              Already Registered
            </button>

            <button
              type="button"
              className="session-cancel-button"
              disabled={actionsDisabled || !registrationId}
              onClick={() =>
                onCancel(registrationId, actionId)
              }
            >
              {actionLoading === actionId
                ? "Cancelling..."
                : "Cancel Registration"}
            </button>
          </>
        ) : (
          <button
            type="button"
            className={
              canRegister
                ? "session-register-button"
                : "session-disabled-button"
            }
            disabled={!canRegister || actionsDisabled}
            onClick={() => onRegister(session._id)}
          >
            {actionLoading === actionId
              ? "Registering..."
              : sessionUnavailable
                ? "Session Unavailable"
                : isFull
                  ? "Session Full"
                  : session.registrationStatus === "cancelled"
                    ? "Register Again"
                    : "Register for Session"}
          </button>
        )}
      </div>

      <PlannerActions
        kind="session"
        target={session}
        planner={planner}
        disabled={actionsDisabled}
      />
    </article>
  );
}

function AttendeeSessionRegistration({
  activeView,
  expos,
  formatDate,
  onCountChange,
  onNavigate,
  planner,
}) {
  const [sessions, setSessions] = useState([]);
  const [myRegistrations, setMyRegistrations] = useState([]);

  const [selectedExpoId, setSelectedExpoId] = useState("");
  const [selectedType, setSelectedType] = useState("all");
  const [sessionSearch, setSessionSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);

  const [sessionsError, setSessionsError] = useState("");
  const [registrationsError, setRegistrationsError] = useState("");

  const [actionLoading, setActionLoading] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");

  const showMyRegistrations = activeView === "mySessions";

  useEffect(() => {
    const controller = new AbortController();

    const loadSessionData = async () => {
      setLoading(true);
      setSessionsError("");
      setRegistrationsError("");

      const [
        sessionsResult,
        registrationsResult,
      ] = await Promise.allSettled([
        getAttendeeSessions("", {
          signal: controller.signal,
        }),
        getMySessionRegistrations({
          signal: controller.signal,
        }),
      ]);

      if (controller.signal.aborted) return;

      if (sessionsResult.status === "fulfilled") {
        setSessions(sessionsResult.value.sessions || []);
      } else {
        setSessions([]);

        setSessionsError(
          sessionsResult.reason?.message ||
            "Unable to load sessions and workshops."
        );
      }

      if (registrationsResult.status === "fulfilled") {
        const list = registrationsResult.value.registrations || [];

        setMyRegistrations(list);
        onCountChange(list.length);
      } else {
        setMyRegistrations([]);
        onCountChange(null);

        setRegistrationsError(
          registrationsResult.reason?.message ||
            "Unable to load session registrations."
        );
      }

      setLoading(false);
    };

    loadSessionData();

    return () => controller.abort();
  }, [refreshKey, onCountChange]);

  const handleRefresh = () => {
    setLoading(true);
    setRefreshKey((previous) => previous + 1);
  };

  const handleClearFilters = () => {
    setSelectedExpoId("");
    setSelectedType("all");
    setSessionSearch("");
  };

  const handleSessionRegister = async (sessionId) => {
    if (!sessionId || loading || actionLoading) return;

    setActionLoading(sessionId);
    setActionError("");
    setActionSuccess("");

    try {
      const data = await registerForSession(sessionId);

      setActionSuccess(
        data.message || "Session registration successful."
      );
    } catch (err) {
      setActionError(
        err.message || "Unable to register for this session."
      );
    } finally {
      handleRefresh();
      setActionLoading("");
    }
  };

  const handleSessionCancel = async (
    registrationId,
    sessionId
  ) => {
    if (!registrationId || loading || actionLoading) {
      return;
    }

    const confirmed = window.confirm(
      "Are you sure you want to cancel this session registration?"
    );

    if (!confirmed) return;

    setActionLoading(sessionId || registrationId);
    setActionError("");
    setActionSuccess("");

    try {
      const data = await cancelSessionRegistration(registrationId);

      setActionSuccess(
        data.message || "Session registration cancelled successfully."
      );
    } catch (err) {
      setActionError(
        err.message || "Unable to cancel session registration."
      );
    } finally {
      handleRefresh();
      setActionLoading("");
    }
  };

  const filteredSessions = sessions.filter((session) => {
    const sessionExpoId = session.expo?._id || session.expo;

    const expoMatches =
      !selectedExpoId ||
      String(sessionExpoId) === String(selectedExpoId);

    const typeMatches =
      selectedType === "all" ||
      session.type === selectedType ||
      (session.schedules || []).some(
        (activity) => activity.type === selectedType
      );

    const searchText = sessionSearch.trim().toLowerCase();

    const searchableText = [
      session.title,
      session.description,
      session.expo?.title,
      ...(session.speakers || []).map(
        (speaker) => speaker.name
      ),
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    const searchMatches =
      !searchText || searchableText.includes(searchText);

    return expoMatches && typeMatches && searchMatches;
  });

  const sessionMap = new Map(
    sessions.map((session) => [
      String(session._id),
      session,
    ])
  );

  const registeredSessionMap = new Map(
    myRegistrations
      .filter((registration) => registration.session)
      .map((registration) => [
        String(
          registration.session?._id || registration.session
        ),
        registration,
      ])
  );

  const actionsDisabled =
    loading || Boolean(actionLoading);

  return (
    <div className="attendee-session-module">
      {actionError && (
        <p className="attendee-error" role="alert">
          {actionError}
        </p>
      )}

      {actionSuccess && (
        <p className="attendee-success" role="status">
          {actionSuccess}
        </p>
      )}

      {!showMyRegistrations && (
        <>
          <section className="attendee-section">
            <div className="section-heading">
              <div>
                <h2>Sessions & Workshops</h2>
                <p>
                  Explore scheduled activities and reserve your seat.
                </p>
              </div>

              <button
                type="button"
                className="session-secondary-button"
                onClick={handleRefresh}
                disabled={actionsDisabled}
              >
                {loading ? "Loading..." : "Refresh"}
              </button>
            </div>

            <div className="session-filter-panel">
              <div className="session-filter-grid">
                <div className="session-filter-field">
                  <label htmlFor="sessionExpoFilter">
                    Select Expo
                  </label>

                  <select
                    id="sessionExpoFilter"
                    value={selectedExpoId}
                    onChange={(e) =>
                      setSelectedExpoId(e.target.value)
                    }
                  >
                    <option value="">
                      All Published Expos
                    </option>

                    {expos.map((expo) => (
                      <option
                        key={expo._id}
                        value={expo._id}
                      >
                        {expo.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="session-filter-field">
                  <label htmlFor="sessionTypeFilter">
                    Activity Type
                  </label>

                  <select
                    id="sessionTypeFilter"
                    value={selectedType}
                    onChange={(e) =>
                      setSelectedType(e.target.value)
                    }
                  >
                    <option value="all">All Activities</option>
                    <option value="session">Sessions</option>
                    <option value="workshop">Workshops</option>
                  </select>
                </div>

                <div className="session-filter-field">
                  <label htmlFor="sessionSearch">
                    Search
                  </label>

                  <input
                    id="sessionSearch"
                    type="search"
                    placeholder="Session or speaker name"
                    value={sessionSearch}
                    onChange={(e) =>
                      setSessionSearch(e.target.value)
                    }
                  />
                </div>
              </div>

              <button
                type="button"
                className="session-secondary-button"
                onClick={handleClearFilters}
              >
                Clear Filters
              </button>
            </div>
          </section>

          <section className="attendee-section">
            <div className="section-heading">
              <div>
                <h2>Scheduled Sessions</h2>
              </div>

              {!loading && !sessionsError && (
                <span className="schedule-count">
                  {filteredSessions.length}{" "}
                  {filteredSessions.length === 1
                    ? "Session"
                    : "Sessions"}
                </span>
              )}
            </div>

            {loading ? (
              <div className="attendee-empty" role="status">
                Loading sessions and workshops...
              </div>
            ) : sessionsError ? (
              <>
                <p className="attendee-error" role="alert">
                  {sessionsError}
                </p>

                <button
                  type="button"
                  className="session-secondary-button"
                  onClick={handleRefresh}
                >
                  Try Again
                </button>
              </>
            ) : (
              <>
                {registrationsError && (
                  <p className="attendee-error" role="alert">
                    {registrationsError}
                  </p>
                )}

                {sessions.length > 0 && (
                  <div className="session-overview-grid">
                    <div>
                      <span>Total Sessions</span>
                      <strong>{sessions.length}</strong>
                    </div>

                    <div>
                      <span>Available</span>
                      <strong>
                        {sessions.filter(
                          (session) => !session.isFull
                        ).length}
                      </strong>
                    </div>

                    <div>
                      <span>Full Sessions</span>
                      <strong>
                        {sessions.filter(
                          (session) => session.isFull
                        ).length}
                      </strong>
                    </div>

                    <div>
                      <span>My Registered Sessions</span>
                      <strong>
                        {sessions.filter(
                          (session) => session.isRegistered
                        ).length}
                      </strong>
                    </div>
                  </div>
                )}

                {filteredSessions.length === 0 ? (
                  <div className="attendee-empty">
                    <h3>No Sessions Found</h3>
                    <p>No sessions match the selected filters.</p>

                    <button
                      type="button"
                      className="session-secondary-button"
                      onClick={handleClearFilters}
                    >
                      Clear Filters
                    </button>
                  </div>
                ) : (
                  <div className="attendee-session-grid">
                    {filteredSessions.map((session) => (
                      <AttendeeSessionCard
                        key={session._id}
                        session={session}
                        registration={
                          registeredSessionMap.get(String(session._id))
                        }
                        formatDate={formatDate}
                        actionLoading={actionLoading}
                        actionsDisabled={actionsDisabled}
                        onRegister={handleSessionRegister}
                        onCancel={handleSessionCancel}
                        planner={planner}
                      />
                    ))}
                  </div>
                )}
              </>
            )}
          </section>
        </>
      )}

      {showMyRegistrations && (
        <section className="attendee-section">
          <div className="section-heading">
            <div>
              <h2>My Session Registrations</h2>
              <p>
                View and manage your registered sessions and workshops.
              </p>
            </div>

            <button
              type="button"
              className="session-secondary-button"
              onClick={handleRefresh}
              disabled={actionsDisabled}
            >
              {loading ? "Loading..." : "Refresh"}
            </button>
          </div>

          {loading ? (
            <div className="attendee-empty" role="status">
              Loading your session registrations...
            </div>
          ) : registrationsError ? (
            <>
              <p className="attendee-error" role="alert">
                {registrationsError}
              </p>

              <button
                type="button"
                className="session-secondary-button"
                onClick={handleRefresh}
              >
                Try Again
              </button>
            </>
          ) : myRegistrations.length === 0 ? (
            <div className="attendee-empty">
              <h3>No Session Registrations Yet</h3>

              <p>
                Register for a session or workshop to see it here.
              </p>

              <button
                type="button"
                className="session-register-button"
                onClick={() => onNavigate("sessions")}
              >
                Explore Sessions & Workshops
              </button>
            </div>
          ) : (
            <>
              {sessionsError && (
                <p className="attendee-error" role="alert">
                  Additional session details are unavailable.
                  Your registrations can still be managed.
                </p>
              )}

              <div className="session-registration-list-heading">
                <span className="schedule-count">
                  {myRegistrations.length}{" "}
                  {myRegistrations.length === 1
                    ? "Registration"
                    : "Registrations"}
                </span>
              </div>

              <div className="attendee-session-grid">
                {myRegistrations.map((registration) => {
                  const baseSession =
                    registration.session &&
                    typeof registration.session === "object"
                      ? registration.session
                      : {};

                  const session =
                    sessionMap.get(String(baseSession._id)) ||
                    baseSession;

                  return (
                    <AttendeeSessionCard
                      key={registration._id}
                      session={session}
                      registration={registration}
                      formatDate={formatDate}
                      actionLoading={actionLoading}
                      actionsDisabled={actionsDisabled}
                      onRegister={handleSessionRegister}
                      onCancel={handleSessionCancel}
                      planner={planner}
                    />
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}

const plannerEmptyLists = {
  expoBookmarks: null,
  sessionBookmarks: null,
  expoReminders: null,
  sessionReminders: null,
};

const plannerTargetId = (target) =>
  typeof target === "string" ? target : target?._id;

function plannerDateInput(value) {
  if (!value) return "";

  const time = new Date(value).getTime();

  if (!Number.isFinite(time)) return "";

  return new Date(time + 5 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 16);
}

function plannerDateLabel(value) {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return date.toLocaleString("en-PK", {
    timeZone: "Asia/Karachi",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function plannerEventStart(kind, target) {
  if (!target || typeof target !== "object") {
    return null;
  }

  if (kind === "expo") {
    if (!target.startDate) return null;

    const date = new Date(target.startDate);

    return Number.isNaN(date.getTime()) ? null : date;
  }

  if (!target.date) return null;

  const date = new Date(target.date);

  const match = String(target.startTime || "")
    .trim()
    .match(/^(\d{1,2}):([0-5]\d)\s*(AM|PM)?$/i);

  if (Number.isNaN(date.getTime()) || !match) {
    return null;
  }

  let hours = Number(match[1]);

  const period = match[3]?.toUpperCase();

  if (period) {
    if (hours < 1 || hours > 12) return null;

    hours = hours % 12 + (period === "PM" ? 12 : 0);
  } else if (hours > 23) {
    return null;
  }

  const time =
    String(hours).padStart(2, "0") + ":" + match[2];

  return new Date(
    date.toISOString().slice(0, 10) +
      "T" +
      time +
      ":00+05:00"
  );
}

function plannerAvailable(kind, target) {
  if (!plannerTargetId(target)) return false;

  if (kind === "expo") {
    return !target.status || target.status === "published";
  }

  return (
    target.status === "scheduled" &&
    (!target.expo?.status || target.expo.status === "published")
  );
}

function plannerCanRemind(kind, target) {
  const start = plannerEventStart(kind, target);

  return (
    plannerAvailable(kind, target) &&
    start !== null &&
    start.getTime() > Date.now()
  );
}

function useAttendeePlanner(attendee, activeMenu, navigationRevision, onNavigate) {
  const token = attendee
    ? localStorage.getItem("attendeeToken")
    : null;

  const [snapshot, setSnapshot] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [busyToken, setBusyToken] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [editor, setEditor] = useState(null);

  const actionRef = useRef(null);
  const refreshVersion = useRef(0);

  const current = snapshot?.token === token ? snapshot : null;
  const lists = current?.lists || plannerEmptyLists;

  const loading =
    Boolean(token) &&
    (!current || current.loading || current.navigationRevision !== navigationRevision);

  const busy = Boolean(token) && busyToken === token;

  useEffect(() => {
    if (!token) return;

    const controller = new AbortController();
    const version = refreshVersion.current;

    const requests = [
      [
        "expoBookmarks",
        "Expo bookmarks",
        "bookmarks",
        getMyExpoBookmarks,
      ],
      [
        "sessionBookmarks",
        "Session bookmarks",
        "bookmarks",
        getMySessionBookmarks,
      ],
      [
        "expoReminders",
        "Expo reminders",
        "reminders",
        getMyExpoReminders,
      ],
      [
        "sessionReminders",
        "Session reminders",
        "reminders",
        getMySessionReminders,
      ],
    ];

    const load = async () => {
      const results = await Promise.allSettled(
        requests.map(([, , , request]) =>
          request({
            signal: controller.signal,
          })
        )
      );

      if (
        controller.signal.aborted ||
        refreshVersion.current !== version ||
        localStorage.getItem("attendeeToken") !== token
      ) {
        return;
      }

      const nextLists = {};
      const errors = [];

      results.forEach((result, index) => {
        const [key, label, responseKey] = requests[index];

        const rows =
          result.status === "fulfilled"
            ? result.value[responseKey]
            : null;

        if (Array.isArray(rows)) {
          nextLists[key] = rows;
        } else {
          nextLists[key] = null;

          errors.push(
            label +
              ": " +
              (result.reason?.message || "Unable to load records.")
          );
        }
      });

      setSnapshot({
        token,
        navigationRevision,
        loading: false,
        lists: nextLists,
        errors,
      });
    };

    load();

    return () => controller.abort();
  }, [token, refreshKey, activeMenu, navigationRevision]);

  useEffect(() => {
    if (!token || activeMenu !== "reminders" || loading || busy) {
      return;
    }

    const controller = new AbortController();
    let timer;

    const schedule = () => {
      if (!controller.signal.aborted) {
        timer = window.setTimeout(poll, 30000);
      }
    };

    async function poll() {
      try {
        if (
          controller.signal.aborted ||
          document.hidden ||
          localStorage.getItem("attendeeToken") !== token ||
          actionRef.current?.token === token
        ) {
          return;
        }

        const version = refreshVersion.current;

        const requests = [
          ["expoReminders", "Expo reminders", getMyExpoReminders],
          ["sessionReminders", "Session reminders", getMySessionReminders],
        ];

        const results = await Promise.allSettled(
          requests.map(([, , request]) =>
            request({ signal: controller.signal })
          )
        );

        setSnapshot((previous) => {
          if (
            controller.signal.aborted ||
            localStorage.getItem("attendeeToken") !== token ||
            actionRef.current?.token === token ||
            refreshVersion.current !== version ||
            previous?.token !== token ||
            previous.navigationRevision !== navigationRevision ||
            previous.loading
          ) {
            return previous;
          }

          const nextLists = { ...previous.lists };

          const errors = previous.errors.filter(
            (error) =>
              !requests.some(([, label]) =>
                error.startsWith(label + ": ")
              )
          );

          results.forEach((result, index) => {
            const [key, label] = requests[index];

            if (
              result.status === "fulfilled" &&
              Array.isArray(result.value?.reminders)
            ) {
              nextLists[key] = result.value.reminders;
            } else {
              errors.push(
                label + ": Automatic refresh failed. Use Refresh to try again."
              );
            }
          });

          return {
            ...previous,
            lists: nextLists,
            errors,
          };
        });
      } finally {
        schedule();
      }
    }

    schedule();

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [token, activeMenu, loading, busy, refreshKey, navigationRevision]);

  const reset = () => {
    refreshVersion.current += 1;
    actionRef.current = null;
    setSnapshot(null);
    setFeedback(null);
    setEditor(null);
    setBusyToken(null);
  };

  const refresh = () => {
    refreshVersion.current += 1;

    setSnapshot((previous) =>
      previous?.token === token
        ? {
            ...previous,
            loading: true,
            errors: [],
          }
        : previous
    );

    setRefreshKey((previous) => previous + 1);
  };

  const execute = async (operation, closeEditor = false) => {
    if (
      !token ||
      loading ||
      actionRef.current?.token === token
    ) {
      return;
    }

    const action = { token };

    actionRef.current = action;

    setBusyToken(token);
    setFeedback(null);

    const isCurrent = () =>
      actionRef.current === action &&
      localStorage.getItem("attendeeToken") === token;

    try {
      const result = await operation();

      if (!isCurrent()) return;

      setFeedback({
        token,
        type: "success",
        message: result.message || "Saved successfully.",
      });

      if (closeEditor) {
        setEditor(null);
      }
    } catch (err) {
      if (!isCurrent()) return;

      setFeedback({
        token,
        type: "error",
        message: err.message || "Unable to complete the request.",
      });
    } finally {
      if (isCurrent()) {
        refresh();
        setBusyToken(null);
      }

      if (actionRef.current === action) {
        actionRef.current = null;
      }
    }
  };

  const bookmarkList = (kind) =>
    kind === "expo"
      ? lists.expoBookmarks
      : lists.sessionBookmarks;

  const findBookmark = (kind, target) => {
    const id = plannerTargetId(target);

    if (!id) return null;

    return (
      bookmarkList(kind)?.find(
        (row) =>
          String(plannerTargetId(row[kind])) === String(id)
      ) || null
    );
  };

  const removeBookmark = (kind, row) => {
    if (!row?._id || busy || loading) return;

    if (!window.confirm("Remove this bookmark?")) {
      return;
    }

    return execute(() =>
      kind === "expo"
        ? removeExpoBookmark(row._id)
        : removeSessionBookmark(row._id)
    );
  };

  const toggleBookmark = (kind, target) => {
    const id = plannerTargetId(target);
    const existing = findBookmark(kind, target);

    if (!id || !bookmarkList(kind) || busy || loading) {
      return;
    }

    if (existing) {
      return removeBookmark(kind, existing);
    }

    if (!plannerAvailable(kind, target)) {
      return;
    }

    return execute(() =>
      kind === "expo"
        ? addExpoBookmark(id)
        : addSessionBookmark(id)
    );
  };

  const openReminder = (kind, target, record = null) => {
    if (
      busy ||
      loading ||
      !plannerCanRemind(kind, target)
    ) {
      return;
    }

    const start = plannerEventStart(kind, target);

    const defaultTime = Math.max(
      Date.now() + 60000,
      start.getTime() - 30 * 60000
    );

    setFeedback(null);

    setEditor({
      token,
      kind,
      target,
      recordId: record?._id || "",
      initialDate: record
        ? plannerDateInput(record.reminderDate)
        : defaultTime < start.getTime()
          ? plannerDateInput(defaultTime)
          : "",
      initialMessage: record?.message || "",
    });

    onNavigate("reminders");
  };

  const saveReminder = (form, input, message) => {
    if (
      !form ||
      form.token !== token ||
      busy ||
      loading
    ) {
      return;
    }

    const date = new Date(input + ":00+05:00");
    const start = plannerEventStart(form.kind, form.target);

    if (
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input) ||
      Number.isNaN(date.getTime()) ||
      date.getTime() <= Date.now() ||
      !start ||
      date.getTime() >= start.getTime()
    ) {
      setFeedback({
        token,
        type: "error",
        message: "Choose a future reminder time before the event starts.",
      });

      return;
    }

    const reminderDate = date.toISOString();

    const text =
      message.trim() ||
      (form.kind === "expo"
        ? "Your expo is coming soon."
        : "Your session is coming soon.");

    return execute(() => {
      if (form.recordId) {
        const values = {
          reminderDate,
          message: text,
        };

        return form.kind === "expo"
          ? updateExpoReminder(form.recordId, values)
          : updateSessionReminder(form.recordId, values);
      }

      const id = plannerTargetId(form.target);

      return form.kind === "expo"
        ? createExpoReminder(id, reminderDate, text)
        : createSessionReminder(id, reminderDate, text);
    }, true);
  };

  const setReminderStatus = (kind, row, status) => {
    if (
      !row?._id ||
      row.status !== "active" ||
      busy ||
      loading
    ) {
      return;
    }

    if (!window.confirm(`Mark this reminder as ${status}?`)) {
      return;
    }

    return execute(() =>
      kind === "expo"
        ? updateExpoReminder(row._id, { status })
        : updateSessionReminder(row._id, { status })
    );
  };

  const removeReminder = (kind, row) => {
    if (!row?._id || busy || loading) return;

    if (!window.confirm("Delete this reminder?")) {
      return;
    }

    return execute(() =>
      kind === "expo"
        ? deleteExpoReminder(row._id)
        : deleteSessionReminder(row._id)
    );
  };

  const merged = (expoRows, sessionRows) => [
    ...(expoRows || []).map((row) => ({
      kind: "expo",
      row,
    })),
    ...(sessionRows || []).map((row) => ({
      kind: "session",
      row,
    })),
  ];

  return {
    lists,

    bookmarks: merged(
      lists.expoBookmarks,
      lists.sessionBookmarks
    ).sort(
      (a, b) =>
        new Date(b.row.createdAt) -
        new Date(a.row.createdAt)
    ),

    reminders: merged(
      lists.expoReminders,
      lists.sessionReminders
    ).sort(
      (a, b) =>
        new Date(a.row.reminderDate) -
        new Date(b.row.reminderDate)
    ),

    bookmarkCount:
      lists.expoBookmarks && lists.sessionBookmarks
        ? lists.expoBookmarks.length +
          lists.sessionBookmarks.length
        : null,

    reminderCount:
      lists.expoReminders && lists.sessionReminders
        ? lists.expoReminders.length +
          lists.sessionReminders.length
        : null,

    loading,
    busy,
    errors: loading ? [] : current?.errors || [],
    feedback: feedback?.token === token ? feedback : null,
    editor: editor?.token === token ? editor : null,
    reset,
    refresh,
    bookmarkList,
    findBookmark,
    toggleBookmark,
    removeBookmark,
    openReminder,
    saveReminder,
    closeEditor: () => setEditor(null),
    setReminderStatus,
    removeReminder,
    onNavigate,
  };
}

function PlannerActions({
  kind,
  target,
  planner,
  disabled = false,
}) {
  if (!plannerTargetId(target)) return null;

  const saved = planner.findBookmark(kind, target);

  const unavailable =
    disabled || planner.loading || planner.busy;

  return (
    <div className="attendee-planner-actions">
      <button
        type="button"
        className={`planner-button ${saved ? "planner-saved" : ""}`}
        aria-pressed={Boolean(saved)}
        disabled={
          unavailable ||
          !planner.bookmarkList(kind) ||
          (!saved && !plannerAvailable(kind, target))
        }
        onClick={() =>
          planner.toggleBookmark(kind, target)
        }
      >
        {saved ? "Bookmarked - Remove" : "Bookmark"}
      </button>

      <button
        type="button"
        className="planner-button"
        disabled={
          unavailable ||
          !plannerCanRemind(kind, target)
        }
        onClick={() =>
          planner.openReminder(kind, target)
        }
      >
        Set Reminder
      </button>
    </div>
  );
}

function PlannerReminderEditor({ form, planner }) {
  const [date, setDate] = useState(form.initialDate);
  const [message, setMessage] = useState(form.initialMessage);

  const [minimumDate, setMinimumDate] = useState(() =>
    plannerDateInput(new Date())
  );

  useEffect(() => {
    const updateMinimumDate = () => {
      setMinimumDate(plannerDateInput(new Date()));
    };

    const timer = window.setInterval(updateMinimumDate, 1000);
    window.addEventListener("focus", updateMinimumDate);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", updateMinimumDate);
    };
  }, []);

  const start = plannerEventStart(
    form.kind,
    form.target
  );

  return (
    <section className="attendee-section attendee-planner">
      <div className="section-heading">
        <div>
          <h2>
            {form.recordId ? "Edit Reminder" : "Set Reminder"}
          </h2>

          <p>
            {form.target?.title || "Selected event"}
          </p>
        </div>
      </div>

      <form
        className="planner-form"
        onSubmit={(event) => {
          event.preventDefault();
          planner.saveReminder(form, date, message);
        }}
      >
        <label>
          Reminder Date & Time (PKT)

          <input
            type="datetime-local"
            value={date}
            onChange={(event) =>
              setDate(event.target.value)
            }
            min={minimumDate}
            max={
              start
                ? plannerDateInput(
                    new Date(start.getTime() - 60000)
                  )
                : undefined
            }
            required
          />
        </label>

        {start && (
          <p>
            Event starts: {plannerDateLabel(start)} PKT
          </p>
        )}

        <label>
          Message

          <textarea
            value={message}
            onChange={(event) =>
              setMessage(event.target.value)
            }
            rows={3}
            maxLength={500}
            placeholder="Optional reminder message"
          />
        </label>

        <div className="attendee-planner-actions">
          <button
            type="submit"
            className="planner-button planner-primary"
            disabled={
              planner.busy ||
              planner.loading ||
              !date
            }
          >
            {planner.busy
              ? "Please wait..."
              : form.recordId
                ? "Update Reminder"
                : "Save Reminder"}
          </button>

          <button
            type="button"
            className="planner-button"
            disabled={planner.busy}
            onClick={planner.closeEditor}
          >
            Cancel
          </button>
        </div>
      </form>
    </section>
  );
}

function plannerReminderGroup(row) {
  if (row.status === "completed") {
    return "completed";
  }

  if (row.status === "cancelled") {
    return "cancelled";
  }

  return new Date(row.reminderDate).getTime() <= Date.now()
    ? "past"
    : "upcoming";
}

const plannerNotificationLabels = {
  pending: "Email Pending",
  processing: "Sending Email",
  sent: "Email Sent",
  failed: "Email Failed",
  skipped: "Email Skipped",
  uncertain: "Delivery Uncertain",
  unknown: "Email Status Unavailable",
};

function plannerNotificationStatus(row) {
  const status = String(
    row.notificationStatus || ""
  ).toLowerCase();

  return Object.prototype.hasOwnProperty.call(
    plannerNotificationLabels,
    status
  )
    ? status
    : "unknown";
}

function AttendeePlannerPage({
  view,
  planner,
  formatDate,
}) {
  const [kindFilter, setKindFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [notificationFilter, setNotificationFilter] =
    useState("all");
  const [search, setSearch] = useState("");

  const reminders = view === "reminders";

  const rows =
    reminders
      ? planner.reminders
      : planner.bookmarks;

  const visible = rows.filter(({ kind, row }) => {
    const target = row[kind];

    const text = [
      target?.title,
      target?.expo?.title,
      target?.venue,
      target?.location,
      row.message,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return (
      (kindFilter === "all" || kindFilter === kind) &&
      (!reminders ||
        statusFilter === "all" ||
        plannerReminderGroup(row) === statusFilter) &&
      (!reminders ||
        notificationFilter === "all" ||
        plannerNotificationStatus(row) === notificationFilter) &&
      text.includes(search.trim().toLowerCase())
    );
  });

  const disabled = planner.busy || planner.loading;

  return (
    <section className="attendee-section attendee-planner">
      <div className="section-heading">
        <div>
          <h2>
            {reminders ? "My Reminders" : "My Bookmarks"}
          </h2>

          <p>
            {reminders
              ? "Manage your saved reminder times and email notifications."
              : "Your saved expos, sessions and workshops."}
          </p>
        </div>

        <button
          type="button"
          className="planner-button"
          disabled={disabled}
          onClick={planner.refresh}
        >
          Refresh
        </button>
      </div>

      {reminders && (
        <div className="planner-summary">
          {[
            "upcoming",
            "past",
            "completed",
            "cancelled",
          ].map((group) => (
            <div key={group}>
              <span>{group}</span>

              <strong>
                {planner.reminderCount === null
                  ? "—"
                  : rows.filter(
                      ({ row }) =>
                        plannerReminderGroup(row) === group
                    ).length}
              </strong>
            </div>
          ))}
        </div>
      )}

      <div className="planner-filters">
        <label>
          Search

          <input
            type="search"
            value={search}
            placeholder="Search saved events"
            onChange={(event) =>
              setSearch(event.target.value)
            }
          />
        </label>

        <label>
          Event Type

          <select
            value={kindFilter}
            onChange={(event) =>
              setKindFilter(event.target.value)
            }
          >
            <option value="all">All Events</option>
            <option value="expo">Expos</option>
            <option value="session">
              Sessions & Workshops
            </option>
          </select>
        </label>

        {reminders && (
          <label>
            Status

            <select
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value)
              }
            >
              <option value="all">All Reminders</option>
              <option value="upcoming">Upcoming</option>
              <option value="past">Past / Due</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </label>
        )}

        {reminders && (
          <label>
            Email Notification

            <select
              value={notificationFilter}
              onChange={(event) =>
                setNotificationFilter(event.target.value)
              }
            >
              <option value="all">All Notifications</option>

              {Object.entries(plannerNotificationLabels).map(
                ([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                )
              )}
            </select>
          </label>
        )}
      </div>

      {reminders && (
        <p className="planner-notification-refresh">
          Email notification statuses refresh automatically every
          30 seconds while this page is visible.
        </p>
      )}

      <div className="attendee-planner-actions planner-browse">
        <button
          type="button"
          className="planner-button"
          onClick={() => planner.onNavigate("expos")}
        >
          Explore Expos
        </button>

        <button
          type="button"
          className="planner-button"
          onClick={() => planner.onNavigate("sessions")}
        >
          Explore Sessions
        </button>

        <button
          type="button"
          className="planner-button"
          onClick={() => {
            setSearch("");
            setKindFilter("all");
            setStatusFilter("all");
            setNotificationFilter("all");
          }}
        >
          Clear Filters
        </button>
      </div>

      {planner.errors.map((error) => (
        <p
          key={error}
          className="attendee-error"
          role="alert"
        >
          {error}
        </p>
      ))}

      {planner.loading ? (
        <p className="loading-message" role="status">
          Loading your saved events...
        </p>
      ) : visible.length === 0 ? (
        <div className="attendee-empty">
          <h3>
            {reminders
              ? "No Reminders Found"
              : "No Bookmarks Found"}
          </h3>

          <p>
            {planner.errors.length
              ? "Some records could not be loaded. Try Refresh."
              : "Explore events or change your filters to get started."}
          </p>
        </div>
      ) : (
        <div className="planner-grid">
          {visible.map(({ kind, row }) => {
            const target = row[kind];

            const group =
              reminders
                ? plannerReminderGroup(row)
                : "";

            const notificationStatus = reminders
              ? plannerNotificationStatus(row)
              : "";

            const active = row.status === "active";

            return (
              <article
                className="planner-card"
                key={`${kind}-${row._id}`}
              >
                <div className="planner-card-top">
                  <span className="planner-badge">
                    {kind === "expo"
                      ? "Expo"
                      : "Session / Workshop"}
                  </span>

                  {reminders && (
                    <span
                      className={`planner-status planner-${group}`}
                    >
                      {group === "past" ? "Past / Due" : group}
                    </span>
                  )}
                </div>

                <h3>
                  {target?.title || "Event no longer available"}
                </h3>

                {kind === "session" && (
                  <p>{target?.expo?.title || ""}</p>
                )}

                {target?.description && (
                  <p>{target.description}</p>
                )}

                {target && (
                  <div className="planner-detail-grid">
                    <div>
                      <span>Date</span>

                      <strong>
                        {formatDate(
                          kind === "expo"
                            ? target.startDate
                            : target.date
                        )}
                      </strong>
                    </div>

                    <div>
                      <span>
                        {kind === "expo" ? "End Date" : "Time"}
                      </span>

                      <strong>
                        {kind === "expo"
                          ? formatDate(target.endDate)
                          : [target.startTime, target.endTime]
                              .filter(Boolean)
                              .join(" - ") || "Not available"}
                      </strong>
                    </div>

                    <div>
                      <span>Venue</span>

                      <strong>
                        {target.venue ||
                          target.location ||
                          target.expo?.venue ||
                          "Not specified"}
                      </strong>
                    </div>

                    <div>
                      <span>Saved</span>

                      <strong>
                        {formatDate(row.createdAt)}
                      </strong>
                    </div>
                  </div>
                )}

                {reminders && (
                  <div className="planner-reminder-info">
                    <strong>
                      {plannerDateLabel(row.reminderDate)} PKT
                    </strong>

                    <p>{row.message}</p>

                    <small>Status: {row.status}</small>
                  </div>
                )}

                {reminders && (
                  <div className="planner-email-info">
                    <div className="planner-email-heading">
                      <strong>Email Notification</strong>

                      <span
                        className={`planner-email-badge planner-email-${notificationStatus}`}
                      >
                        {plannerNotificationLabels[notificationStatus]}
                      </span>
                    </div>

                    {notificationStatus === "pending" && (
                      <p>
                        Email is waiting for its scheduled delivery time.
                      </p>
                    )}

                    {notificationStatus === "processing" && (
                      <p>Your reminder email is being processed.</p>
                    )}

                    {notificationStatus === "sent" && (
                      <>
                        <p>Your reminder email has been sent successfully.</p>

                        {row.notificationSentAt && (
                          <div className="planner-email-sent-time">
                            <span>Sent On</span>

                            <strong>
                              {plannerDateLabel(row.notificationSentAt)} PKT
                            </strong>
                          </div>
                        )}
                      </>
                    )}

                    {notificationStatus === "failed" && (
                      <p>The reminder email could not be sent.</p>
                    )}

                    {notificationStatus === "skipped" && (
                      <p>Email notification was skipped.</p>
                    )}

                    {notificationStatus === "uncertain" && (
                      <p>
                        Email delivery could not be confirmed.
                        Please check your inbox.
                      </p>
                    )}

                    {notificationStatus === "unknown" && (
                      <p>Notification status is currently unavailable.</p>
                    )}
                  </div>
                )}

                <div className="attendee-planner-actions">
                  {!reminders ? (
                    <>
                      <button
                        type="button"
                        className="planner-button"
                        disabled={
                          disabled ||
                          !plannerCanRemind(kind, target)
                        }
                        onClick={() =>
                          planner.openReminder(kind, target)
                        }
                      >
                        Set Reminder
                      </button>

                      <button
                        type="button"
                        className="planner-button planner-danger"
                        disabled={disabled}
                        onClick={() =>
                          planner.removeBookmark(kind, row)
                        }
                      >
                        Remove Bookmark
                      </button>
                    </>
                  ) : (
                    <>
                      {active && (
                        <>
                          <button
                            type="button"
                            className="planner-button"
                            disabled={
                              disabled ||
                              !plannerCanRemind(kind, target)
                            }
                            onClick={() =>
                              planner.openReminder(
                                kind,
                                target,
                                row
                              )
                            }
                          >
                            Edit
                          </button>

                          <button
                            type="button"
                            className="planner-button planner-saved"
                            disabled={disabled}
                            onClick={() =>
                              planner.setReminderStatus(
                                kind,
                                row,
                                "completed"
                              )
                            }
                          >
                            Mark Completed
                          </button>

                          <button
                            type="button"
                            className="planner-button"
                            disabled={disabled}
                            onClick={() =>
                              planner.setReminderStatus(
                                kind,
                                row,
                                "cancelled"
                              )
                            }
                          >
                            Cancel Reminder
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        className="planner-button planner-danger"
                        disabled={disabled}
                        onClick={() =>
                          planner.removeReminder(kind, row)
                        }
                      >
                        Delete
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

function useAttendeeFeedback(attendee, activeMenu, navigationRevision) {
  const token = attendee
    ? localStorage.getItem("attendeeToken")
    : null;

  const [snapshot, setSnapshot] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [notice, setNotice] = useState(null);
  const [action, setAction] = useState(null);

  const sessionRef = useRef(null);
  const actionRef = useRef(null);
  const versionRef = useRef(0);

  const current =
    token &&
    snapshot?.token === token &&
    snapshot.attendee === attendee
      ? snapshot
      : null;

  const rows = current?.rows || [];
  const ready = Array.isArray(current?.rows);
  const loading =
    Boolean(token) &&
    (!current || current.loading || current.navigationRevision !== navigationRevision);

  const busy = Boolean(
    token &&
    action?.token === token &&
    action.attendee === attendee
  );

  useEffect(() => {
    const session = { token, attendee };
    sessionRef.current = session;

    return () => {
      if (sessionRef.current === session) {
        sessionRef.current = null;
      }
    };
  }, [token, attendee]);

  useEffect(() => {
    if (!token || busy) return;

    const controller = new AbortController();
    const session = sessionRef.current;
    const version = ++versionRef.current;

    const isCurrent = () =>
      !controller.signal.aborted &&
      sessionRef.current === session &&
      versionRef.current === version &&
      localStorage.getItem("attendeeToken") === token;

    const load = async () => {
      try {
        const data = await getMyAttendeeFeedback({
          signal: controller.signal,
        });

        if (!Array.isArray(data.feedback)) {
          throw new Error("Invalid feedback response.");
        }

        if (isCurrent()) {
          setSnapshot({
            token,
            attendee,
            navigationRevision,
            rows: data.feedback,
            loading: false,
            error: "",
          });
        }
      } catch (err) {
        if (isCurrent()) {
          setSnapshot({
            token,
            attendee,
            navigationRevision,
            rows: null,
            loading: false,
            error: err.message || "Unable to load your feedback.",
          });
        }
      }
    };

    load();

    return () => controller.abort();
  }, [attendee, token, activeMenu, busy, refreshKey, navigationRevision]);

  const reset = () => {
    versionRef.current += 1;
    sessionRef.current = null;
    actionRef.current = null;
    setSnapshot(null);
    setNotice(null);
    setAction(null);
  };

  const refresh = () => {
    versionRef.current += 1;

    setSnapshot((previous) =>
      previous?.token === token &&
      previous.attendee === attendee
        ? { ...previous, loading: true, error: "" }
        : previous
    );

    setRefreshKey((previous) => previous + 1);
  };

  const execute = async (id, operation) => {
    const session = sessionRef.current;

    if (
      !token ||
      !ready ||
      loading ||
      busy ||
      !session ||
      session.attendee !== attendee ||
      actionRef.current?.session === session ||
      localStorage.getItem("attendeeToken") !== token
    ) {
      return false;
    }

    const request = { session, token, attendee, id };

    actionRef.current = request;
    versionRef.current += 1;
    setAction(request);
    setNotice(null);

    const isCurrent = () =>
      sessionRef.current === session &&
      actionRef.current === request &&
      localStorage.getItem("attendeeToken") === token;

    try {
      const result = await operation();

      if (!isCurrent()) return false;

      setNotice({
        session,
        type: "success",
        message: result.message || "Feedback saved successfully.",
      });

      return true;
    } catch (err) {
      if (isCurrent()) {
        setNotice({
          session,
          type: "error",
          message: err.message || "Unable to complete the request.",
        });
      }

      return false;
    } finally {
      if (isCurrent()) {
        refresh();
        setAction(null);
      }

      if (actionRef.current === request) {
        actionRef.current = null;
      }
    }
  };

  const findFeedback = (expoId) =>
    rows.find(
      (row) =>
        String(row.expo?._id || row.expo || "") === String(expoId)
    );

  return {
    rows,
    count: ready ? rows.length : null,
    ready,
    loading,
    busy,
    busyId: busy ? action.id : "",
    error: loading ? "" : current?.error || "",
    notice:
      token &&
      notice?.session.token === token &&
      notice.session.attendee === attendee
        ? notice
        : null,
    reset,
    refresh,
    findFeedback,
    submit: (expoId, rating, comment) =>
      execute("create", () =>
        createAttendeeFeedback(expoId, rating, comment)
      ),
    remove: (id) =>
      execute(id, () => deleteAttendeeFeedback(id)),
  };
}

function FeedbackStars({ rating }) {
  return (
    <span
      className="feedback-stars"
      role="img"
      aria-label={`${rating} out of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <span
          key={star}
          className={star <= rating ? "star-filled" : "star-empty"}
          aria-hidden="true"
        >
          ★
        </span>
      ))}
    </span>
  );
}

function AttendeeFeedbackPage({
  expos,
  feedback,
  initialExpoId,
  exposLoading,
  formatDate,
  formatTicketDate,
}) {
  const [expoId, setExpoId] = useState(initialExpoId || "");
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [search, setSearch] = useState("");
  const [ratingFilter, setRatingFilter] = useState("all");
  const [formError, setFormError] = useState("");

  const disabled =
    feedback.busy || feedback.loading || !feedback.ready;

  const selectedExpo = expos.find(
    (expo) => String(expo._id) === String(expoId)
  );

  const existingFeedback =
    selectedExpo && feedback.findFeedback(expoId);

  const average = feedback.rows.length
    ? (
        feedback.rows.reduce(
          (sum, row) => sum + Number(row.rating),
          0
        ) / feedback.rows.length
      ).toFixed(2)
    : "0.00";

  const visible = feedback.rows.filter((row) => {
    const text = [
      row.expo?.title,
      row.expo?.venue,
      row.comment,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return (
      text.includes(search.trim().toLowerCase()) &&
      (ratingFilter === "all" ||
        String(row.rating) === ratingFilter)
    );
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");

    if (disabled || exposLoading) return;

    if (!selectedExpo) {
      setFormError("Please select a published Expo.");
      return;
    }

    if (existingFeedback) {
      setFormError("You have already submitted feedback for this Expo.");
      return;
    }

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      setFormError("Please select a rating between 1 and 5 stars.");
      return;
    }

    if (comment.trim().length < 5 || comment.trim().length > 1000) {
      setFormError("Comment must be between 5 and 1000 characters.");
      return;
    }

    const saved = await feedback.submit(
      expoId,
      rating,
      comment.trim()
    );

    if (saved) {
      setExpoId("");
      setRating(0);
      setComment("");
      setSearch("");
      setRatingFilter("all");
    }
  };

  const handleDelete = (id) => {
    if (disabled || !id) return;

    if (window.confirm("Are you sure you want to delete this feedback?")) {
      feedback.remove(id);
    }
  };

  return (
    <div className="attendee-feedback-module attendee-planner">
      <section className="attendee-section">
        <div className="section-heading">
          <div>
            <h2>Submit Feedback</h2>
            <p>Rate a published Expo and share your feedback.</p>
          </div>

          <button
            type="button"
            className="planner-button"
            onClick={feedback.refresh}
            disabled={feedback.loading || feedback.busy}
          >
            {feedback.loading ? "Loading..." : "Refresh"}
          </button>
        </div>

        {feedback.notice && (
          <p
            className={
              feedback.notice.type === "error"
                ? "attendee-error"
                : "attendee-success"
            }
            role={feedback.notice.type === "error" ? "alert" : "status"}
          >
            {feedback.notice.message}
          </p>
        )}

        {feedback.error && (
          <p className="attendee-error" role="alert">
            {feedback.error}
          </p>
        )}

        <form className="planner-form" onSubmit={handleSubmit}>
          <label htmlFor="feedback-expo">
            Select Published Expo *

            <select
              id="feedback-expo"
              value={expoId}
              onChange={(e) => {
                setExpoId(e.target.value);
                setFormError("");
              }}
              disabled={disabled || exposLoading}
              required
            >
              <option value="">Choose an Expo</option>

              {expos.map((expo) => (
                <option
                  key={expo._id}
                  value={expo._id}
                  disabled={Boolean(feedback.findFeedback(expo._id))}
                >
                  {expo.title}
                  {feedback.findFeedback(expo._id)
                    ? " — Feedback Submitted"
                    : ""}
                </option>
              ))}
            </select>
          </label>

          {existingFeedback && (
            <p className="feedback-submitted-notice">
              You have already submitted feedback for this Expo.
            </p>
          )}

          {!exposLoading && expos.length === 0 && (
            <p>No published Expos are currently available.</p>
          )}

          <fieldset
            className="feedback-rating-field"
            disabled={disabled || Boolean(existingFeedback)}
          >
            <legend>Rating *</legend>

            <div className="feedback-rating-picker">
              {[1, 2, 3, 4, 5].map((star) => (
                <label key={star}>
                  <input
                    type="radio"
                    name="feedback-rating"
                    value={star}
                    checked={rating === star}
                    onChange={() => {
                      setRating(star);
                      setFormError("");
                    }}
                    aria-label={`${star} ${star === 1 ? "star" : "stars"}`}
                    required
                  />

                  <span
                    className={star <= rating ? "star-filled" : "star-empty"}
                    aria-hidden="true"
                  >
                    ★
                  </span>
                </label>
              ))}

              <strong aria-live="polite">
                {rating ? `${rating} / 5` : "Select rating"}
              </strong>
            </div>
          </fieldset>

          <label htmlFor="feedback-comment">
            Comment *

            <textarea
              id="feedback-comment"
              rows={5}
              placeholder="Write your feedback..."
              value={comment}
              minLength={5}
              maxLength={1000}
              onChange={(e) => {
                setComment(e.target.value);
                setFormError("");
              }}
              disabled={disabled || Boolean(existingFeedback)}
              required
            />
          </label>

          <small className="feedback-character-count">
            {comment.length} / 1000 characters
          </small>

          {formError && (
            <p className="attendee-error" role="alert">
              {formError}
            </p>
          )}

          <div className="attendee-planner-actions">
            <button
              type="submit"
              className="planner-button planner-primary"
              disabled={
                disabled ||
                exposLoading ||
                !selectedExpo ||
                Boolean(existingFeedback)
              }
            >
              {feedback.busyId === "create"
                ? "Submitting..."
                : "Submit Feedback"}
            </button>
          </div>
        </form>
      </section>

      <section className="attendee-section">
        <div className="section-heading">
          <div>
            <h2>My Feedback</h2>
            <p>View and manage your submitted ratings and comments.</p>
          </div>

          <span className="schedule-count">
            {feedback.count ?? "—"} Feedback
          </span>
        </div>

        <div className="feedback-summary">
          <div>
            <span>Total Feedback</span>
            <strong>{feedback.count ?? "—"}</strong>
          </div>

          <div>
            <span>My Average Rating</span>

            <strong>
              {feedback.ready && feedback.rows.length
                ? `${average} / 5`
                : "—"}
            </strong>
          </div>
        </div>

        <div className="planner-filters">
          <label>
            Search Feedback

            <input
              type="search"
              value={search}
              placeholder="Search Expo or comment"
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>

          <label>
            Rating

            <select
              value={ratingFilter}
              onChange={(e) => setRatingFilter(e.target.value)}
            >
              <option value="all">All Ratings</option>
              {[5, 4, 3, 2, 1].map((star) => (
                <option key={star} value={star}>
                  {star} {star === 1 ? "Star" : "Stars"}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="attendee-planner-actions feedback-filter-actions">
          <button
            type="button"
            className="planner-button"
            onClick={() => {
              setSearch("");
              setRatingFilter("all");
            }}
          >
            Clear Filters
          </button>
        </div>

        {feedback.loading ? (
          <p className="loading-message">Loading your feedback...</p>
        ) : !feedback.ready ? (
          <div className="attendee-empty">
            Unable to load feedback. Use Refresh to try again.
          </div>
        ) : visible.length === 0 ? (
          <div className="attendee-empty">
            {feedback.rows.length === 0
              ? "You have not submitted any feedback yet."
              : "No feedback matches your filters."}
          </div>
        ) : (
          <div className="planner-grid">
            {visible.map((row) => (
              <article className="planner-card" key={row._id}>
                <div className="planner-card-top">
                  <span className="planner-badge">
                    Feedback Submitted
                  </span>

                  <strong className="feedback-rating-value">
                    {row.rating} / 5
                  </strong>
                </div>

                <h3>{row.expo?.title || "Expo unavailable"}</h3>

                <FeedbackStars rating={row.rating} />

                <p className="feedback-comment">{row.comment}</p>

                <div className="planner-detail-grid">
                  <div>
                    <span>Venue</span>
                    <strong>{row.expo?.venue || "Not available"}</strong>
                  </div>

                  <div>
                    <span>Expo Start Date</span>
                    <strong>{formatDate(row.expo?.startDate)}</strong>
                  </div>

                  <div>
                    <span>Submitted</span>
                    <strong>{formatTicketDate(row.createdAt)}</strong>
                  </div>
                </div>

                <div className="attendee-planner-actions">
                  <button
                    type="button"
                    className="planner-button planner-danger"
                    disabled={disabled}
                    onClick={() => handleDelete(row._id)}
                  >
                    {feedback.busyId === row._id
                      ? "Deleting..."
                      : "Delete Feedback"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

const attendeeVenueLocationTypes = {
  "exhibition-hall": "Exhibition Hall",
  "conference-room": "Conference Room",
  "meeting-room": "Meeting Room",
  "workshop-area": "Workshop Area",
  "food-court": "Food Court",
  entrance: "Entrance",
  exit: "Exit",
  parking: "Parking",
  restroom: "Restroom",
  "information-desk": "Information Desk",
  "first-aid": "First Aid",
  other: "Other",
};

const attendeeVenueBoothStatuses = {
  available: "Available",
  reserved: "Reserved",
  booked: "Booked",
};

function attendeeVenueLocationLabel(type) {
  return (
    attendeeVenueLocationTypes[type] ||
    String(type || "other")
      .replace(/-/g, " ")
      .replace(/\b\w/g, (letter) => letter.toUpperCase())
  );
}

function attendeeVenueBoothStatus(booth) {
  const status = String(
    booth?.status || ""
  ).toLowerCase();

  return Object.prototype.hasOwnProperty.call(
    attendeeVenueBoothStatuses,
    status
  )
    ? status
    : "unknown";
}

function attendeeVenuePositioned(booth) {
  return (
    booth?.isPositioned !== false &&
    Number.isInteger(booth?.floorRow) &&
    Number.isInteger(booth?.floorColumn) &&
    booth.floorRow >= 1 &&
    booth.floorRow <= 100 &&
    booth.floorColumn >= 1 &&
    booth.floorColumn <= 100
  );
}

function attendeeVenueUniqueValues(items, field) {
  return Array.from(
    new Set(
      items
        .map((item) => String(item[field] || "").trim())
        .filter(Boolean)
    )
  ).sort((a, b) =>
    a.localeCompare(b, undefined, {
      numeric: true,
      sensitivity: "base",
    })
  );
}

function attendeeVenueMatchesSearch(values, search) {
  return values
    .filter(Boolean)
    .map(String)
    .join(" ")
    .toLowerCase()
    .includes(search.trim().toLowerCase());
}

function attendeeVenuePrice(price) {
  if (
    price === null ||
    price === undefined ||
    price === ""
  ) {
    return "Not available";
  }

  const amount = Number(price);

  return Number.isFinite(amount)
    ? `Rs. ${amount.toLocaleString("en-PK")}`
    : "Not available";
}

function AttendeeVenueStats({ items }) {
  return (
    <div className="attendee-venue-stats">
      {items.map((item) => (
        <div
          className={`attendee-venue-stat ${
            item.status
              ? `attendee-venue-stat-${item.status}`
              : ""
          }`}
          key={item.label}
        >
          <span>{item.label}</span>
          <strong>{item.value}</strong>
        </div>
      ))}
    </div>
  );
}

function AttendeeLocationDirectory({ data, expo }) {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [buildingFilter, setBuildingFilter] = useState("all");
  const [floorFilter, setFloorFilter] = useState("all");

  const locations = Array.isArray(data?.locations)
    ? data.locations
    : [];

  const buildings = attendeeVenueUniqueValues(
    locations,
    "building"
  );

  const floors = attendeeVenueUniqueValues(
    locations.filter(
      (location) =>
        buildingFilter === "all" ||
        location.building === buildingFilter
    ),
    "floor"
  );

  const locationTypes = attendeeVenueUniqueValues(
    locations,
    "type"
  );

  const visibleLocations = locations.filter((location) => {
    return (
      (typeFilter === "all" ||
        location.type === typeFilter) &&
      (buildingFilter === "all" ||
        location.building === buildingFilter) &&
      (floorFilter === "all" ||
        location.floor === floorFilter) &&
      attendeeVenueMatchesSearch(
        [
          location.name,
          location.description,
          location.building,
          location.floor,
          attendeeVenueLocationLabel(location.type),
        ],
        search
      )
    );
  });

  const clearFilters = () => {
    setSearch("");
    setTypeFilter("all");
    setBuildingFilter("all");
    setFloorFilter("all");
  };

  return (
    <div className="attendee-venue-location-directory">
      <div className="section-heading">
        <div>
          <h2>Location Directory</h2>

          <p>
            Explore halls, rooms, facilities and other
            locations at {expo.title}.
          </p>
        </div>

        <span className="schedule-count">
          {locations.length} Locations
        </span>
      </div>

      <AttendeeVenueStats
        items={[
          {
            label: "Total Locations",
            value: data.totalLocations ?? locations.length,
          },
          {
            label: "Buildings",
            value: data.totalBuildings ?? buildings.length,
          },
          {
            label: "Floors",
            value:
              data.totalFloors ??
              attendeeVenueUniqueValues(
                locations,
                "floor"
              ).length,
          },
          {
            label: "Location Types",
            value: locationTypes.length,
          },
        ]}
      />

      <div className="attendee-venue-filters">
        <label>
          Search Locations

          <input
            type="search"
            value={search}
            placeholder="Search location, building or floor"
            onChange={(event) =>
              setSearch(event.target.value)
            }
          />
        </label>

        <label>
          Location Type

          <select
            value={typeFilter}
            onChange={(event) =>
              setTypeFilter(event.target.value)
            }
          >
            <option value="all">All Types</option>

            {locationTypes.map((type) => (
              <option key={type} value={type}>
                {attendeeVenueLocationLabel(type)}
              </option>
            ))}
          </select>
        </label>

        <label>
          Building

          <select
            value={buildingFilter}
            onChange={(event) => {
              setBuildingFilter(event.target.value);
              setFloorFilter("all");
            }}
          >
            <option value="all">All Buildings</option>

            {buildings.map((building) => (
              <option key={building} value={building}>
                {building}
              </option>
            ))}
          </select>
        </label>

        <label>
          Floor

          <select
            value={floorFilter}
            onChange={(event) =>
              setFloorFilter(event.target.value)
            }
          >
            <option value="all">All Floors</option>

            {floors.map((floor) => (
              <option key={floor} value={floor}>
                {floor}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="attendee-venue-filter-actions">
        <span>
          Showing {visibleLocations.length} of {locations.length} locations
        </span>

        <button
          type="button"
          className="planner-button"
          onClick={clearFilters}
        >
          Clear Filters
        </button>
      </div>

      {visibleLocations.length === 0 ? (
        <div className="attendee-empty">
          <h3>
            {locations.length === 0
              ? "No Locations Available"
              : "No Locations Found"}
          </h3>

          <p>
            {locations.length === 0
              ? "Locations have not been added for this Expo yet."
              : "No locations match your current search or filters."}
          </p>
        </div>
      ) : (
        <div className="attendee-venue-location-grid">
          {visibleLocations.map((location) => (
            <article
              className="attendee-venue-location-card"
              key={location._id}
            >
              <div className="attendee-venue-location-top">
                <span className="attendee-venue-type-badge">
                  {attendeeVenueLocationLabel(location.type)}
                </span>

                <span className="attendee-venue-location-icon">
                  ◎
                </span>
              </div>

              <h3>{location.name}</h3>

              <p>
                {location.description ||
                  "No additional description provided."}
              </p>

              <div className="attendee-venue-detail-grid">
                <div>
                  <span>Building</span>

                  <strong>
                    {location.building || "Not specified"}
                  </strong>
                </div>

                <div>
                  <span>Floor</span>

                  <strong>
                    {location.floor || "Not specified"}
                  </strong>
                </div>

                <div>
                  <span>Capacity</span>

                  <strong>
                    {location.capacity != null
                      ? `${location.capacity} people`
                      : "Not specified"}
                  </strong>
                </div>

                <div>
                  <span>Location Type</span>

                  <strong>
                    {attendeeVenueLocationLabel(
                      location.type
                    )}
                  </strong>
                </div>
              </div>

              <div className="attendee-venue-location-footer">
                <strong>Expo</strong>

                <span>
                  {location.expo?.title || expo.title}
                </span>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function AttendeeVenueBoothDetails({
  booth,
  expo,
  onClose,
}) {
  const status = attendeeVenueBoothStatus(booth);

  const positioned = attendeeVenuePositioned(booth);

  const exhibitor = booth.exhibitor;

  return (
    <article className="attendee-venue-selected-booth">
      <div className="attendee-venue-selected-heading">
        <div>
          <h3>Booth {booth.boothNumber}</h3>

          <p>{expo.title}</p>
        </div>

        <div className="attendee-venue-selected-actions">
          <span
            className={`attendee-venue-booth-status attendee-venue-status-${status}`}
          >
            {attendeeVenueBoothStatuses[status] ||
              "Unknown"}
          </span>

          <button
            type="button"
            className="planner-button"
            onClick={onClose}
          >
            Close Details
          </button>
        </div>
      </div>

      <div className="attendee-venue-detail-grid">
        <div>
          <span>Booth Number</span>

          <strong>
            {booth.boothNumber || "Not available"}
          </strong>
        </div>

        <div>
          <span>Size</span>

          <strong>
            {String(booth.size || "Not available").toUpperCase()}
          </strong>
        </div>

        <div>
          <span>Price</span>

          <strong>
            {attendeeVenuePrice(booth.price)}
          </strong>
        </div>

        <div>
          <span>Status</span>

          <strong>
            {attendeeVenueBoothStatuses[status] ||
              "Unknown"}
          </strong>
        </div>

        <div>
          <span>Floor Row</span>

          <strong>
            {positioned
              ? booth.floorRow
              : "Not positioned"}
          </strong>
        </div>

        <div>
          <span>Floor Column</span>

          <strong>
            {positioned
              ? booth.floorColumn
              : "Not positioned"}
          </strong>
        </div>
      </div>

      <div className="attendee-venue-exhibitor-details">
        <h4>Exhibitor Information</h4>

        {exhibitor?.companyName ? (
          <div className="attendee-venue-exhibitor-profile">
            <DirectoryImage
              key={`${exhibitor._id}-${exhibitor.logo}`}
              src={exhibitor.logo}
              alt={exhibitor.companyName}
              fallback={
                exhibitor.companyName
                  .trim()
                  .charAt(0)
                  .toUpperCase() || "E"
              }
              className="attendee-venue-exhibitor-logo"
            />

            <div>
              <h4>{exhibitor.companyName}</h4>

              <p>
                {exhibitor.industry ||
                  "Industry not specified"}
              </p>
            </div>
          </div>
        ) : (
          <p>
            {status === "available"
              ? "This booth is currently available and has no assigned exhibitor."
              : "Exhibitor information is currently unavailable."}
          </p>
        )}
      </div>

      {!positioned && (
        <p className="attendee-venue-position-notice">
          This booth has not been assigned a floor plan
          position yet.
        </p>
      )}
    </article>
  );
}

function AttendeeVenueBoothButton({
  booth,
  selected,
  onSelect,
  positioned = false,
}) {
  const status = attendeeVenueBoothStatus(booth);

  const style = positioned
    ? {
        gridRow: booth.floorRow + 1,
        gridColumn: booth.floorColumn + 1,
      }
    : undefined;

  return (
    <button
      type="button"
      className={[
        "attendee-venue-booth",
        `attendee-venue-booth-${status}`,
        selected
          ? "attendee-venue-booth-selected"
          : "",
        positioned
          ? "attendee-venue-positioned-booth"
          : "attendee-venue-unpositioned-booth",
      ]
        .filter(Boolean)
        .join(" ")}
      style={style}
      aria-pressed={selected}
      aria-label={[
        `Booth ${booth.boothNumber}`,
        attendeeVenueBoothStatuses[status] ||
          "Unknown status",
        positioned
          ? `Row ${booth.floorRow}, Column ${booth.floorColumn}`
          : "Not positioned",
        booth.exhibitor?.companyName,
      ]
        .filter(Boolean)
        .join(", ")}
      onClick={() => onSelect(String(booth._id))}
    >
      <strong>{booth.boothNumber}</strong>

      <span>
        {attendeeVenueBoothStatuses[status] ||
          "Unknown"}
      </span>

      {booth.exhibitor?.companyName && (
        <small>{booth.exhibitor.companyName}</small>
      )}
    </button>
  );
}

function AttendeeInteractiveFloorPlan({
  data,
  expo,
}) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedBoothId, setSelectedBoothId] =
    useState("");

  const booths = Array.isArray(data?.booths)
    ? data.booths
    : [];

  const positionedBooths = booths.filter(
    attendeeVenuePositioned
  );

  const unpositionedBooths = booths.filter(
    (booth) => !attendeeVenuePositioned(booth)
  );

  const availableBooths = booths.filter(
    (booth) =>
      attendeeVenueBoothStatus(booth) === "available"
  );

  const reservedBooths = booths.filter(
    (booth) =>
      attendeeVenueBoothStatus(booth) === "reserved"
  );

  const bookedBooths = booths.filter(
    (booth) =>
      attendeeVenueBoothStatus(booth) === "booked"
  );

  const visibleBooths = booths.filter((booth) => {
    return (
      (statusFilter === "all" ||
        attendeeVenueBoothStatus(booth) === statusFilter) &&
      attendeeVenueMatchesSearch(
        [
          booth.boothNumber,
          booth.size,
          booth.status,
          booth.exhibitor?.companyName,
          booth.exhibitor?.industry,
        ],
        search
      )
    );
  });

  const visiblePositionedBooths = visibleBooths.filter(
    attendeeVenuePositioned
  );

  const visibleUnpositionedBooths = visibleBooths.filter(
    (booth) => !attendeeVenuePositioned(booth)
  );

  const selectedBooth = visibleBooths.find(
    (booth) =>
      String(booth._id) === selectedBoothId
  );

  const reportedRows = Number(data?.floorPlan?.rows);

  const reportedColumns = Number(
    data?.floorPlan?.columns
  );

  const rows = Math.max(
    Number.isInteger(reportedRows) &&
      reportedRows >= 1 &&
      reportedRows <= 100
      ? reportedRows
      : 0,
    ...positionedBooths.map(
      (booth) => booth.floorRow
    )
  );

  const columns = Math.max(
    Number.isInteger(reportedColumns) &&
      reportedColumns >= 1 &&
      reportedColumns <= 100
      ? reportedColumns
      : 0,
    ...positionedBooths.map(
      (booth) => booth.floorColumn
    )
  );

  const handleSearchChange = (event) => {
    setSearch(event.target.value);
    setSelectedBoothId("");
  };

  const handleStatusChange = (event) => {
    setStatusFilter(event.target.value);
    setSelectedBoothId("");
  };

  const clearFilters = () => {
    setSearch("");
    setStatusFilter("all");
    setSelectedBoothId("");
  };

  return (
    <div className="attendee-venue-floor-plan">
      <div className="section-heading">
        <div>
          <h2>Interactive Booth Floor Plan</h2>

          <p>
            Select a booth to view its position, status
            and exhibitor information.
          </p>
        </div>

        <span className="schedule-count">
          {booths.length} Booths
        </span>
      </div>

      <AttendeeVenueStats
        items={[
          {
            label: "Total Booths",
            value: booths.length,
          },
          {
            label: "Available",
            value: availableBooths.length,
            status: "available",
          },
          {
            label: "Reserved",
            value: reservedBooths.length,
            status: "reserved",
          },
          {
            label: "Booked",
            value: bookedBooths.length,
            status: "booked",
          },
          {
            label: "Positioned",
            value: positionedBooths.length,
          },
          {
            label: "Unpositioned",
            value: unpositionedBooths.length,
          },
        ]}
      />

      <div className="attendee-venue-filters">
        <label>
          Search Booths

          <input
            type="search"
            value={search}
            placeholder="Search booth number or exhibitor"
            onChange={handleSearchChange}
          />
        </label>

        <label>
          Booth Status

          <select
            value={statusFilter}
            onChange={handleStatusChange}
          >
            <option value="all">All Statuses</option>
            <option value="available">Available</option>
            <option value="reserved">Reserved</option>
            <option value="booked">Booked</option>
          </select>
        </label>
      </div>

      <div className="attendee-venue-filter-actions">
        <span>
          Showing {visibleBooths.length} of {booths.length} booths
        </span>

        <button
          type="button"
          className="planner-button"
          onClick={clearFilters}
        >
          Clear Filters
        </button>
      </div>

      <div className="attendee-venue-floor-legend">
        {Object.entries(attendeeVenueBoothStatuses).map(
          ([status, label]) => (
            <div
              className="attendee-venue-legend-item"
              key={status}
            >
              <span
                className={`attendee-venue-legend-color attendee-venue-legend-${status}`}
              />

              <span>{label}</span>
            </div>
          )
        )}

        <div className="attendee-venue-legend-item">
          <span className="attendee-venue-legend-color attendee-venue-legend-selected" />
          <span>Selected Booth</span>
        </div>
      </div>

      {selectedBooth && (
        <AttendeeVenueBoothDetails
          booth={selectedBooth}
          expo={expo}
          onClose={() => setSelectedBoothId("")}
        />
      )}

      {booths.length === 0 ? (
        <div className="attendee-empty">
          <h3>No Booths Available</h3>

          <p>
            No booths have been added for this Expo yet.
          </p>
        </div>
      ) : visibleBooths.length === 0 ? (
        <div className="attendee-empty">
          <h3>No Booths Found</h3>

          <p>
            No booths match your current search or filters.
          </p>
        </div>
      ) : (
        <>
          <div className="attendee-venue-map-card">
            <div className="attendee-venue-map-heading">
              <div>
                <h3>Booth Layout</h3>

                <p>
                  Floor positions assigned by the
                  EventSphere administration.
                </p>
              </div>

              {positionedBooths.length > 0 && (
                <span>
                  {rows} {rows === 1 ? "Row" : "Rows"}
                  {" × "}
                  {columns}{" "}
                  {columns === 1 ? "Column" : "Columns"}
                </span>
              )}
            </div>

            {visiblePositionedBooths.length === 0 ? (
              <div className="attendee-empty">
                <h3>
                  {positionedBooths.length === 0
                    ? "No Positioned Booths"
                    : "No Matching Positioned Booths"}
                </h3>

                <p>
                  {positionedBooths.length === 0
                    ? "Floor positions have not been assigned yet."
                    : "Change your filters to view other booths."}
                </p>
              </div>
            ) : (
              <>
                <div
                  className="attendee-venue-map-scroll"
                  tabIndex={0}
                  aria-label="Scrollable booth floor plan"
                >
                  <div
                    className="attendee-venue-map-grid"
                    style={{
                      gridTemplateColumns:
                        `44px repeat(${columns}, 144px)`,
                      gridTemplateRows:
                        `36px repeat(${rows}, 105px)`,
                    }}
                  >
                    <div
                      className="attendee-venue-grid-corner"
                      style={{
                        gridRow: 1,
                        gridColumn: 1,
                      }}
                    >
                      R/C
                    </div>

                    {Array.from(
                      { length: columns },
                      (_, index) => index + 1
                    ).map((column) => (
                      <div
                        key={`column-${column}`}
                        className="attendee-venue-column-label"
                        style={{
                          gridRow: 1,
                          gridColumn: column + 1,
                        }}
                      >
                        Column {column}
                      </div>
                    ))}

                    {Array.from(
                      { length: rows },
                      (_, index) => index + 1
                    ).map((row) => (
                      <div
                        key={`row-${row}`}
                        className="attendee-venue-row-label"
                        style={{
                          gridRow: row + 1,
                          gridColumn: 1,
                        }}
                      >
                        R{row}
                      </div>
                    ))}

                    {visiblePositionedBooths.map(
                      (booth) => (
                        <AttendeeVenueBoothButton
                          key={booth._id}
                          booth={booth}
                          selected={
                            selectedBoothId ===
                            String(booth._id)
                          }
                          onSelect={setSelectedBoothId}
                          positioned
                        />
                      )
                    )}
                  </div>
                </div>

                <p className="attendee-venue-map-hint">
                  Select any displayed booth to view its
                  details. Filtered booths retain their
                  original floor positions.
                </p>

                <p className="attendee-venue-map-hint">
                  This layout displays assigned booth
                  positions and is not a scaled venue map.
                </p>
              </>
            )}
          </div>

          <div className="attendee-venue-unpositioned-section">
            <div className="section-heading">
              <div>
                <h3>Unpositioned Booths</h3>

                <p>
                  Booths without an assigned floor plan
                  position.
                </p>
              </div>

              <span className="schedule-count">
                {unpositionedBooths.length} Booths
              </span>
            </div>

            {visibleUnpositionedBooths.length === 0 ? (
              <div className="attendee-empty">
                {unpositionedBooths.length === 0
                  ? "All booths have assigned floor positions."
                  : "No unpositioned booths match your filters."}
              </div>
            ) : (
              <div className="attendee-venue-unpositioned-grid">
                {visibleUnpositionedBooths.map(
                  (booth) => (
                    <AttendeeVenueBoothButton
                      key={booth._id}
                      booth={booth}
                      selected={
                        selectedBoothId ===
                        String(booth._id)
                      }
                      onSelect={setSelectedBoothId}
                    />
                  )
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function AttendeeVenueContent({ expo, formatDate }) {
  const [view, setView] = useState("locations");

  const [refreshKey, setRefreshKey] = useState(0);

  const [snapshot, setSnapshot] = useState(null);

  const expoId = String(expo._id);

  const current =
    snapshot?.expoId === expoId &&
    snapshot?.refreshKey === refreshKey
      ? snapshot
      : null;

  const loading = !current;

  useEffect(() => {
    const controller = new AbortController();

    const loadVenueData = async () => {
      const results = await Promise.allSettled([
        getAttendeeLocations({
          expoId,
          signal: controller.signal,
        }),

        getAttendeeBoothFloorPlan(expoId, {
          signal: controller.signal,
        }),
      ]);

      if (controller.signal.aborted) {
        return;
      }

      const locationResult = results[0];

      const boothResult = results[1];

      let locationData = null;
      let boothData = null;

      let locationError = "";
      let boothError = "";

      if (locationResult.status === "fulfilled") {
        if (
          Array.isArray(
            locationResult.value?.locations
          )
        ) {
          locationData = locationResult.value;
        } else {
          locationError =
            "Invalid location directory response.";
        }
      } else {
        locationError =
          locationResult.reason?.message ||
          "Unable to load the location directory.";
      }

      if (boothResult.status === "fulfilled") {
        if (
          Array.isArray(
            boothResult.value?.booths
          )
        ) {
          boothData = boothResult.value;
        } else {
          boothError =
            "Invalid booth floor plan response.";
        }
      } else {
        boothError =
          boothResult.reason?.message ||
          "Unable to load the booth floor plan.";
      }

      if (!controller.signal.aborted) {
        setSnapshot({
          expoId,
          refreshKey,
          locationData,
          boothData,
          locationError,
          boothError,
        });
      }
    };

    loadVenueData();

    return () => controller.abort();
  }, [expoId, refreshKey]);

  const refresh = () => {
    setRefreshKey(
      (previous) => previous + 1
    );
  };

  return (
    <>
      <div className="attendee-venue-expo-card">
        <div className="attendee-venue-expo-heading">
          <div>
            <h3>{expo.title}</h3>

            {expo.description && (
              <p>{expo.description}</p>
            )}
          </div>

          <button
            type="button"
            className="planner-button"
            onClick={refresh}
            disabled={loading}
          >
            {loading ? "Loading..." : "Refresh"}
          </button>
        </div>

        <div className="attendee-venue-detail-grid">
          <div>
            <span>Venue</span>

            <strong>
              {expo.venue || "Not available"}
            </strong>
          </div>

          <div>
            <span>Location</span>

            <strong>
              {expo.location || "Not available"}
            </strong>
          </div>

          <div>
            <span>Start Date</span>

            <strong>
              {formatDate(expo.startDate)}
            </strong>
          </div>

          <div>
            <span>End Date</span>

            <strong>
              {formatDate(expo.endDate)}
            </strong>
          </div>
        </div>
      </div>

      <div
        className="attendee-venue-tabs"
        aria-label="Venue navigation views"
      >
        <button
          type="button"
          className={`attendee-venue-tab ${
            view === "locations"
              ? "attendee-venue-tab-active"
              : ""
          }`}
          aria-pressed={view === "locations"}
          onClick={() => setView("locations")}
        >
          Location Directory
        </button>

        <button
          type="button"
          className={`attendee-venue-tab ${
            view === "floor-plan"
              ? "attendee-venue-tab-active"
              : ""
          }`}
          aria-pressed={view === "floor-plan"}
          onClick={() => setView("floor-plan")}
        >
          Interactive Booth Floor Plan
        </button>
      </div>

      {loading ? (
        <p
          className="loading-message"
          role="status"
        >
          Loading Expo locations and booth floor plan...
        </p>
      ) : (
        <div className="attendee-venue-view">
          {view === "locations" && (
            <>
              {current.locationError ? (
                <div>
                  <p
                    className="attendee-error"
                    role="alert"
                  >
                    {current.locationError}
                  </p>

                  <button
                    type="button"
                    className="planner-button"
                    onClick={refresh}
                  >
                    Try Again
                  </button>
                </div>
              ) : (
                <AttendeeLocationDirectory
                  data={current.locationData}
                  expo={expo}
                />
              )}
            </>
          )}

          {view === "floor-plan" && (
            <>
              {current.boothError ? (
                <div>
                  <p
                    className="attendee-error"
                    role="alert"
                  >
                    {current.boothError}
                  </p>

                  <button
                    type="button"
                    className="planner-button"
                    onClick={refresh}
                  >
                    Try Again
                  </button>
                </div>
              ) : (
                <AttendeeInteractiveFloorPlan
                  data={current.boothData}
                  expo={expo}
                />
              )}
            </>
          )}
        </div>
      )}
    </>
  );
}

function AttendeeVenueNavigation({
  expos,
  initialExpoId,
  formatDate,
  exposLoading,
}) {
  const [requestedExpoId, setRequestedExpoId] =
    useState(
      String(initialExpoId || "")
    );

  const publishedExpos = Array.isArray(expos)
    ? expos.filter(
        (expo) =>
          expo?._id &&
          (
            !expo.status ||
            String(expo.status).toLowerCase() ===
              "published"
          )
      )
    : [];

  const selectedExpo =
    publishedExpos.find(
      (expo) =>
        String(expo._id) === requestedExpoId
    ) ||
    publishedExpos[0] ||
    null;

  const selectedExpoId = selectedExpo
    ? String(selectedExpo._id)
    : "";

  return (
    <section className="attendee-section attendee-venue-navigation">
      <div className="section-heading">
        <div>
          <h2>Venue & Floor Plan</h2>

          <p>
            Explore Expo locations and view the interactive
            booth floor plan.
          </p>
        </div>
      </div>

      <div className="attendee-venue-expo-selector">
        <label htmlFor="attendee-venue-expo">
          Select Published Expo

          <select
            id="attendee-venue-expo"
            value={selectedExpoId}
            onChange={(event) =>
              setRequestedExpoId(
                event.target.value
              )
            }
            disabled={
              exposLoading ||
              publishedExpos.length === 0
            }
          >
            {!selectedExpoId && (
              <option value="">
                {exposLoading
                  ? "Loading Expos..."
                  : "No Published Expos"}
              </option>
            )}

            {publishedExpos.map((expo) => (
              <option
                key={expo._id}
                value={expo._id}
              >
                {expo.title}
              </option>
            ))}
          </select>
        </label>
      </div>

      {exposLoading ? (
        <p className="loading-message" role="status">
          Loading published Expos...
        </p>
      ) : !selectedExpo ? (
        <div className="attendee-empty">
          <h3>No Published Expos Available</h3>

          <p>
            Location directories and booth floor plans
            will become available when an Expo is published.
          </p>
        </div>
      ) : (
        <AttendeeVenueContent
          key={selectedExpoId}
          expo={selectedExpo}
          formatDate={formatDate}
        />
      )}
    </section>
  );
}

const PasswordEyeIcon = ({ visible }) => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
    <circle cx="12" cy="12" r="3" />
    {!visible && <path d="m3 3 18 18" />}
  </svg>
);

function AttendeeSchedule() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signupName, setSignupName] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showSignup, setShowSignup] = useState(false);
  const [showForgotPassword, setShowForgotPassword] = useState(false);

  const [attendee, setAttendee] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("attendeeUser")) || null;
    } catch {
      return null;
    }
  });

  const [initialDashboardToken] = useState(() =>
    attendee ? localStorage.getItem("attendeeToken") : null
  );

  const dashboardRequestVersion = useRef(0);

  const [activeMenu, setActiveMenu] = useState("dashboard");
  const [navigationRevision, setNavigationRevision] = useState(0);
  const [loggingOut, setLoggingOut] = useState(false);
  const logoutInProgress = useRef(false);
  const [feedbackExpoId, setFeedbackExpoId] = useState("");

  const [expos, setExpos] = useState([]);
  const [selectedExpo, setSelectedExpo] = useState("");
  const [expoDetails, setExpoDetails] = useState(null);
  const [schedules, setSchedules] = useState([]);
  const [registrations, setRegistrations] = useState([]);

  const [sessionRegistrationCount, setSessionRegistrationCount] =
    useState(null);

  const [supportTickets, setSupportTickets] = useState([]);
  const [supportSubject, setSupportSubject] = useState("");
  const [supportMessage, setSupportMessage] = useState("");
  const [supportCategory, setSupportCategory] = useState("general");
  const [supportLoading, setSupportLoading] = useState(false);
  const [supportSubmitLoading, setSupportSubmitLoading] = useState(false);
  const [supportError, setSupportError] = useState("");
  const [supportSuccess, setSupportSuccess] = useState("");

  const [loading, setLoading] = useState(Boolean(initialDashboardToken));
  const [scheduleLoading, setScheduleLoading] = useState(false);

  const [registrationActionLoading, setRegistrationActionLoading] =
    useState(false);

  const [cancelLoadingId, setCancelLoadingId] = useState("");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const menuItems = [
    {
      id: "dashboard",
      label: "Dashboard",
      icon: "▦",
    },
    {
      id: "expos",
      label: "Published Expos",
      icon: "▤",
    },
    {
      id: "registrations",
      label: "My Registrations",
      icon: "✓",
    },
    {
      id: "schedule",
      label: "Expo Schedule",
      icon: "◷",
    },
    {
      id: "directory",
      label: "Exhibitor Directory",
      icon: "▣",
    },
    {
      id: "venue",
      label: "Venue & Floor Plan",
      icon: "▦",
    },
    {
      id: "sessions",
      label: "Sessions & Workshops",
      icon: "▥",
    },
    {
      id: "mySessions",
      label: "My Session Registrations",
      icon: "☑",
    },
    {
      id: "bookmarks",
      label: "My Bookmarks",
      icon: "★",
    },
    {
      id: "reminders",
      label: "My Reminders",
      icon: "◷",
    },
    {
      id: "feedback",
      label: "My Feedback",
      icon: "★",
    },
    {
      id: "support",
      label: "Support Tickets",
      icon: "✉",
    },
  ];

  const handleMenuChange = (menu) => {
    if (menu !== activeMenu) {
      setNavigationRevision((previous) => previous + 1);
    }

    setActiveMenu(menu);
    setFeedbackExpoId("");
    setError("");
    setSuccess("");
    setSupportError("");
    setSupportSuccess("");
  };

  const planner = useAttendeePlanner(
    attendee,
    activeMenu,
    navigationRevision,
    handleMenuChange
  );

  const expoFeedback = useAttendeeFeedback(
    attendee,
    activeMenu,
    navigationRevision
  );

  const handleOpenFeedback = (expoId) => {
    handleMenuChange("feedback");
    setFeedbackExpoId(expoId);
  };

  const passwordEyeStyle = {
    position: "absolute",
    right: "12px",
    top: "0",
    width: "24px",
    minWidth: "24px",
    height: "46px",
    padding: 0,
    margin: 0,
    border: "none",
    background: "transparent",
    color: "#555",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    lineHeight: 1,
    zIndex: 2,
  };

  const loadSupportTickets = async ({ isCurrent = () => true } = {}) => {
    const token = localStorage.getItem("attendeeToken");
    const canUpdate = () =>
      isCurrent() && localStorage.getItem("attendeeToken") === token;

    if (!canUpdate()) return;

    setSupportLoading(true);
    setSupportError("");

    try {
      const data = await getMyAttendeeSupportTickets();

      if (canUpdate()) setSupportTickets(data.tickets || []);
    } catch (err) {
      if (canUpdate()) {
        setSupportError(
          err.message || "Unable to load support tickets."
        );
      }
    } finally {
      if (canUpdate()) setSupportLoading(false);
    }
  };

  const loadDashboardData = async () => {
    const token = localStorage.getItem("attendeeToken");
    const version = ++dashboardRequestVersion.current;
    const isCurrent = () =>
      dashboardRequestVersion.current === version &&
      localStorage.getItem("attendeeToken") === token;

    setLoading(true);
    setError("");

    try {
      const [expoData, registrationData] = await Promise.all([
        getPublishedExposForAttendee(),
        getMyExpoRegistrations(),
      ]);

      if (!isCurrent()) return;

      setExpos(expoData.expos || []);

      setRegistrations(
        registrationData.registrations || []
      );

      await loadSupportTickets({ isCurrent });
    } catch (err) {
      if (isCurrent()) setError(err.message || "Unable to load dashboard.");
    } finally {
      if (isCurrent()) setLoading(false);
    }
  };

  useEffect(() => {
    if (!initialDashboardToken) return;

    const version = ++dashboardRequestVersion.current;
    let active = true;
    const isCurrent = () =>
      active &&
      dashboardRequestVersion.current === version &&
      localStorage.getItem("attendeeToken") === initialDashboardToken;

    Promise.all([
      getPublishedExposForAttendee(),
      getMyExpoRegistrations(),
    ])
      .then(([expoData, registrationData]) => {
        if (!isCurrent()) return;

        setExpos(expoData.expos || []);
        setRegistrations(registrationData.registrations || []);

        return loadSupportTickets({ isCurrent });
      })
      .catch((err) => {
        if (isCurrent()) setError(err.message || "Unable to load dashboard.");
      })
      .finally(() => {
        if (isCurrent()) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [initialDashboardToken]);

  useEffect(() => {
    if (!attendee || activeMenu !== "dashboard") {
      return;
    }

    const controller = new AbortController();

    const loadSessionRegistrationCount = async () => {
      try {
        const data = await getMySessionRegistrations({
          signal: controller.signal,
        });

        if (!controller.signal.aborted) {
          setSessionRegistrationCount(
            (data.registrations || []).length
          );
        }
      } catch {
        if (!controller.signal.aborted) {
          setSessionRegistrationCount(null);
        }
      }
    };

    loadSessionRegistrationCount();

    return () => controller.abort();
  }, [attendee, activeMenu, navigationRevision]);

  const handleLogin = async (e) => {
    e.preventDefault();

    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const data = await attendeeLogin(
        email.trim(),
        password
      );

      setAttendee(data.user);
      setPassword("");
      setShowPassword(false);
      setActiveMenu("dashboard");
      setSuccess("Login successful!");

      await loadDashboardData();
    } catch (err) {
      setError(err.message || "Login failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleSignup = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Password and Confirm Password do not match.");
      return;
    }

    setLoading(true);

    try {
      const data = await attendeeSignup(
        signupName.trim(),
        email.trim(),
        password
      );

      setAttendee(data.user);
      setPassword("");
      setConfirmPassword("");
      setShowPassword(false);
      setShowConfirmPassword(false);
      setSignupName("");
      setActiveMenu("dashboard");

      setSuccess(
        "Account created successfully! Welcome to EventSphere."
      );

      await loadDashboardData();
    } catch (err) {
      setError(err.message || "Signup failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!email.trim()) {
      setError("Please enter your registered email address.");
      return;
    }

    setLoading(true);

    try {
      const data = await forgotPassword(email.trim());

      setSuccess(data.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleAuthSwitch = () => {
    setShowSignup((previous) => !previous);
    setShowForgotPassword(false);
    setEmail("");
    setPassword("");
    setSignupName("");
    setConfirmPassword("");
    setShowPassword(false);
    setShowConfirmPassword(false);
    setError("");
    setSuccess("");
  };

  const handleForgotPasswordSwitch = () => {
    setShowForgotPassword(true);
    setShowSignup(false);
    setPassword("");
    setShowPassword(false);
    setError("");
    setSuccess("");
  };

  const handleBackToLogin = () => {
    setShowForgotPassword(false);
    setShowSignup(false);
    setEmail("");
    setPassword("");
    setShowPassword(false);
    setShowConfirmPassword(false);
    setError("");
    setSuccess("");
  };

  const handleExpoChange = async (e) => {
    const expoId = e.target.value;

    setSelectedExpo(expoId);
    setSchedules([]);
    setExpoDetails(null);
    setError("");
    setSuccess("");

    if (!expoId) return;

    setScheduleLoading(true);

    try {
      const data = await getAttendeeExpoSchedule(expoId);

      setExpoDetails(data.expo);
      setSchedules(data.schedules || []);
      setSuccess("Expo schedule loaded successfully.");
    } catch (err) {
      setError(err.message);
    } finally {
      setScheduleLoading(false);
    }
  };

  const handleRegister = async () => {
    if (!selectedExpo) {
      setError("Please select an Expo first.");
      return;
    }

    setRegistrationActionLoading(true);
    setError("");
    setSuccess("");

    try {
      const data = await registerForExpo(selectedExpo);

      setSuccess(
        data.message || "Expo registration successful!"
      );

      const registrationData = await getMyExpoRegistrations();

      setRegistrations(
        registrationData.registrations || []
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setRegistrationActionLoading(false);
    }
  };

  const handleCancelRegistration = async (registrationId) => {
    const confirmed = window.confirm(
      "Are you sure you want to cancel this Expo registration?"
    );

    if (!confirmed) return;

    setCancelLoadingId(registrationId);
    setError("");
    setSuccess("");

    try {
      const data = await cancelExpoRegistration(registrationId);

      setSuccess(
        data.message || "Registration cancelled successfully."
      );

      const registrationData = await getMyExpoRegistrations();

      setRegistrations(
        registrationData.registrations || []
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setCancelLoadingId("");
    }
  };

  const handleSupportTicketSubmit = async (e) => {
    e.preventDefault();

    setSupportError("");
    setSupportSuccess("");

    if (supportSubject.trim().length < 5) {
      setSupportError(
        "Subject must contain at least 5 characters."
      );
      return;
    }

    if (supportMessage.trim().length < 10) {
      setSupportError(
        "Message must contain at least 10 characters."
      );
      return;
    }

    setSupportSubmitLoading(true);

    try {
      const data = await createAttendeeSupportTicket({
        subject: supportSubject.trim(),
        message: supportMessage.trim(),
        category: supportCategory,
      });

      setSupportSuccess(
        data.message ||
          "Your support ticket has been submitted successfully."
      );

      setSupportSubject("");
      setSupportMessage("");
      setSupportCategory("general");

      await loadSupportTickets();
    } catch (err) {
      setSupportError(
        err.message || "Unable to submit your support ticket."
      );
    } finally {
      setSupportSubmitLoading(false);
    }
  };

  const handleLogout = async () => {
    if (logoutInProgress.current) return;

    logoutInProgress.current = true;
    setLoggingOut(true);
    setError("");

    try {
      const completed = await attendeeLogout();

      if (!completed) return;
    } catch (err) {
      setError(err.message || "Unable to log out. Please try again.");
      return;
    } finally {
      logoutInProgress.current = false;
      setLoggingOut(false);
    }
    dashboardRequestVersion.current += 1;
    planner.reset();
    expoFeedback.reset();

    setLoading(false);
    setSupportLoading(false);

    setAttendee(null);
    setActiveMenu("dashboard");
    setExpos([]);
    setSelectedExpo("");
    setExpoDetails(null);
    setSchedules([]);
    setRegistrations([]);
    setSessionRegistrationCount(null);
    setFeedbackExpoId("");

    setSupportTickets([]);
    setSupportSubject("");
    setSupportMessage("");
    setSupportCategory("general");
    setSupportError("");
    setSupportSuccess("");

    setEmail("");
    setPassword("");
    setSignupName("");
    setConfirmPassword("");
    setShowPassword(false);
    setShowConfirmPassword(false);
    setShowForgotPassword(false);
    setShowSignup(false);
    setError("");
    setSuccess("");
  };

  const formatDate = (date) => {
    if (!date) return "Date unavailable";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      return "Date unavailable";
    }

    return parsedDate.toLocaleDateString("en-PK", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  };

  const formatTicketDate = (date) => {
    if (!date) return "Date unavailable";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      return "Date unavailable";
    }

    return parsedDate.toLocaleString("en-PK", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const selectedExpoRegistration = registrations.find(
    (registration) => {
      const registrationExpoId =
        registration.expo?._id || registration.expo;

      return (
        String(registrationExpoId) === String(selectedExpo)
      );
    }
  );

  const groupedSchedules = schedules.reduce((groups, schedule) => {
    const dateKey = new Date(schedule.date).toDateString();

    if (!groups[dateKey]) {
      groups[dateKey] = [];
    }

    groups[dateKey].push(schedule);

    return groups;
  }, {});

  if (!attendee) {
    return (
      <div className="login-container unified-login">
        <form
          className="login-card attendee-login-card"
          onSubmit={
            showForgotPassword
              ? handleForgotPassword
              : showSignup
                ? handleSignup
                : handleLogin
          }
        >
          <h1>EventSphere</h1>

          <p>
            {showForgotPassword
              ? "Forgot Password"
              : showSignup
                ? "Attendee Registration"
                : "Attendee Portal Login"}
          </p>

          {showForgotPassword && (
            <p>
              Enter your registered email address. We will send you a
              password reset link if an attendee account exists.
            </p>
          )}

          {showSignup && (
            <>
              <label htmlFor="attendeeName">
                Full Name
              </label>

              <input
                id="attendeeName"
                type="text"
                placeholder="Enter your full name"
                value={signupName}
                onChange={(e) =>
                  setSignupName(e.target.value)
                }
                minLength={2}
                maxLength={100}
                required
              />
            </>
          )}

          <label htmlFor="attendeeEmail">
            Email Address
          </label>

          <input
            id="attendeeEmail"
            type="email"
            placeholder="Enter your email address"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setSuccess("");
              setError("");
            }}
            required
          />

          {!showForgotPassword && (
            <>
              <label htmlFor="attendeePassword">
                Password
              </label>

              <div style={{ position: "relative", width: "100%" }}>
                <input
                  id="attendeePassword"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) =>
                    setPassword(e.target.value)
                  }
                  minLength={6}
                  required
                  style={{
                    width: "100%",
                    boxSizing: "border-box",
                    paddingRight: "45px",
                  }}
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowPassword((previous) => !previous)
                  }
                  aria-label={
                    showPassword
                      ? "Hide password"
                      : "Show password"
                  }
                  style={passwordEyeStyle}
                >
                  <PasswordEyeIcon visible={showPassword} />
                </button>
              </div>
            </>
          )}

          {showSignup && (
            <>
              <label htmlFor="attendeeConfirmPassword">
                Confirm Password
              </label>

              <div style={{ position: "relative", width: "100%" }}>
                <input
                  id="attendeeConfirmPassword"
                  type={showConfirmPassword ? "text" : "password"}
                  placeholder="Re-enter your password"
                  value={confirmPassword}
                  onChange={(e) =>
                    setConfirmPassword(e.target.value)
                  }
                  minLength={6}
                  required
                  style={{
                    width: "100%",
                    boxSizing: "border-box",
                    paddingRight: "45px",
                  }}
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowConfirmPassword(
                      (previous) => !previous
                    )
                  }
                  aria-label={
                    showConfirmPassword
                      ? "Hide confirm password"
                      : "Show confirm password"
                  }
                  style={passwordEyeStyle}
                >
                  <PasswordEyeIcon
                    visible={showConfirmPassword}
                  />
                </button>
              </div>
            </>
          )}

          {!showSignup && !showForgotPassword && (
            <div style={{ textAlign: "right", marginTop: "10px" }}>
              <button
                type="button"
                onClick={handleForgotPasswordSwitch}
                disabled={loading}
                style={{
                  border: "none",
                  background: "none",
                  color: "#8a6d13",
                  cursor: "pointer",
                  fontWeight: "bold",
                  padding: "5px 0",
                }}
              >
                Forgot Password?
              </button>
            </div>
          )}

          {error && (
            <p className="attendee-error">{error}</p>
          )}

          {success && (
            <p className="attendee-success">{success}</p>
          )}

          <button type="submit" disabled={loading}>
            {loading
              ? "Please wait..."
              : showForgotPassword
                ? "Send Reset Link"
                : showSignup
                  ? "Create Attendee Account"
                  : "Login to Dashboard"}
          </button>

          {showForgotPassword ? (
            <div className="attendee-auth-switch">
              <button
                type="button"
                className="attendee-auth-switch-button"
                onClick={handleBackToLogin}
                disabled={loading}
              >
                Back to Login
              </button>
            </div>
          ) : (
            <div className="attendee-auth-switch">
              <span>
                {showSignup
                  ? "Already have an account?"
                  : "Don't have an account?"}
              </span>

              <button
                type="button"
                className="attendee-auth-switch-button"
                onClick={handleAuthSwitch}
                disabled={loading}
              >
                {showSignup
                  ? "Login Here"
                  : "Create New Account"}
              </button>
            </div>
          )}

        </form>
      </div>
    );
  }

    return (
    <div className="attendee-page app unified-portal">
      <PortalSidebar label="Attendee menu" unified>
          {menuItems.map((item) => (
            <button
              type="button"
              key={item.id}
              className={activeMenu === item.id ? "active" : ""}
              onClick={() => handleMenuChange(item.id)}
              aria-current={activeMenu === item.id ? "page" : undefined}
            >
              {item.label}
            </button>
          ))}
      </PortalSidebar>

      <div className="main-content">
        <header className="topbar">
          <div>
            <h1>{activeMenu === "dashboard" ? "Attendee Dashboard" : menuItems.find((item) => item.id === activeMenu)?.label}</h1>
            <p>Welcome back, {attendee.name || "Attendee"}!</p>
          </div>
          <div className="header-actions">
            {activeMenu === "dashboard" && (
              <button
                type="button"
                className="refresh-button"
                onClick={() => {
                  loadDashboardData();
                  setNavigationRevision((previous) => previous + 1);
                }}
                disabled={loading || loggingOut}
              >
                {loading ? "Refreshing..." : "↻ Refresh"}
              </button>
            )}
            <button
              type="button"
              className="logout-button"
              onClick={handleLogout}
              disabled={loggingOut}
            >
              {loggingOut ? "Logging out..." : "Logout"}
            </button>
          </div>
        </header>

        <main className="attendee-main dashboard-content">
          {error && (
            <p className="attendee-error">{error}</p>
          )}

          {success && (
            <p className="attendee-success">{success}</p>
          )}

          {planner.feedback && (
            <p
              className={
                planner.feedback.type === "error"
                  ? "attendee-error"
                  : "attendee-success"
              }
              role={
                planner.feedback.type === "error"
                  ? "alert"
                  : "status"
              }
            >
              {planner.feedback.message}
            </p>
          )}

          {activeMenu === "dashboard" && (
            <>
              <div>
                <h2>Dashboard Overview</h2>
                <p>Live statistics for your expo and session activity.</p>
              </div>

              <section className="stats-grid">
                {[
                  { title: "Published Expos", value: expos.length },
                  { title: "My Registrations", value: registrations.length },
                  { title: "My Session Registrations", value: sessionRegistrationCount ?? "—" },
                  { title: "Support Tickets", value: supportTickets.length },
                  { title: "My Bookmarks", value: planner.bookmarkCount ?? "—" },
                  { title: "My Reminders", value: planner.reminderCount ?? "—" },
                  { title: "My Feedback", value: expoFeedback.count ?? "—" },
                ].map((card) => (
                  <div className="stat-card" key={card.title}>
                    <h3>{card.title}</h3>
                    <h2>{card.value}</h2>
                  </div>
                ))}
              </section>

              {loading && (
                <p className="loading-message">
                  Loading dashboard...
                </p>
              )}

              <section className="attendee-section">
                <div className="section-heading">
                  <div>
                    <span className="section-eyebrow">
                      QUICK ACCESS
                    </span>

                    <h2>Explore Your Portal</h2>
                    <p>Select a section to continue.</p>
                  </div>
                </div>

                <div className="attendee-quick-links">
                  {menuItems
                    .filter(
                      (item) => item.id !== "dashboard"
                    )
                    .map((item) => (
                      <button
                        type="button"
                        key={item.id}
                        className="attendee-quick-link"
                        onClick={() =>
                          handleMenuChange(item.id)
                        }
                      >
                        <span>{item.icon}</span>
                        {item.label}
                        <span>→</span>
                      </button>
                    ))}
                </div>
              </section>
            </>
          )}

          {activeMenu === "expos" && (
            <>
              <section className="attendee-section">
                <div className="section-heading">
                  <div>
                    <span className="section-eyebrow">
                      EXPLORE EVENTS
                    </span>

                    <h2>Published Expos</h2>

                    <p>
                      Select an Expo to view details and register.
                    </p>
                  </div>
                </div>

                <div className="attendee-expo-selector">
                  <label htmlFor="expoSelect">
                    Select Published Expo
                  </label>

                  <select
                    id="expoSelect"
                    value={selectedExpo}
                    onChange={handleExpoChange}
                    disabled={
                      loading ||
                      scheduleLoading ||
                      expos.length === 0
                    }
                  >
                    <option value="">
                      Choose an Expo
                    </option>

                    {expos.map((expo) => (
                      <option
                        key={expo._id}
                        value={expo._id}
                      >
                        {expo.title}
                      </option>
                    ))}
                  </select>

                  {(loading || scheduleLoading) && (
                    <p className="loading-message">
                      Loading, please wait...
                    </p>
                  )}

                  {!loading && expos.length === 0 && (
                    <p className="empty-message">
                      No published Expos are currently available.
                    </p>
                  )}
                </div>
              </section>

              {expoDetails && (
                <>
                  <section className="attendee-section expo-details-section">
                    <div className="section-heading">
                      <div>
                        <span className="section-eyebrow">
                          EXPO OVERVIEW
                        </span>

                        <h2>{expoDetails.title}</h2>

                        <p>{expoDetails.description}</p>
                      </div>

                      <span className="published-badge">
                        Published
                      </span>
                    </div>

                    <div className="attendee-expo-info">
                      <div className="expo-info-card">
                        <span className="info-icon">⌖</span>

                        <div>
                          <span>Venue</span>

                          <strong>
                            {expoDetails.venue || "Not specified"}
                          </strong>
                        </div>
                      </div>

                      <div className="expo-info-card">
                        <span className="info-icon">◎</span>

                        <div>
                          <span>Location</span>

                          <strong>
                            {expoDetails.location || "Not specified"}
                          </strong>
                        </div>
                      </div>

                      <div className="expo-info-card">
                        <span className="info-icon">◷</span>

                        <div>
                          <span>Start Date</span>

                          <strong>
                            {formatDate(expoDetails.startDate)}
                          </strong>
                        </div>
                      </div>

                      <div className="expo-info-card">
                        <span className="info-icon">◷</span>

                        <div>
                          <span>End Date</span>

                          <strong>
                            {formatDate(expoDetails.endDate)}
                          </strong>
                        </div>
                      </div>
                    </div>

                    <PlannerActions
                      kind="expo"
                      target={expoDetails}
                      planner={planner}
                    />

                    <div className="attendee-planner-actions">
                      <button
                        type="button"
                        className={
                          expoFeedback.findFeedback(expoDetails._id)
                            ? "planner-button planner-saved"
                            : "planner-button"
                        }
                        onClick={() =>
                          handleOpenFeedback(expoDetails._id)
                        }
                        disabled={expoFeedback.loading || expoFeedback.busy}
                      >
                        {expoFeedback.findFeedback(expoDetails._id)
                          ? "Feedback Submitted — View"
                          : "Give Feedback"}
                      </button>
                    </div>
                  </section>

                  <section className="attendee-section registration-section">
                    <div className="section-heading">
                      <div>
                        <span className="section-eyebrow">
                          JOIN THE EVENT
                        </span>

                        <h2>Expo Registration</h2>

                        <p>
                          Register for this Expo and manage participation.
                        </p>
                      </div>
                    </div>

                    <div className="registration-action-card">
                      <div className="registration-action-content">
                        <h3>{expoDetails.title}</h3>

                        {selectedExpoRegistration ? (
                          <>
                            <p>Your registration is confirmed.</p>

                            <span className="registered-status">
                              ✓ Registered
                            </span>
                          </>
                        ) : (
                          <>
                            <p>
                              You are not registered for this Expo yet.
                              Register to confirm your participation.
                            </p>

                            <button
                              type="button"
                              className="register-expo-button"
                              onClick={handleRegister}
                              disabled={registrationActionLoading}
                            >
                              {registrationActionLoading
                                ? "Registering..."
                                : "Register for Expo"}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </section>
                </>
              )}
            </>
          )}

          {activeMenu === "registrations" && (
            <section className="attendee-section registration-section">
              <div className="section-heading">
                <div>
                  <span className="section-eyebrow">
                    YOUR EVENTS
                  </span>

                  <h2>My Registrations</h2>

                  <p>
                    View and manage your registered Expos.
                  </p>
                </div>
              </div>

              {loading ? (
                <p className="loading-message">
                  Loading registrations...
                </p>
              ) : registrations.length === 0 ? (
                <div className="registration-empty">
                  <h3>No Registrations Yet</h3>

                  <p>
                    You have not registered for any Expo. Visit Published
                    Expos to get started.
                  </p>

                  <button
                    type="button"
                    className="register-expo-button"
                    onClick={() =>
                      handleMenuChange("expos")
                    }
                  >
                    Explore Expos
                  </button>
                </div>
              ) : (
                <div className="my-registrations-list">
                  {registrations.map((registration) => {
                    const expo = registration.expo || {};

                    return (
                      <article
                        className="my-registration-card"
                        key={registration._id}
                      >
                        <span className="registration-status-badge">
                          Registered
                        </span>

                        <h3>{expo.title || "Expo"}</h3>

                        <p>
                          <strong>Venue:</strong>{" "}
                          {expo.venue || "Not specified"}
                        </p>

                        <p>
                          <strong>Location:</strong>{" "}
                          {expo.location || "Not specified"}
                        </p>

                        <p>
                          <strong>Start Date:</strong>{" "}
                          {formatDate(expo.startDate)}
                        </p>

                        <p>
                          <strong>End Date:</strong>{" "}
                          {formatDate(expo.endDate)}
                        </p>

                        <div className="registration-card-footer">
                          <span className="registered-status">
                            ✓ Active Registration
                          </span>

                          <button
                            type="button"
                            className="cancel-registration-button"
                            onClick={() =>
                              handleCancelRegistration(
                                registration._id
                              )
                            }
                            disabled={
                              cancelLoadingId === registration._id
                            }
                          >
                            {cancelLoadingId === registration._id
                              ? "Cancelling..."
                              : "Cancel Registration"}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}
                    {activeMenu === "schedule" && (
            <>
              <section className="attendee-section">
                <div className="section-heading">
                  <div>
                    <span className="section-eyebrow">
                      EVENT ACTIVITIES
                    </span>

                    <h2>Expo Schedule</h2>

                    <p>
                      Select an Expo to view its programme.
                    </p>
                  </div>
                </div>

                <div className="attendee-expo-selector">
                  <label htmlFor="scheduleExpoSelect">
                    Select Published Expo
                  </label>

                  <select
                    id="scheduleExpoSelect"
                    value={selectedExpo}
                    onChange={handleExpoChange}
                    disabled={
                      loading ||
                      scheduleLoading ||
                      expos.length === 0
                    }
                  >
                    <option value="">
                      Choose an Expo
                    </option>

                    {expos.map((expo) => (
                      <option
                        key={expo._id}
                        value={expo._id}
                      >
                        {expo.title}
                      </option>
                    ))}
                  </select>

                  {scheduleLoading && (
                    <p className="loading-message">
                      Loading schedule...
                    </p>
                  )}

                  {!loading && expos.length === 0 && (
                    <p className="empty-message">
                      No published Expos are currently available.
                    </p>
                  )}
                </div>
              </section>

              {expoDetails && (
                <section className="attendee-section attendee-schedule-section">
                  <div className="section-heading">
                    <div>
                      <span className="section-eyebrow">
                        EXPO PROGRAMME
                      </span>

                      <h2>{expoDetails.title}</h2>

                      <p>
                        Explore scheduled sessions and activities.
                      </p>
                    </div>

                    <span className="schedule-count">
                      {schedules.length}{" "}
                      {schedules.length === 1
                        ? "Event"
                        : "Events"}
                    </span>
                  </div>

                  {schedules.length === 0 ? (
                    <div className="attendee-empty">
                      <div className="empty-calendar-icon">
                        ▦
                      </div>

                      <h3>No Schedule Available</h3>

                      <p>
                        The schedule for this Expo has not been added yet.
                        Please check again later.
                      </p>
                    </div>
                  ) : (
                    Object.entries(groupedSchedules).map(
                      ([date, daySchedules]) => (
                        <div
                          className="attendee-day"
                          key={date}
                        >
                          <div className="day-heading">
                            <span className="day-date-icon">
                              ▣
                            </span>

                            <h3>
                              {formatDate(daySchedules[0].date)}
                            </h3>

                            <span className="day-event-count">
                              {daySchedules.length}{" "}
                              {daySchedules.length === 1
                                ? "activity"
                                : "activities"}
                            </span>
                          </div>

                          <div className="attendee-timeline">
                            {daySchedules.map((schedule) => (
                              <article
                                className="attendee-schedule-card"
                                key={schedule._id}
                              >
                                <div className="attendee-time">
                                  <strong>
                                    {schedule.startTime}
                                  </strong>

                                  <span>
                                    to {schedule.endTime}
                                  </span>
                                </div>

                                <div className="timeline-marker"></div>

                                <div className="attendee-schedule-content">
                                  <span
                                    className={`attendee-type type-${(
                                      schedule.type || "other"
                                    )
                                      .toLowerCase()
                                      .replace(/\s+/g, "-")}`}
                                  >
                                    {schedule.type || "Other"}
                                  </span>

                                  <h4>{schedule.title}</h4>

                                  {schedule.description && (
                                    <p className="schedule-description">
                                      {schedule.description}
                                    </p>
                                  )}

                                  <div className="schedule-meta">
                                    <span>
                                      <strong>Location:</strong>{" "}
                                      {schedule.location ||
                                        "Not specified"}
                                    </span>
                                  </div>

                                  {schedule.session && (
                                    <div className="attendee-detail">
                                      <span>SESSION</span>

                                      <strong>
                                        {schedule.session.title}
                                      </strong>

                                      {schedule.session.description && (
                                        <p>
                                          {schedule.session.description}
                                        </p>
                                      )}
                                    </div>
                                  )}

                                  {schedule.speaker && (
                                    <div className="attendee-speaker">
                                      <div className="speaker-avatar">
                                        {(schedule.speaker.name || "S")
                                          .charAt(0)
                                          .toUpperCase()}
                                      </div>

                                      <div>
                                        <span>Speaker</span>

                                        <strong>
                                          {schedule.speaker.name}
                                        </strong>

                                        {schedule.speaker.designation && (
                                          <p>
                                            {schedule.speaker.designation}
                                          </p>
                                        )}

                                        {schedule.speaker.company && (
                                          <p>
                                            {schedule.speaker.company}
                                          </p>
                                        )}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </article>
                            ))}
                          </div>
                        </div>
                      )
                    )
                  )}
                </section>
              )}
            </>
          )}

          {activeMenu === "directory" && (
            <AttendeeExhibitorDirectory
              key={
                attendee._id ||
                attendee.id ||
                attendee.email
              }
              expos={expos}
              formatDate={formatDate}
            />
          )}

          {activeMenu === "venue" && (
            <AttendeeVenueNavigation
              key={
                attendee._id ||
                attendee.id ||
                attendee.email
              }
              expos={expos}
              initialExpoId={selectedExpo}
              formatDate={formatDate}
              exposLoading={loading}
            />
          )}

          {(activeMenu === "sessions" ||
            activeMenu === "mySessions") && (
            <AttendeeSessionRegistration
              key={
                attendee._id ||
                attendee.id ||
                attendee.email
              }
              activeView={activeMenu}
              expos={expos}
              formatDate={formatDate}
              onCountChange={setSessionRegistrationCount}
              onNavigate={handleMenuChange}
              planner={planner}
            />
          )}

          {activeMenu === "reminders" && planner.editor && (
            <PlannerReminderEditor
              key={
                planner.editor.kind +
                ":" +
                plannerTargetId(planner.editor.target) +
                ":" +
                planner.editor.recordId
              }
              form={planner.editor}
              planner={planner}
            />
          )}

          {(activeMenu === "bookmarks" ||
            activeMenu === "reminders") && (
            <AttendeePlannerPage
              key={activeMenu}
              view={activeMenu}
              planner={planner}
              formatDate={formatDate}
            />
          )}

          {activeMenu === "feedback" && (
            <AttendeeFeedbackPage
              key={
                attendee._id ||
                attendee.id ||
                attendee.email
              }
              expos={expos}
              feedback={expoFeedback}
              initialExpoId={feedbackExpoId}
              exposLoading={loading}
              formatDate={formatDate}
              formatTicketDate={formatTicketDate}
            />
          )}

          {activeMenu === "support" && (
            <section className="attendee-section attendee-support-section">
              <div className="section-heading">
                <div>
                  <span className="section-eyebrow">
                    HELP & SUPPORT
                  </span>

                  <h2>Support Center</h2>

                  <p>
                    Submit a support request and track the response from
                    our administration team.
                  </p>
                </div>

                <span className="schedule-count">
                  {supportTickets.length}{" "}
                  {supportTickets.length === 1
                    ? "Ticket"
                    : "Tickets"}
                </span>
              </div>

              <div className="support-form-card">
                <h3>Submit a New Support Ticket</h3>

                <p>
                  Describe your issue clearly so our team can assist you.
                </p>

                <form onSubmit={handleSupportTicketSubmit}>
                  <div className="support-form-group">
                    <label htmlFor="supportSubject">
                      Subject
                    </label>

                    <input
                      id="supportSubject"
                      type="text"
                      placeholder="Enter your issue subject"
                      value={supportSubject}
                      onChange={(e) =>
                        setSupportSubject(e.target.value)
                      }
                      minLength={5}
                      maxLength={150}
                      required
                    />

                    <small>
                      Minimum 5 and maximum 150 characters.
                    </small>
                  </div>

                  <div className="support-form-group">
                    <label htmlFor="supportCategory">
                      Category
                    </label>

                    <select
                      id="supportCategory"
                      value={supportCategory}
                      onChange={(e) =>
                        setSupportCategory(e.target.value)
                      }
                      required
                    >
                      <option value="general">General</option>
                      <option value="technical">Technical</option>
                      <option value="registration">Registration</option>
                      <option value="payment">Payment</option>
                      <option value="booth">Booth</option>
                      <option value="other">Other</option>
                    </select>
                  </div>

                  <div className="support-form-group">
                    <label htmlFor="supportMessage">
                      Describe Your Issue
                    </label>

                    <textarea
                      id="supportMessage"
                      placeholder="Explain your issue in detail..."
                      value={supportMessage}
                      onChange={(e) =>
                        setSupportMessage(e.target.value)
                      }
                      minLength={10}
                      maxLength={2000}
                      rows={5}
                      required
                    />

                    <small>
                      Minimum 10 and maximum 2000 characters.
                    </small>
                  </div>

                  {supportError && (
                    <p className="support-message-error">
                      {supportError}
                    </p>
                  )}

                  {supportSuccess && (
                    <p className="support-message-success">
                      {supportSuccess}
                    </p>
                  )}

                  <button
                    type="submit"
                    className="support-submit-button"
                    disabled={supportSubmitLoading}
                  >
                    {supportSubmitLoading
                      ? "Submitting Ticket..."
                      : "Submit Support Ticket"}
                  </button>
                </form>
              </div>

              <div className="support-ticket-list">
                <div className="support-ticket-list-heading">
                  <div>
                    <h3>My Support Tickets</h3>

                    <p>
                      Track the status and replies for your requests.
                    </p>
                  </div>

                  <button
                    type="button"
                    className="support-refresh-button"
                    onClick={loadSupportTickets}
                    disabled={supportLoading}
                  >
                    {supportLoading
                      ? "Refreshing..."
                      : "Refresh"}
                  </button>
                </div>

                {supportLoading ? (
                  <div className="support-empty-state">
                    Loading your support tickets...
                  </div>
                ) : supportTickets.length === 0 ? (
                  <div className="support-empty-state">
                    <h4>No Support Tickets Yet</h4>

                    <p>
                      You have not submitted any support requests.
                      Use the form above if you need assistance.
                    </p>
                  </div>
                ) : (
                  <div className="support-ticket-grid">
                    {supportTickets.map((ticket) => (
                      <article
                        className="attendee-support-ticket-card"
                        key={ticket._id}
                      >
                        <div className="support-ticket-card-top">
                          <span className="support-ticket-category">
                            {(ticket.category || "general")
                              .replace(/-/g, " ")}
                          </span>

                          <span
                            className={`support-ticket-status status-${(
                              ticket.status || "pending"
                            ).replace(/-/g, "")}`}
                          >
                            {(ticket.status || "pending")
                              .replace(/-/g, " ")}
                          </span>
                        </div>

                        <h4>{ticket.subject}</h4>

                        <p className="support-ticket-message">
                          {ticket.message}
                        </p>

                        <div className="support-ticket-date">
                          Submitted:{" "}
                          {formatTicketDate(ticket.createdAt)}
                        </div>

                        <div className="support-admin-reply">
                          <strong>Admin Reply</strong>

                          {ticket.adminReply ? (
                            <p>{ticket.adminReply}</p>
                          ) : (
                            <p className="support-no-reply">
                              Our team has not replied to this ticket yet.
                            </p>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          <footer className="attendee-footer">
            <strong>EventSphere</strong>

            <span>
              Making every event experience better.
            </span>
          </footer>
        </main>
      </div>
    </div>
  );
}

export default AttendeeSchedule;