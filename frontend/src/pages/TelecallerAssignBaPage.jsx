import {
    useCallback,
    useEffect,
    useState
} from "react";

import api from "../services/api";

import "../css/telecallerAssignBa.css";


// =====================================================
// DATE HELPERS
// =====================================================

const getIndiaToday = () => {
    const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(new Date());

    const values = Object.fromEntries(
        parts.map(({ type, value }) => [type, value])
    );

    return `${values.year}-${values.month}-${values.day}`;
};


const getTomorrow = () => {
    const today = getIndiaToday();

    const date = new Date(
        `${today}T00:00:00Z`
    );

    date.setUTCDate(
        date.getUTCDate() + 1
    );

    return date.toISOString().slice(0, 10);
};


const formatDate = (value) => {
    if (!value) return "-";

    const parts = String(value)
        .slice(0, 10)
        .split("-");

    if (parts.length !== 3) return value;

    return `${parts[2]}/${parts[1]}/${parts[0]}`;
};


const formatTime = (value) => {
    if (!value) return "-";

    const [hourValue, minute] = value.split(":");

    let hour = Number(hourValue);

    if (Number.isNaN(hour)) return value;

    const period = hour >= 12 ? "PM" : "AM";

    hour = hour % 12 || 12;

    return `${hour}:${minute || "00"} ${period}`;
};


const getMapLink = (value) => {
    if (!value) return "";

    try {
        const link = String(value).trim();

        const url = new URL(
            /^https?:\/\//i.test(link)
                ? link
                : `https://${link}`
        );

        return ["https:", "http:"].includes(url.protocol)
            ? url.href
            : "";
    } catch {
        return "";
    }
};


// =====================================================
// TELECALLER BA ASSIGNMENT PAGE
// =====================================================

