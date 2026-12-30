import { useCallback, useEffect, useRef, useState } from "react";
import {
  getAllExpos,
  getAllLocations,
  createLocation,
  updateLocation,
  deleteLocation,
} from "./services/api";

import "./LocationManagement.css";

const locationTypes = [
  { value: "exhibition-hall", label: "Exhibition Hall" },
  { value: "conference-room", label: "Conference Room" },
  { value: "meeting-room", label: "Meeting Room" },
  { value: "workshop-area", label: "Workshop Area" },
  { value: "food-court", label: "Food Court" },
  { value: "entrance", label: "Entrance" },
  { value: "exit", label: "Exit" },
  { value: "parking", label: "Parking" },
  { value: "restroom", label: "Restroom" },
  { value: "information-desk", label: "Information Desk" },
  { value: "first-aid", label: "First Aid" },
  { value: "other", label: "Other" },
];

const emptyForm = {
  expo: "",
  name: "",
  description: "",
  building: "",
  floor: "",
  capacity: "",
  type: "exhibition-hall",
};

const getId = (value) => {
  if (!value) return "";

  if (typeof value === "string") {
    return value;
  }

  return String(value._id || value.id || "");
};

const getList = (data, key) => {
  if (Array.isArray(data)) return data;

  if (Array.isArray(data?.[key])) {
    return data[key];
  }

  if (Array.isArray(data?.data?.[key])) {
    return data.data[key];
  }

  return [];
};

const getTypeLabel = (type) => {
  const value = type || "other";

  return (
    locationTypes.find((item) => item.value === value)?.label ||
    String(value).replace(/-/g, " ")
  );
};

