import { useCallback, useEffect, useState } from "react";

import {
  getAllSupportTickets,
  updateSupportTicket,
} from "./services/api";

import "./SupportTicketManagement.css";

const ticketStatuses = [
  "pending",
  "in-progress",
  "resolved",
  "rejected",
];

const ticketCategories = [
  "general",
  "technical",
  "registration",
  "payment",
  "booth",
  "other",
];

const getTicketStats = (tickets) => ({
  total: tickets.length,

  pending: tickets.filter(
    (ticket) => ticket.status === "pending"
  ).length,

  inProgress: tickets.filter(
    (ticket) => ticket.status === "in-progress"
  ).length,

  resolved: tickets.filter(
    (ticket) => ticket.status === "resolved"
  ).length,

  rejected: tickets.filter(
    (ticket) => ticket.status === "rejected"
  ).length,
});

const formatStatus = (value) => {
  if (!value) return "N/A";

  return String(value)
    .split("-")
    .map(
      (word) =>
        word.charAt(0).toUpperCase() + word.slice(1)
    )
    .join(" ");
};

const formatDate = (date) => {
  if (!date) return "N/A";

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return "N/A";
  }

  return parsedDate.toLocaleString();
};

function SupportTicketManagement({ onStatsChange }) {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [roleFilter, setRoleFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");

  const [selectedTicket, setSelectedTicket] = useState(null);
  const [status, setStatus] = useState("pending");
  const [adminReply, setAdminReply] = useState("");
  const [saving, setSaving] = useState(false);

  const [modalError, setModalError] = useState("");

  const requestTickets = useCallback(
    async ({ signal } = {}) => {
      try {
        const data = await getAllSupportTickets({ signal });

        if (signal?.aborted) return;

        const ticketList = Array.isArray(data.tickets)
          ? data.tickets
          : [];

        setTickets(ticketList);

        if (typeof onStatsChange === "function") {
          onStatsChange(getTicketStats(ticketList));
        }
      } catch (err) {
        if (
          signal?.aborted ||
          err.name === "AbortError"
        ) {
          return;
        }

        setError(
          err.message || "Failed to fetch support tickets"
        );
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [onStatsChange]
  );

  const fetchTickets = useCallback(async (options = {}) => {
    setLoading(true);
    setError("");
    await requestTickets(options);
  }, [requestTickets]);

  useEffect(() => {
    const controller = new AbortController();

    getAllSupportTickets({
      signal: controller.signal,
    })
      .then((data) => {
        if (controller.signal.aborted) return;

        const ticketList = Array.isArray(data.tickets)
          ? data.tickets
          : [];

        setTickets(ticketList);

        if (typeof onStatsChange === "function") {
          onStatsChange(getTicketStats(ticketList));
        }
      })
      .catch((err) => {
        if (
          controller.signal.aborted ||
          err.name === "AbortError"
        ) {
          return;
        }

        setError(
          err.message || "Failed to fetch support tickets"
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [onStatsChange]);

  const openTicket = (ticket) => {
    setSelectedTicket(ticket);
    setStatus(ticket.status || "pending");
    setAdminReply(ticket.adminReply || "");
    setError("");
    setSuccess("");
    setModalError("");
  };

  const closeTicket = () => {
    if (saving) return;

    setSelectedTicket(null);
    setStatus("pending");
    setAdminReply("");
    setModalError("");
  };

  const handleUpdate = async (e) => {
    e.preventDefault();

    if (!selectedTicket || saving) return;

    if (!selectedTicket._id) {
      setModalError("Ticket ID is missing.");
      return;
    }

    if (!ticketStatuses.includes(status)) {
      setModalError("Please select a valid ticket status.");
      return;
    }

    if (adminReply.trim().length > 2000) {
      setModalError(
        "Admin reply cannot exceed 2000 characters."
      );
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");
      setModalError("");

      await updateSupportTicket(selectedTicket._id, {
        status,
        adminReply: adminReply.trim(),
      });

      setSuccess("Support ticket updated successfully.");
      setSelectedTicket(null);
      setStatus("pending");
      setAdminReply("");

      await fetchTickets();
    } catch (err) {
      setModalError(
        err.message || "Failed to update support ticket"
      );
    } finally {
      setSaving(false);
    }
  };

  const clearFilters = () => {
    setSearch("");
    setStatusFilter("all");
    setRoleFilter("all");
    setCategoryFilter("all");
  };

  const stats = getTicketStats(tickets);

  const filteredTickets = tickets.filter((ticket) => {
    const searchText = search.trim().toLowerCase();

    const searchableFields = [
      ticket.subject,
      ticket.message,
      ticket.user?.name,
      ticket.user?.email,
      ticket.user?.role,
      ticket.category,
      ticket.adminReply,
    ];

    const matchesSearch =
      !searchText ||
      searchableFields.some((value) =>
        String(value || "")
          .toLowerCase()
          .includes(searchText)
      );

    const matchesStatus =
      statusFilter === "all" ||
      ticket.status === statusFilter;

    const matchesRole =
      roleFilter === "all" ||
      ticket.user?.role === roleFilter;

    const matchesCategory =
      categoryFilter === "all" ||
      ticket.category === categoryFilter;

    return (
      matchesSearch &&
      matchesStatus &&
      matchesRole &&
      matchesCategory
    );
  });

  const hasActiveFilters =
    Boolean(search.trim()) ||
    statusFilter !== "all" ||
    roleFilter !== "all" ||
    categoryFilter !== "all";

  return (
    <div className="support-management">
      <div className="support-header">
        <div>
          <h2>Support Ticket Management</h2>

          <p>
            View and manage attendee and exhibitor support requests.
          </p>
        </div>

        <button
          type="button"
          className="support-refresh-btn"
          onClick={() => fetchTickets()}
          disabled={
            loading ||
            saving ||
            Boolean(selectedTicket)
          }
        >
          {loading ? "Refreshing..." : "Refresh Tickets"}
        </button>
      </div>

      {error && (
        <div className="support-alert support-error" role="alert">
          {error}
        </div>
      )}

      {success && (
        <div className="support-alert support-success" role="status">
          {success}
        </div>
      )}

      <div className="support-stats">
        <div className="support-stat-card">
          <span>Total Tickets</span>
          <strong>{stats.total}</strong>
        </div>

        <div className="support-stat-card">
          <span>Pending</span>
          <strong>{stats.pending}</strong>
        </div>

        <div className="support-stat-card">
          <span>In Progress</span>
          <strong>{stats.inProgress}</strong>
        </div>

        <div className="support-stat-card">
          <span>Resolved</span>
          <strong>{stats.resolved}</strong>
        </div>

        <div className="support-stat-card">
          <span>Rejected</span>
          <strong>{stats.rejected}</strong>
        </div>
      </div>

      <div className="support-filters">
        <input
          type="text"
          aria-label="Search support tickets"
          placeholder="Search by subject, message, name or email..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">All Statuses</option>

          {ticketStatuses.map((item) => (
            <option key={item} value={item}>
              {formatStatus(item)}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by user role"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
        >
          <option value="all">All Roles</option>
          <option value="attendee">Attendees</option>
          <option value="exhibitor">Exhibitors</option>
        </select>

        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) =>
            setCategoryFilter(e.target.value)
          }
        >
          <option value="all">All Categories</option>

          {ticketCategories.map((category) => (
            <option
              key={category}
              value={category}
            >
              {formatStatus(category)}
            </option>
          ))}
        </select>

        <button
          type="button"
          className="support-clear-btn"
          onClick={clearFilters}
          disabled={!hasActiveFilters}
        >
          Clear Filters
        </button>
      </div>

      <div className="support-results">
        Showing {filteredTickets.length} of {tickets.length} tickets
      </div>

      {loading ? (
        <p className="support-message">
          Loading support tickets...
        </p>
      ) : filteredTickets.length === 0 ? (
        <p className="support-message">
          {hasActiveFilters
            ? "No support tickets match your search or filters."
            : "No support tickets found."}
        </p>
      ) : (
        <div className="support-table-wrapper">
          <table className="support-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Subject</th>
                <th>Category</th>
                <th>Status</th>
                <th>Date</th>
                <th>Action</th>
              </tr>
            </thead>

            <tbody>
              {filteredTickets.map((ticket) => (
                <tr key={ticket._id}>
                  <td>
                    <strong>
                      {ticket.user?.name || "Unknown"}
                    </strong>

                    <small>
                      {ticket.user?.email || "N/A"}
                    </small>

                    <small className="support-user-role">
                      {formatStatus(ticket.user?.role)}
                    </small>
                  </td>

                  <td>{ticket.subject}</td>

                  <td>
                    {formatStatus(ticket.category)}
                  </td>

                  <td>
                    <span
                      className={`support-status status-${ticket.status}`}
                    >
                      {formatStatus(ticket.status)}
                    </span>
                  </td>

                  <td>
                    {formatDate(ticket.createdAt)}
                  </td>

                  <td>
                    <button
                      type="button"
                      className="support-view-btn"
                      onClick={() => openTicket(ticket)}
                      disabled={saving}
                    >
                      View / Reply
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selectedTicket && (
        <div className="support-modal-overlay">
          <div
            className="support-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="support-modal-title"
          >
            <div className="support-modal-header">
              <h3 id="support-modal-title">
                Ticket Details
              </h3>

              <button
                type="button"
                className="support-close-btn"
                onClick={closeTicket}
                disabled={saving}
                aria-label="Close ticket details"
              >
                ×
              </button>
            </div>

            <div className="support-ticket-details">
              <p>
                <strong>User:</strong>{" "}
                {selectedTicket.user?.name || "Unknown"}
              </p>

              <p>
                <strong>Email:</strong>{" "}
                {selectedTicket.user?.email || "N/A"}
              </p>

              <p>
                <strong>Role:</strong>{" "}
                {formatStatus(selectedTicket.user?.role)}
              </p>

              <p>
                <strong>Subject:</strong>{" "}
                {selectedTicket.subject}
              </p>

              <p>
                <strong>Category:</strong>{" "}
                {formatStatus(selectedTicket.category)}
              </p>

              <p>
                <strong>Current Status:</strong>{" "}
                <span
                  className={`support-status status-${selectedTicket.status}`}
                >
                  {formatStatus(selectedTicket.status)}
                </span>
              </p>

              <p>
                <strong>Submitted:</strong>{" "}
                {formatDate(selectedTicket.createdAt)}
              </p>

              <p>
                <strong>Last Updated:</strong>{" "}
                {formatDate(selectedTicket.updatedAt)}
              </p>

              <div className="support-message-box">
                <strong>Message:</strong>

                <p>{selectedTicket.message}</p>
              </div>

              {selectedTicket.adminReply && (
                <div className="support-message-box">
                  <strong>Previous Admin Reply:</strong>

                  <p>{selectedTicket.adminReply}</p>
                </div>
              )}
            </div>

            <form
              onSubmit={handleUpdate}
              className="support-reply-form"
            >
              {modalError && (
                <div
                  className="support-alert support-error"
                  role="alert"
                >
                  {modalError}
                </div>
              )}

              <label htmlFor="ticket-status">
                Update Status
              </label>

              <select
                id="ticket-status"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                disabled={saving}
              >
                {ticketStatuses.map((item) => (
                  <option key={item} value={item}>
                    {formatStatus(item)}
                  </option>
                ))}
              </select>

              <label htmlFor="admin-reply">
                Admin Reply
              </label>

              <textarea
                id="admin-reply"
                rows="5"
                maxLength={2000}
                placeholder="Write your reply to the user..."
                value={adminReply}
                onChange={(e) =>
                  setAdminReply(e.target.value)
                }
                disabled={saving}
              />

              <small className="support-character-count">
                {adminReply.length} / 2000 characters
              </small>

              <div className="support-modal-actions">
                <button
                  type="button"
                  className="support-cancel-btn"
                  onClick={closeTicket}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="support-save-btn"
                  disabled={saving}
                >
                  {saving ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default SupportTicketManagement;