const TelecallerAssignBaPage = () => {

    const [appointments, setAppointments] =
        useState([]);

    const [baUsers, setBaUsers] =
        useState([]);

    const [baSelections, setBaSelections] =
        useState({});

    const [loading, setLoading] =
        useState(true);

    const [assigningId, setAssigningId] =
        useState("");

    const [message, setMessage] =
        useState("");

    const [messageType, setMessageType] =
        useState("");

    const [searchTerm, setSearchTerm] =
        useState("");

    const [assignmentFilter, setAssignmentFilter] =
        useState("all");

    const [dateFilter, setDateFilter] =
        useState("all");

    const [selectedDate, setSelectedDate] =
        useState(getIndiaToday);

    const [selectedMonth, setSelectedMonth] =
        useState(
            () => getIndiaToday().slice(0, 7)
        );


    // =================================================
    // FETCH APPOINTMENTS AND ACTIVE BAS
    // =================================================

    const fetchAppointments = useCallback(
        async () => {
            try {
                setLoading(true);

                const { data } = await api.get(
                    "/presentation-details/telecaller-appointments/my-assignments"
                );

                const records =
                    Array.isArray(data.appointments)
                        ? data.appointments
                        : [];

                const users =
                    Array.isArray(data.baUsers)
                        ? data.baUsers
                        : [];

                setAppointments(records);

                setBaUsers(users);

                const selections = {};

                records.forEach((item) => {
                    selections[item._id] =
                        item.assignedBaId?._id ||
                        (
                            typeof item.assignedBaId === "string"
                                ? item.assignedBaId
                                : ""
                        );
                });

                setBaSelections(selections);

                return true;

            } catch (error) {

                setAppointments([]);

                setBaUsers([]);

                setMessageType("error");

                setMessage(
                    error.response?.data?.message ||
                    "Unable to load appointments"
                );

                return false;

            } finally {
                setLoading(false);
            }
        },
        []
    );


    useEffect(() => {
        fetchAppointments();
    }, [fetchAppointments]);


    // =================================================
    // BA SELECTION
    // =================================================

    const handleBaChange = (
        appointmentId,
        baId
    ) => {
        setBaSelections((previous) => ({
            ...previous,
            [appointmentId]: baId
        }));
    };


    // =================================================
    // ASSIGN OR REASSIGN BA
    // =================================================

    const handleAssignBa = async (appointment) => {

        if (assigningId) return;

        const assignedBaId =
            baSelections[appointment._id];

        if (!assignedBaId) {
            setMessageType("error");

            setMessage(
                "Please select a BA before assigning."
            );

            window.scrollTo({
                top: 0,
                behavior: "smooth"
            });

            return;
        }

        const selectedBa = baUsers.find(
            (ba) => ba._id === assignedBaId
        );

        if (!selectedBa) {
            setMessageType("error");

            setMessage(
                "Please select an active BA."
            );

            return;
        }

        const isAssigned =
            appointment.assignmentStatus === "ASSIGNED";

        const action =
            isAssigned ? "Reassign" : "Assign";

        const confirmed = window.confirm(
            `${action} ${appointment.businessName} to ${selectedBa.name}?`
        );

        if (!confirmed) return;

        try {
            setAssigningId(appointment._id);

            setMessage("");

            const { data } = await api.put(
                `/presentation-details/telecaller-appointments/${appointment._id}/my-assign-ba`,
                {
                    assignedBaId,
                    expectedUpdatedAt:
                        appointment.updatedAt ?? null
                }
            );

            const refreshed =
                await fetchAppointments();

            if (refreshed) {
                setMessageType("success");

                setMessage(
                    data.message ||
                    "BA assigned successfully"
                );
            } else {
                setMessageType("error");

                setMessage(
                    "BA assigned successfully, but the list could not refresh. Please refresh the page."
                );
            }

        } catch (error) {

            if (error.response?.status === 409) {
                await fetchAppointments();
            }

            setMessageType("error");

            setMessage(
                error.response?.data?.message ||
                "Unable to confirm assignment. Refresh before retrying."
            );

        } finally {

            setAssigningId("");

            window.scrollTo({
                top: 0,
                behavior: "smooth"
            });
        }
    };


    // =================================================
    // SEARCH AND FILTERS
    // =================================================

    const today = getIndiaToday();

    const tomorrow = getTomorrow();

    const displayedAppointments =
        appointments.filter((item) => {

            const search =
                searchTerm.trim().toLowerCase();

            const businessName =
                String(item.businessName || "")
                    .toLowerCase();

            const contact =
                String(item.contact || "");

            const searchDigits =
                search.replace(/\D/g, "");

            const contactDigits =
                contact.replace(/\D/g, "");

            const appointmentDate =
                String(item.appointmentDate || "")
                    .slice(0, 10);

            if (search) {
                const matchesBusiness =
                    businessName.includes(search);

                const matchesContact =
                    searchDigits.length > 0 &&
                    contactDigits.includes(searchDigits);

                if (!matchesBusiness && !matchesContact) {
                    return false;
                }
            }

            const isAssigned =
                item.assignmentStatus === "ASSIGNED";

            if (
                assignmentFilter === "assigned" &&
                !isAssigned
            ) {
                return false;
            }

            if (
                assignmentFilter === "pending" &&
                isAssigned
            ) {
                return false;
            }

            if (dateFilter === "today") {
                return appointmentDate === today;
            }

            if (dateFilter === "tomorrow") {
                return appointmentDate === tomorrow;
            }

            if (dateFilter === "day") {
                return appointmentDate === selectedDate;
            }

            if (dateFilter === "month") {
                return (
                    appointmentDate.slice(0, 7) ===
                    selectedMonth
                );
            }

            return true;
        });


    const pendingCount =
        displayedAppointments.filter(
            (item) =>
                item.assignmentStatus !== "ASSIGNED"
        ).length;

    const assignedCount =
        displayedAppointments.filter(
            (item) =>
                item.assignmentStatus === "ASSIGNED"
        ).length;


    // =================================================
    // PAGE UI
    // =================================================

    return (
        <div className="tc-ba-page">

            <div className="tc-ba-header">

                <div>
                    <h2>Assign BA</h2>

                    <p>
                        Assign your appointments to active
                        Business Associates.
                    </p>
                </div>

                <button
                    type="button"
                    className="tc-ba-refresh-btn"
                    disabled={loading || !!assigningId}
                    onClick={() => {
                        setMessage("");
                        fetchAppointments();
                    }}
                >
                    Refresh
                </button>

            </div>


            {message && (
                <div
                    role="alert"
                    className={`tc-ba-message ${messageType}`}
                >
                    {message}
                </div>
            )}


            {/* SUMMARY CARDS */}

            <div className="tc-ba-summary-grid">

                <div className="tc-ba-summary-card">
                    <span>Total Appointments</span>

                    <strong>
                        {displayedAppointments.length}
                    </strong>
                </div>

                <div className="tc-ba-summary-card">
                    <span>Pending Assignment</span>

                    <strong>
                        {pendingCount}
                    </strong>
                </div>

                <div className="tc-ba-summary-card">
                    <span>Assigned</span>

                    <strong>
                        {assignedCount}
                    </strong>
                </div>

            </div>


            {/* FILTERS */}

            <div className="tc-ba-filter-toolbar">

                <div className="tc-ba-filter-field tc-ba-search-field">

                    <label htmlFor="tc-ba-search">
                        Search Business / Contact
                    </label>

                    <input
                        id="tc-ba-search"
                        type="text"
                        className="tc-ba-filter-input"
                        placeholder="Search business or mobile number"
                        value={searchTerm}
                        onChange={(event) =>
                            setSearchTerm(event.target.value)
                        }
                    />

                </div>


                <div className="tc-ba-filter-field">

                    <label htmlFor="tc-ba-period">
                        Appointment Date
                    </label>

                    <select
                        id="tc-ba-period"
                        className="tc-ba-filter-select"
                        value={dateFilter}
                        onChange={(event) =>
                            setDateFilter(event.target.value)
                        }
                    >
                        <option value="all">
                            All Appointments
                        </option>

                        <option value="today">
                            Today
                        </option>

                        <option value="tomorrow">
                            Tomorrow
                        </option>

                        <option value="day">
                            Specific Day
                        </option>

                        <option value="month">
                            Specific Month
                        </option>
                    </select>

                </div>


                <div className="tc-ba-filter-field">

                    <label htmlFor="tc-ba-status">
                        Assignment Status
                    </label>

                    <select
                        id="tc-ba-status"
                        className="tc-ba-filter-select"
                        value={assignmentFilter}
                        onChange={(event) =>
                            setAssignmentFilter(event.target.value)
                        }
                    >
                        <option value="all">
                            All Statuses
                        </option>

                        <option value="pending">
                            Pending Assignment
                        </option>

                        <option value="assigned">
                            Assigned
                        </option>
                    </select>

                </div>


                {dateFilter === "day" && (
                    <div className="tc-ba-filter-field">

                        <label htmlFor="tc-ba-day">
                            Select Date
                        </label>

                        <input
                            id="tc-ba-day"
                            type="date"
                            className="tc-ba-filter-input"
                            value={selectedDate}
                            onChange={(event) =>
                                setSelectedDate(event.target.value)
                            }
                        />

                    </div>
                )}


                {dateFilter === "month" && (
                    <div className="tc-ba-filter-field">

                        <label htmlFor="tc-ba-month">
                            Select Month
                        </label>

                        <input
                            id="tc-ba-month"
                            type="month"
                            className="tc-ba-filter-input"
                            value={selectedMonth}
                            onChange={(event) =>
                                setSelectedMonth(event.target.value)
                            }
                        />

                    </div>
                )}

            </div>


            {/* APPOINTMENTS TABLE */}

            {loading ? (

                <div className="tc-ba-empty">
                    Loading appointments...
                </div>

            ) : displayedAppointments.length === 0 ? (

                <div className="tc-ba-empty">
                    No eligible appointments found.
                </div>

            ) : (

                <>

                    {baUsers.length === 0 && (
                        <div className="tc-ba-message error">
                            No active BAs are available.
                        </div>
                    )}

                    <div className="tc-ba-table-wrap">

                        <table className="tc-ba-table">

                            <thead>
                                <tr>
                                    <th>Business</th>
                                    <th>Contact</th>
                                    <th>Map</th>
                                    <th>Appointment</th>
                                    <th>Status</th>
                                    <th>Select BA</th>
                                    <th>Action</th>
                                </tr>
                            </thead>

                            <tbody>

                                {displayedAppointments.map(
                                    (item) => {

                                        const isAssigned =
                                            item.assignmentStatus ===
                                            "ASSIGNED";

                                        const currentBa =
                                            item.assignedBaId;

                                        const currentBaId =
                                            currentBa?._id ||
                                            (
                                                typeof currentBa === "string"
                                                    ? currentBa
                                                    : ""
                                            );

                                        const selectedBaId =
                                            baSelections[item._id] || "";

                                        const mapLink =
                                            getMapLink(item.mapLink);

                                        const selectedIsActive =
                                            baUsers.some(
                                                (ba) =>
                                                    ba._id === selectedBaId
                                            );

                                        return (
                                            <tr key={item._id}>

                                                <td>
                                                    <div className="tc-ba-business">

                                                        <strong>
                                                            {item.businessName || "-"}
                                                        </strong>

                                                        <small>
                                                            Fixed on{" "}
                                                            {formatDate(item.date)}
                                                        </small>

                                                    </div>
                                                </td>


                                                <td>
                                                    {item.contact || "-"}
                                                </td>


                                                <td>
                                                    {mapLink ? (
                                                        <a
                                                            href={mapLink}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="tc-ba-map-link"
                                                        >
                                                            Open Map
                                                        </a>
                                                    ) : (
                                                        "-"
                                                    )}
                                                </td>


                                                <td>
                                                    <div className="tc-ba-appointment-time">

                                                        <strong>
                                                            {formatDate(
                                                                item.appointmentDate
                                                            )}
                                                        </strong>

                                                        <span>
                                                            {formatTime(
                                                                item.appointmentTime
                                                            )}
                                                        </span>

                                                    </div>
                                                </td>


                                                <td>

                                                    <span
                                                        className={`tc-ba-status ${isAssigned
                                                                ? "assigned"
                                                                : "pending"
                                                            }`}
                                                    >
                                                        {isAssigned
                                                            ? "Assigned"
                                                            : "Pending"}
                                                    </span>

                                                    {currentBa?.name && (
                                                        <small className="tc-ba-current-ba">
                                                            BA: {currentBa.name}
                                                        </small>
                                                    )}

                                                </td>


                                                <td>

                                                    <select
                                                        aria-label={`Select BA for ${item.businessName}`}
                                                        className="tc-ba-ba-select"
                                                        value={
                                                            selectedIsActive
                                                                ? selectedBaId
                                                                : ""
                                                        }
                                                        disabled={
                                                            !!assigningId ||
                                                            baUsers.length === 0
                                                        }
                                                        onChange={(event) =>
                                                            handleBaChange(
                                                                item._id,
                                                                event.target.value
                                                            )
                                                        }
                                                    >

                                                        <option value="">
                                                            Select BA
                                                        </option>

                                                        {baUsers.map((ba) => (
                                                            <option
                                                                key={ba._id}
                                                                value={ba._id}
                                                            >
                                                                {ba.name}

                                                                {ba.employeeId
                                                                    ? ` - ${ba.employeeId}`
                                                                    : ""}
                                                            </option>
                                                        ))}

                                                    </select>

                                                </td>


                                                <td>

                                                    <button
                                                        type="button"
                                                        className="tc-ba-assign-btn"
                                                        disabled={
                                                            !!assigningId ||
                                                            !selectedIsActive ||
                                                            (
                                                                isAssigned &&
                                                                currentBaId === selectedBaId
                                                            )
                                                        }
                                                        onClick={() =>
                                                            handleAssignBa(item)
                                                        }
                                                    >

                                                        {assigningId === item._id
                                                            ? "Assigning..."
                                                            : isAssigned
                                                                ? "Reassign"
                                                                : "Assign BA"}

                                                    </button>

                                                </td>

                                            </tr>
                                        );
                                    }
                                )}

                            </tbody>

                        </table>

                    </div>

                </>

            )}

        </div>
    );
};

export default TelecallerAssignBaPage;