function LocationManagement() {
  const [locations, setLocations] = useState([]);
  const [expos, setExpos] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState("");

  const [loading, setLoading] = useState(true);
  const [locationsLoaded, setLocationsLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState("");

  const [search, setSearch] = useState("");
  const [expoFilter, setExpoFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const requestRef = useRef(null);
  const actionLock = useRef(false);
  const mountedRef = useRef(false);
  const formRef = useRef(null);

  const busy = saving || Boolean(deletingId);

  const requestData = useCallback(async () => {
    requestRef.current?.abort();

    const controller = new AbortController();

    requestRef.current = controller;

    try {
      const [locationResult, expoResult] =
        await Promise.allSettled([
          getAllLocations({
            signal: controller.signal,
          }),
          getAllExpos(),
        ]);

      if (controller.signal.aborted) return;

      const errors = [];

      if (locationResult.status === "fulfilled") {
        setLocations(
          getList(locationResult.value, "locations")
        );

        setLocationsLoaded(true);
      } else {
        errors.push(
          locationResult.reason?.message ||
            "Unable to load locations."
        );
      }

      if (expoResult.status === "fulfilled") {
        setExpos(
          getList(expoResult.value, "expos")
        );
      } else {
        errors.push(
          expoResult.reason?.message ||
            "Unable to load expos."
        );
      }

      setError(errors.join(" "));
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(
          err.message || "Unable to load location management."
        );
      }
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    await requestData();
  }, [requestData]);

  useEffect(() => {
    mountedRef.current = true;

    requestRef.current?.abort();

    const controller = new AbortController();

    requestRef.current = controller;

    Promise.allSettled([
      getAllLocations({
        signal: controller.signal,
      }),
      getAllExpos(),
    ])
      .then(([locationResult, expoResult]) => {
        if (controller.signal.aborted) return;

        const errors = [];

        if (locationResult.status === "fulfilled") {
          setLocations(
            getList(locationResult.value, "locations")
          );

          setLocationsLoaded(true);
        } else {
          errors.push(
            locationResult.reason?.message ||
              "Unable to load locations."
          );
        }

        if (expoResult.status === "fulfilled") {
          setExpos(
            getList(expoResult.value, "expos")
          );
        } else {
          errors.push(
            expoResult.reason?.message ||
              "Unable to load expos."
          );
        }

        setError(errors.join(" "));
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(
            err.message || "Unable to load location management."
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => {
      mountedRef.current = false;
      requestRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (showForm) {
      formRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }, [showForm, editingId]);

  const expoMap = new Map();

  expos.forEach((expo) => {
    const id = getId(expo);

    if (id) {
      expoMap.set(id, expo);
    }
  });

  locations.forEach((location) => {
    const expoId = getId(location.expo);

    if (expoId && !expoMap.has(expoId)) {
      expoMap.set(
        expoId,
        typeof location.expo === "object"
          ? location.expo
          : {
              _id: expoId,
              title: "Expo information unavailable",
            }
      );
    }
  });

  const expoOptions = Array.from(expoMap.values());

  const getLocationExpo = (location) => {
    const expoId = getId(location.expo);

    return (
      expoMap.get(expoId) ||
      (
        typeof location.expo === "object"
          ? location.expo
          : null
      )
    );
  };

  const totalLocations = locations.length;

  const totalExhibitionHalls = locations.filter(
    (location) => location.type === "exhibition-hall"
  ).length;

  const totalWorkshopAreas = locations.filter(
    (location) => location.type === "workshop-area"
  ).length;

  const totalOtherFacilities =
    totalLocations -
    totalExhibitionHalls -
    totalWorkshopAreas;

  const filteredLocations = locations.filter((location) => {
    const expo = getLocationExpo(location);
    const expoId = getId(location.expo);
    const type = location.type || "other";

    const matchesExpo =
      expoFilter === "all" ||
      (
        expoFilter === "missing"
          ? !expoId
          : expoId === expoFilter
      );

    const matchesType =
      typeFilter === "all" ||
      type === typeFilter;

    const searchText = [
      location.name,
      location.description,
      location.building,
      location.floor,
      location.capacity,
      getTypeLabel(type),
      expo?.title,
      expo?.venue,
    ]
      .filter((value) => value !== null && value !== undefined)
      .join(" ")
      .toLowerCase();

    const matchesSearch =
      searchText.includes(search.trim().toLowerCase());

    return matchesExpo && matchesType && matchesSearch;
  });

  const handleFormChange = (e) => {
    const { name, value } = e.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId("");
    setShowForm(false);
  };

  const handleAddLocation = () => {
    if (busy || loading) return;

    const selectedExpo = expos.find(
      (expo) => getId(expo) === expoFilter
    );

    setForm({
      ...emptyForm,
      expo: selectedExpo ? getId(selectedExpo) : "",
    });

    setEditingId("");
    setShowForm(true);
    setError("");
    setSuccess("");
  };

  const handleEditLocation = (location) => {
    if (busy || loading) return;

    setForm({
      expo: getId(location.expo),
      name: location.name || "",
      description: location.description || "",
      building: location.building || "",
      floor: location.floor || "",
      capacity: String(location.capacity ?? ""),
      type: location.type || "other",
    });

    setEditingId(getId(location));
    setShowForm(true);
    setError("");
    setSuccess("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (
      actionLock.current ||
      loading
    ) {
      return;
    }

    const capacity = Number(form.capacity);

    if (
      (!editingId && !form.expo) ||
      !form.name.trim() ||
      !form.building.trim() ||
      !form.floor.trim()
    ) {
      setError("Please provide all required fields.");
      return;
    }

    if (
      !form.capacity.trim() ||
      !Number.isFinite(capacity) ||
      capacity < 1
    ) {
      setError(
        "Capacity must be greater than or equal to 1."
      );
      return;
    }

    if (
      !locationTypes.some(
        (type) => type.value === form.type
      )
    ) {
      setError("Please select a valid location type.");
      return;
    }

    const locationData = {
      name: form.name.trim(),
      description: form.description.trim(),
      building: form.building.trim(),
      floor: form.floor.trim(),
      capacity,
      type: form.type,
    };

    actionLock.current = true;

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const result = editingId
        ? await updateLocation(editingId, locationData)
        : await createLocation({
            ...locationData,
            expo: form.expo,
          });

      if (!mountedRef.current) return;

      if (result?.location) {
        const savedLocation = result.location;

        if (editingId) {
          setLocations((previous) =>
            previous.map((location) =>
              getId(location) === editingId
                ? {
                    ...location,
                    ...savedLocation,
                    expo: location.expo,
                  }
                : location
            )
          );
        } else {
          const selectedExpo = expos.find(
            (expo) => getId(expo) === form.expo
          );

          setLocations((previous) => [
            {
              ...savedLocation,
              expo:
                selectedExpo ||
                savedLocation.expo,
            },
            ...previous.filter(
              (location) =>
                getId(location) !== getId(savedLocation)
            ),
          ]);

          setSearch("");
          setExpoFilter("all");
          setTypeFilter("all");
        }
      } else {
        await loadData();
      }

      if (!mountedRef.current) return;

      setSuccess(
        result?.message ||
          (
            editingId
              ? "Location updated successfully."
              : "Location created successfully."
          )
      );

      resetForm();
    } catch (err) {
      if (mountedRef.current) {
        setError(
          err.message || "Unable to save location."
        );
      }
    } finally {
      actionLock.current = false;

      if (mountedRef.current) {
        setSaving(false);
      }
    }
  };

  const handleDeleteLocation = async (location) => {
    if (
      actionLock.current ||
      loading
    ) {
      return;
    }

    const id = getId(location);

    if (!id) {
      setError("Location ID is missing.");
      return;
    }

    const confirmed = window.confirm(
      `Are you sure you want to delete "${location.name}"?`
    );

    if (!confirmed) return;

    actionLock.current = true;

    setDeletingId(id);
    setError("");
    setSuccess("");

    try {
      const result = await deleteLocation(id);

      if (!mountedRef.current) return;

      setLocations((previous) =>
        previous.filter(
          (item) => getId(item) !== id
        )
      );

      if (editingId === id) {
        resetForm();
      }

      setSuccess(
        result?.message ||
          "Location deleted successfully."
      );
    } catch (err) {
      if (mountedRef.current) {
        setError(
          err.message || "Unable to delete location."
        );
      }
    } finally {
      actionLock.current = false;

      if (mountedRef.current) {
        setDeletingId("");
      }
    }
  };

  const handleRefresh = () => {
    if (busy || loading) return;

    setSuccess("");
    loadData();
  };

  const handleClearFilters = () => {
    setSearch("");
    setExpoFilter("all");
    setTypeFilter("all");
  };

  const summaryCards = [
    {
      title: "Total Locations",
      value: totalLocations,
    },
    {
      title: "Exhibition Halls",
      value: totalExhibitionHalls,
    },
    {
      title: "Workshop Areas",
      value: totalWorkshopAreas,
    },
    {
      title: "Other Facilities",
      value: totalOtherFacilities,
    },
  ];

  return (
    <div className="location-management">
      <div className="location-heading">
        <div>
          <h2>Location & Venue Management</h2>
          <p>
            Manage exhibition halls, workshop areas,
            entrances and other Expo facilities.
          </p>
        </div>

        <div className="location-heading-actions">
          <button
            type="button"
            className="location-secondary-button"
            onClick={handleRefresh}
            disabled={loading || busy}
          >
            {loading ? "Refreshing..." : "Refresh"}
          </button>

          <button
            type="button"
            className="location-primary-button"
            onClick={handleAddLocation}
            disabled={
              loading ||
              busy ||
              !locationsLoaded ||
              expos.length === 0
            }
          >
            + Add New Location
          </button>
        </div>
      </div>

      {error && (
        <div
          className="location-alert location-error"
          role="alert"
        >
          {error}
        </div>
      )}

      {success && (
        <div
          className="location-alert location-success"
          role="status"
        >
          {success}
        </div>
      )}

      <div className="location-stats-grid">
        {summaryCards.map((card) => (
          <div
            className="location-stat-card"
            key={card.title}
          >
            <span>{card.title}</span>

            <strong>
              {locationsLoaded ? card.value : "—"}
            </strong>
          </div>
        ))}
      </div>

      {showForm && (
        <section
          className="location-form-card"
          ref={formRef}
        >
          <div className="location-form-heading">
            <div>
              <h3>
                {editingId
                  ? "Edit Location"
                  : "Add New Location"}
              </h3>

              <p>
                {editingId
                  ? "Update the details of this location."
                  : "Enter the details of the new Expo location."}
              </p>
            </div>

            <button
              type="button"
              className="location-close-button"
              aria-label="Close location form"
              disabled={busy}
              onClick={resetForm}
            >
              ×
            </button>
          </div>

          <form onSubmit={handleSubmit}>
            <fieldset
              className="location-form-grid"
              disabled={busy || loading}
            >
              <div className="location-field">
                <label htmlFor="location-expo">
                  Expo *
                </label>

                <select
                  id="location-expo"
                  name="expo"
                  value={form.expo}
                  onChange={handleFormChange}
                  disabled={Boolean(editingId)}
                  required={!editingId}
                >
                  <option value="">
                    {editingId
                      ? "Expo information unavailable"
                      : "Select Expo"}
                  </option>

                  {(
                    editingId ? expoOptions : expos
                  ).map((expo) => (
                    <option
                      key={getId(expo)}
                      value={getId(expo)}
                    >
                      {expo.title}
                    </option>
                  ))}
                </select>

                {editingId && (
                  <small className="location-field-hint">
                    The Expo cannot be changed after creation.
                  </small>
                )}
              </div>

              <div className="location-field">
                <label htmlFor="location-name">
                  Location Name *
                </label>

                <input
                  id="location-name"
                  name="name"
                  type="text"
                  value={form.name}
                  onChange={handleFormChange}
                  placeholder="Main Exhibition Hall"
                  required
                />
              </div>

              <div className="location-field">
                <label htmlFor="location-building">
                  Building / Hall *
                </label>

                <input
                  id="location-building"
                  name="building"
                  type="text"
                  value={form.building}
                  onChange={handleFormChange}
                  placeholder="Hall 1"
                  required
                />
              </div>

              <div className="location-field">
                <label htmlFor="location-floor">
                  Floor *
                </label>

                <input
                  id="location-floor"
                  name="floor"
                  type="text"
                  value={form.floor}
                  onChange={handleFormChange}
                  placeholder="Ground Floor"
                  required
                />
              </div>

              <div className="location-field">
                <label htmlFor="location-capacity">
                  Capacity *
                </label>

                <input
                  id="location-capacity"
                  name="capacity"
                  type="number"
                  min="1"
                  step="any"
                  value={form.capacity}
                  onChange={handleFormChange}
                  placeholder="500"
                  required
                />
              </div>

              <div className="location-field">
                <label htmlFor="location-type">
                  Location Type *
                </label>

                <select
                  id="location-type"
                  name="type"
                  value={form.type}
                  onChange={handleFormChange}
                  required
                >
                  {locationTypes.map((type) => (
                    <option
                      key={type.value}
                      value={type.value}
                    >
                      {type.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="location-field location-full-width">
                <label htmlFor="location-description">
                  Description
                </label>

                <textarea
                  id="location-description"
                  name="description"
                  value={form.description}
                  onChange={handleFormChange}
                  placeholder="Enter location details..."
                  rows="4"
                />
              </div>
            </fieldset>

            <div className="location-form-actions">
              <button
                type="button"
                className="location-secondary-button"
                onClick={resetForm}
                disabled={busy}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="location-primary-button"
                disabled={busy || loading}
              >
                {saving
                  ? "Saving..."
                  : editingId
                    ? "Update Location"
                    : "Create Location"}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="location-table-card">
        <div className="location-table-heading">
          <div>
            <h3>All Locations</h3>

            <p>
              {filteredLocations.length} of{" "}
              {totalLocations} location(s) showing.
            </p>
          </div>
        </div>

        <div className="location-toolbar">
          <div className="location-field">
            <label htmlFor="location-search">
              Search Location
            </label>

            <input
              id="location-search"
              type="search"
              placeholder="Search name, building or floor..."
              value={search}
              maxLength={200}
              onChange={(e) =>
                setSearch(e.target.value)
              }
            />
          </div>

          <div className="location-field">
            <label htmlFor="location-expo-filter">
              Filter by Expo
            </label>

            <select
              id="location-expo-filter"
              value={expoFilter}
              onChange={(e) =>
                setExpoFilter(e.target.value)
              }
            >
              <option value="all">All Expos</option>

              {expoOptions.map((expo) => (
                <option
                  key={getId(expo)}
                  value={getId(expo)}
                >
                  {expo.title}
                </option>
              ))}

              {locations.some(
                (location) => !getId(location.expo)
              ) && (
                <option value="missing">
                  Expo unavailable
                </option>
              )}
            </select>
          </div>

          <div className="location-field">
            <label htmlFor="location-type-filter">
              Filter by Type
            </label>

            <select
              id="location-type-filter"
              value={typeFilter}
              onChange={(e) =>
                setTypeFilter(e.target.value)
              }
            >
              <option value="all">
                All Location Types
              </option>

              {locationTypes.map((type) => (
                <option
                  key={type.value}
                  value={type.value}
                >
                  {type.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            className="location-secondary-button location-clear-button"
            onClick={handleClearFilters}
          >
            Clear Filters
          </button>
        </div>

        {loading ? (
          <div className="location-empty">
            Loading locations...
          </div>
        ) : !locationsLoaded ? (
          <div className="location-empty">
            Unable to load locations. Please refresh.
          </div>
        ) : filteredLocations.length === 0 ? (
          <div className="location-empty">
            {locations.length === 0
              ? "No locations have been created yet."
              : "No locations match your search or filters."}
          </div>
        ) : (
          <div className="location-table-wrapper">
            <table className="location-table">
              <thead>
                <tr>
                  <th>Location Name</th>
                  <th>Expo / Venue</th>
                  <th>Building</th>
                  <th>Floor</th>
                  <th>Capacity</th>
                  <th>Type</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredLocations.map((location) => {
                  const id = getId(location);
                  const expo = getLocationExpo(location);

                  return (
                    <tr key={id}>
                      <td>
                        <strong>
                          {location.name || "Unnamed Location"}
                        </strong>

                        {location.description && (
                          <p className="location-description">
                            {location.description}
                          </p>
                        )}
                      </td>

                      <td>
                        <strong>
                          {expo?.title ||
                            "Expo information unavailable"}
                        </strong>

                        <span className="location-venue">
                          {expo?.venue ||
                            "Venue not available"}
                        </span>
                      </td>

                      <td>
                        {location.building || "Not available"}
                      </td>

                      <td>
                        {location.floor || "Not available"}
                      </td>

                      <td>
                        {typeof location.capacity === "number"
                          ? location.capacity.toLocaleString()
                          : "Not available"}
                      </td>

                      <td>
                        <span
                          className={`location-type-badge location-type-${
                            location.type || "other"
                          }`}
                        >
                          {getTypeLabel(location.type)}
                        </span>
                      </td>

                      <td>
                        <div className="location-row-actions">
                          <button
                            type="button"
                            className="location-edit-button"
                            onClick={() =>
                              handleEditLocation(location)
                            }
                            disabled={busy || loading}
                          >
                            Edit
                          </button>

                          <button
                            type="button"
                            className="location-delete-button"
                            onClick={() =>
                              handleDeleteLocation(location)
                            }
                            disabled={busy || loading}
                          >
                            {deletingId === id
                              ? "Deleting..."
                              : "Delete"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export default LocationManagement;