import { useEffect, useRef, useState } from "react";
import {
  getAllFeedback,
  adminDeleteFeedback,
  getAllExpos,
} from "./services/api";

import "./FeedbackManagement.css";

function getId(value) {
  if (!value) return "";

  if (typeof value === "string") {
    return value;
  }

  return String(value._id || value.id || "");
}

function getAverageRating(items) {
  if (items.length === 0) return 0;

  const total = items.reduce(
    (sum, item) => sum + (Number(item.rating) || 0),
    0
  );

  return Number((total / items.length).toFixed(2));
}

function formatDate(value) {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function RatingStars({ rating }) {
  const value = Math.max(
    0,
    Math.min(5, Number(rating) || 0)
  );

  return (
    <span
      className="admin-feedback-stars"
      role="img"
      aria-label={`${value} out of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <span
          key={star}
          className={
            star <= value
              ? "admin-feedback-star-filled"
              : "admin-feedback-star-empty"
          }
          aria-hidden="true"
        >
          ★
        </span>
      ))}
    </span>
  );
}

function FeedbackManagement({ onStatsChange }) {
  const [feedback, setFeedback] = useState([]);
  const [expos, setExpos] = useState([]);

  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState("");
  const [refreshVersion, setRefreshVersion] = useState(0);

  const [error, setError] = useState("");
  const [expoError, setExpoError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [expoFilter, setExpoFilter] = useState("all");
  const [ratingFilter, setRatingFilter] = useState("all");

  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const token = localStorage.getItem("token");

    let active = true;

    const isCurrentRequest = () =>
      active &&
      !controller.signal.aborted &&
      localStorage.getItem("token") === token;

    const loadFeedback = async () => {
      setLoading(true);
      setError("");
      setExpoError("");

      try {
        const [feedbackResult, expoResult] =
          await Promise.allSettled([
            getAllFeedback("", {
              signal: controller.signal,
            }),
            getAllExpos(),
          ]);

        if (!isCurrentRequest()) return;

        if (feedbackResult.status === "fulfilled") {
          const data = feedbackResult.value;

          const list = Array.isArray(data)
            ? data
            : data.feedback || data.data?.feedback || [];

          setFeedback(list);

          onStatsChange?.({
            total: list.length,
            averageRating: getAverageRating(list),
          });
        } else {
          setError(
            feedbackResult.reason?.message ||
              "Unable to load feedback."
          );
        }

        if (expoResult.status === "fulfilled") {
          const data = expoResult.value;

          const list = Array.isArray(data)
            ? data
            : data.expos || data.data?.expos || [];

          setExpos(list);
        } else {
          setExpoError(
            "Unable to load all expos. You can still filter using expos found in submitted feedback."
          );
        }
      } catch (err) {
        if (isCurrentRequest()) {
          setError(
            err.message || "Unable to load feedback."
          );
        }
      } finally {
        if (isCurrentRequest()) {
          setLoading(false);
        }
      }
    };

    loadFeedback();

    return () => {
      active = false;
      controller.abort();
    };
  }, [refreshVersion, onStatsChange]);

  const handleRefresh = () => {
    setSuccess("");
    setRefreshVersion((previous) => previous + 1);
  };

  const handleDelete = async (item) => {
    const id = getId(item);

    if (!id || loading || deletingId) return;

    const attendeeName =
      item.attendee?.name || "this attendee";

    const expoTitle =
      item.expo?.title || "this Expo";

    const confirmed = window.confirm(
      `Are you sure you want to delete ${attendeeName}'s feedback for ${expoTitle}? This action cannot be undone.`
    );

    if (!confirmed) return;

    const token = localStorage.getItem("token");

    setDeletingId(id);
    setError("");
    setSuccess("");

    const isCurrentRequest = () =>
      mountedRef.current &&
      localStorage.getItem("token") === token;

    try {
      const result = await adminDeleteFeedback(id);

      if (!isCurrentRequest()) return;

      const remaining = feedback.filter(
        (entry) => getId(entry) !== id
      );

      setFeedback(remaining);

      onStatsChange?.({
        total: remaining.length,
        averageRating: getAverageRating(remaining),
      });

      setSuccess(
        result.message ||
          "Feedback deleted successfully by Admin"
      );

      setRefreshVersion((previous) => previous + 1);
    } catch (err) {
      if (isCurrentRequest()) {
        setError(
          err.message || "Unable to delete feedback."
        );
      }
    } finally {
      if (isCurrentRequest()) {
        setDeletingId("");
      }
    }
  };

  const expoOptionsMap = new Map();

  expos.forEach((expo) => {
    const id = getId(expo);

    if (id) {
      expoOptionsMap.set(id, {
        id,
        title: expo.title || "Untitled Expo",
      });
    }
  });

  feedback.forEach((item) => {
    const id = getId(item.expo);

    if (id && !expoOptionsMap.has(id)) {
      expoOptionsMap.set(id, {
        id,
        title: item.expo?.title || "Expo",
      });
    }
  });

  const expoOptions = Array.from(
    expoOptionsMap.values()
  ).sort((first, second) =>
    first.title.localeCompare(second.title)
  );

  const selectedExpoAvailable =
    expoFilter === "all" ||
    expoOptionsMap.has(expoFilter);

  const expoFeedback = feedback.filter(
    (item) =>
      expoFilter === "all" ||
      getId(item.expo) === expoFilter
  );

  const averageRating =
    getAverageRating(expoFeedback);

  const ratingDistribution = [5, 4, 3, 2, 1].map(
    (rating) => {
      const count = expoFeedback.filter(
        (item) => Number(item.rating) === rating
      ).length;

      const percentage = expoFeedback.length
        ? (count / expoFeedback.length) * 100
        : 0;

      return {
        rating,
        count,
        percentage,
      };
    }
  );

  const positiveFeedback = expoFeedback.filter(
    (item) => Number(item.rating) >= 4
  ).length;

  const positivePercentage = expoFeedback.length
    ? (positiveFeedback / expoFeedback.length) * 100
    : 0;

  const filteredFeedback = expoFeedback.filter(
    (item) => {
      const query = search.trim().toLowerCase();

      const searchableText = [
        item.attendee?.name,
        item.attendee?.email,
        item.expo?.title,
        item.expo?.venue,
        item.comment,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      const matchesSearch =
        !query || searchableText.includes(query);

      const matchesRating =
        ratingFilter === "all" ||
        Number(item.rating) === Number(ratingFilter);

      return matchesSearch && matchesRating;
    }
  );

  const clearFilters = () => {
    setSearch("");
    setExpoFilter("all");
    setRatingFilter("all");
  };

  return (
    <div className="admin-feedback">
      <div className="admin-feedback-heading">
        <div>
          <h2>Feedback & Ratings</h2>
          <p>
            Review attendee feedback, monitor event
            ratings and manage submitted reviews.
          </p>
        </div>

        <button
          type="button"
          className="admin-feedback-primary-button"
          onClick={handleRefresh}
          disabled={loading || Boolean(deletingId)}
        >
          {loading ? "Refreshing..." : "Refresh Feedback"}
        </button>
      </div>

      {error && (
        <div
          className="admin-feedback-alert admin-feedback-error"
          role="alert"
        >
          {error}
        </div>
      )}

      {expoError && (
        <div
          className="admin-feedback-alert admin-feedback-warning"
          role="status"
        >
          {expoError}
        </div>
      )}

      {success && (
        <div
          className="admin-feedback-alert admin-feedback-success"
          role="status"
        >
          {success}
        </div>
      )}

      {loading && feedback.length === 0 ? (
        <div className="admin-feedback-empty">
          Loading feedback...
        </div>
      ) : (
        <>
          <div className="admin-feedback-filter-card">
            <div className="admin-feedback-filter-grid">
              <div className="admin-feedback-field">
                <label htmlFor="admin-feedback-search">
                  Search Feedback
                </label>

                <input
                  id="admin-feedback-search"
                  type="search"
                  placeholder="Search attendee, expo or comment..."
                  value={search}
                  onChange={(e) =>
                    setSearch(e.target.value)
                  }
                />
              </div>

              <div className="admin-feedback-field">
                <label htmlFor="admin-feedback-expo">
                  Filter by Expo
                </label>

                <select
                  id="admin-feedback-expo"
                  value={expoFilter}
                  onChange={(e) =>
                    setExpoFilter(e.target.value)
                  }
                >
                  <option value="all">
                    All Expos
                  </option>

                  {!selectedExpoAvailable && (
                    <option value={expoFilter}>
                      Previously Selected Expo
                    </option>
                  )}

                  {expoOptions.map((expo) => (
                    <option
                      value={expo.id}
                      key={expo.id}
                    >
                      {expo.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="admin-feedback-field">
                <label htmlFor="admin-feedback-rating">
                  Filter by Rating
                </label>

                <select
                  id="admin-feedback-rating"
                  value={ratingFilter}
                  onChange={(e) =>
                    setRatingFilter(e.target.value)
                  }
                >
                  <option value="all">
                    All Ratings
                  </option>
                  <option value="5">5 Stars</option>
                  <option value="4">4 Stars</option>
                  <option value="3">3 Stars</option>
                  <option value="2">2 Stars</option>
                  <option value="1">1 Star</option>
                </select>
              </div>
            </div>

            <div className="admin-feedback-filter-actions">
              <span>
                Showing {filteredFeedback.length} of{" "}
                {expoFeedback.length} feedback entries
              </span>

              <button
                type="button"
                className="admin-feedback-secondary-button"
                onClick={clearFilters}
              >
                Clear Filters
              </button>
            </div>
          </div>

          <div className="admin-feedback-stat-grid">
            <div className="admin-feedback-stat-card">
              <span>Total Feedback</span>
              <strong>{feedback.length}</strong>
              <small>Across all expos</small>
            </div>

            <div className="admin-feedback-stat-card">
              <span>Selected Expo Feedback</span>
              <strong>{expoFeedback.length}</strong>
              <small>
                {expoFilter === "all"
                  ? "All expos selected"
                  : "Selected Expo"}
              </small>
            </div>

            <div className="admin-feedback-stat-card">
              <span>Average Rating</span>

              <strong>
                {averageRating.toFixed(2)}
                <small> / 5</small>
              </strong>

              <RatingStars
                rating={Math.round(averageRating)}
              />
            </div>

            <div className="admin-feedback-stat-card">
              <span>Positive Feedback</span>

              <strong>
                {positivePercentage.toFixed(1)}%
              </strong>

              <small>
                {positiveFeedback} reviews with 4 or
                5 stars
              </small>
            </div>
          </div>

          <div className="admin-feedback-distribution">
            <div className="admin-feedback-section-heading">
              <div>
                <h3>Rating Breakdown</h3>
                <p>
                  Ratings for{" "}
                  {expoFilter === "all"
                    ? "all expos"
                    : "the selected Expo"}
                  .
                </p>
              </div>
            </div>

            {ratingDistribution.map((item) => (
              <div
                className="admin-feedback-rating-row"
                key={item.rating}
              >
                <span className="admin-feedback-rating-label">
                  {item.rating} ★
                </span>

                <div
                  className="admin-feedback-rating-track"
                  role="progressbar"
                  aria-label={`${item.rating} star reviews`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(
                    item.percentage
                  )}
                >
                  <div
                    className="admin-feedback-rating-bar"
                    style={{
                      width: `${item.percentage}%`,
                    }}
                  />
                </div>

                <strong className="admin-feedback-rating-count">
                  {item.count}
                </strong>

                <span className="admin-feedback-rating-percentage">
                  {item.percentage.toFixed(1)}%
                </span>
              </div>
            ))}
          </div>

          <div className="admin-feedback-section-heading">
            <div>
              <h3>Submitted Feedback</h3>
              <p>
                View attendee information, ratings and
                comments.
              </p>
            </div>

            <span className="admin-feedback-count">
              {filteredFeedback.length}{" "}
              {filteredFeedback.length === 1
                ? "Review"
                : "Reviews"}
            </span>
          </div>

          {filteredFeedback.length === 0 ? (
            <div className="admin-feedback-empty">
              <h3>
                {feedback.length === 0
                  ? "No Feedback Available"
                  : "No Matching Feedback"}
              </h3>

              <p>
                {feedback.length === 0
                  ? "Submitted attendee feedback will appear here."
                  : "Try changing the search or selected filters."}
              </p>

              {feedback.length > 0 && (
                <button
                  type="button"
                  className="admin-feedback-secondary-button"
                  onClick={clearFilters}
                >
                  Clear Filters
                </button>
              )}
            </div>
          ) : (
            <div className="admin-feedback-list">
              {filteredFeedback.map((item) => {
                const id = getId(item);

                const attendeeName =
                  item.attendee?.name ||
                  "Unknown Attendee";

                return (
                  <article
                    className="admin-feedback-review-card"
                    key={id}
                  >
                    <div className="admin-feedback-review-top">
                      <div className="admin-feedback-attendee">
                        <div className="admin-feedback-avatar">
                          {attendeeName
                            .charAt(0)
                            .toUpperCase()}
                        </div>

                        <div>
                          <h3>{attendeeName}</h3>

                          <p>
                            {item.attendee?.email ||
                              "Email unavailable"}
                          </p>
                        </div>
                      </div>

                      <div className="admin-feedback-review-rating">
                        <RatingStars
                          rating={item.rating}
                        />

                        <strong>
                          {item.rating} / 5
                        </strong>
                      </div>
                    </div>

                    <div className="admin-feedback-details">
                      <div>
                        <span>Expo</span>

                        <strong>
                          {item.expo?.title ||
                            "Expo information unavailable"}
                        </strong>
                      </div>

                      <div>
                        <span>Venue</span>

                        <strong>
                          {item.expo?.venue ||
                            "Not available"}
                        </strong>
                      </div>

                      <div>
                        <span>Submitted On</span>

                        <strong>
                          {formatDate(item.createdAt)}
                        </strong>
                      </div>
                    </div>

                    <div className="admin-feedback-comment">
                      <h4>Attendee Comment</h4>

                      <p>
                        {item.comment ||
                          "No comment provided."}
                      </p>
                    </div>

                    <div className="admin-feedback-review-footer">
                      <button
                        type="button"
                        className="admin-feedback-delete-button"
                        onClick={() =>
                          handleDelete(item)
                        }
                        disabled={
                          loading ||
                          Boolean(deletingId) ||
                          !id
                        }
                      >
                        {deletingId === id
                          ? "Deleting..."
                          : "Delete Feedback"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default FeedbackManagement;