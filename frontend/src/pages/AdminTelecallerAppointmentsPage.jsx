import { useEffect, useState } from "react";
import api from "../services/api";
import "../css/adminTelecallerAppointments.css";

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

const addDaysToDate = (dateString, days) => {
    const [year, month, day] =
        dateString.split("-").map(Number);

    const date = new Date(
        Date.UTC(year, month - 1, day + days)
    );

    return date.toISOString().slice(0, 10);
};

const getWeekRange = (dateString) => {
    const date = new Date(`${dateString}T00:00:00Z`);

    const dayOfWeek = date.getUTCDay();

    // Monday is the first day of the week.
    const daysSinceMonday = (dayOfWeek + 6) % 7;

    const start = addDaysToDate(
        dateString,
        -daysSinceMonday
    );

    return {
        start,
        end: addDaysToDate(start, 6)
    };
};

const getScheduledDate = (appointment) => String(appointment.appointmentDate || "").slice(0, 10);

const AdminTelecallerAppointmentsPage = () => {
    const [appointments, setAppointments] =
        useState([]);

    const [baUsers, setBaUsers] =
        useState([]);

    const [baSelections, setBaSelections] =
        useState({});

    const [loading, setLoading] =
        useState(true);

    const [message, setMessage] =
        useState("");

    const [assigningId, setAssigningId] =
        useState("");

    const [activeTab, setActiveTab] =
        useState("all");

    const [selectedTelecaller, setSelectedTelecaller] =
        useState("all");

    const [assignmentFilter, setAssignmentFilter] =
        useState("all");

    const [searchTerm, setSearchTerm] =
        useState("");

    const [movingId, setMovingId] =
        useState("");

    const [selectedDay, setSelectedDay] = useState(
        getIndiaToday
    );

    const [selectedWeekDate, setSelectedWeekDate] = useState(
        getIndiaToday
    );

    const [selectedMonth, setSelectedMonth] = useState(
        () => getIndiaToday().slice(0, 7)
    );

    const formatDate = (value) => {
        if (!value) return "-";

        const parts =
            String(value).split("-");

        if (parts.length !== 3) {
            return value;
        }

        return `${parts[2]}/${parts[1]}/${parts[0]}`;
    };

    const formatTime = (value) => {
        if (!value) return "-";

        const [hourValue, minute] =
            value.split(":");

        let hour = Number(hourValue);

        if (
            Number.isNaN(hour)
        ) {
            return value;
        }

        const period =
            hour >= 12 ? "PM" : "AM";

        hour = hour % 12 || 12;

        return `${hour}:${minute || "00"
            } ${period}`;
    };

    const getMapLink = (link) => {
        if (!link) return "";

        return link.startsWith("http")
            ? link
            : `https://${link}`;
    };

    const fetchBaUsers = async () => {
        try {
            const { data } =
                await api.get(
                    "/admin/calling-users"
                );

            const users =
                Array.isArray(data)
                    ? data
                    : Array.isArray(data.users)
                        ? data.users
                        : [];

            const activeBas =
                users.filter((user) => {
                    const role =
                        String(
                            user.role || ""
                        )
                            .trim()
                            .toLowerCase();

                    return (
                        user.isActive === true &&
                        role === "ba"
                    );
                });

            setBaUsers(activeBas);
        } catch (error) {
            console.error(
                "Failed to fetch BA users:",
                error
            );
        }
    };

    const fetchAppointments =
        async () => {
            try {
                setLoading(true);

                const { data } =
                    await api.get(
                        "/presentation-details/telecaller-appointments/admin"
                    );

                const records =
                    Array.isArray(data)
                        ? data
                        : Array.isArray(data.data)
                            ? data.data
                            : [];

                setAppointments(records);

                /*
                  Preselect BA when an appointment
                  is already assigned.
                */
                const selections = {};

                records.forEach((item) => {
                    if (
                        item.assignedBaId?._id
                    ) {
                        selections[item._id] =
                            item.assignedBaId._id;
                    } else if (
                        typeof item.assignedBaId ===
                        "string"
                    ) {
                        selections[item._id] =
                            item.assignedBaId;
                    }
                });

                setBaSelections(selections);

                setMessage("");
            } catch (error) {
                setAppointments([]);

                setMessage(
                    error.response?.data
                        ?.message ||
                    "Failed to fetch Telecaller appointments"
                );
            } finally {
                setLoading(false);
            }
        };

    useEffect(() => {
        fetchBaUsers();
        fetchAppointments();
    }, []);

    const handleBaChange = (
        appointmentId,
        baId
    ) => {
        setBaSelections((previous) => ({
            ...previous,
            [appointmentId]: baId
        }));
    };

    const handleAssignBa =
        async (appointment) => {
            const assignedBaId =
                baSelections[
                appointment._id
                ];

            if (!assignedBaId) {
                setMessage(
                    "Please select a BA before assigning"
                );

                return;
            }

            try {
                setAssigningId(
                    appointment._id
                );

                setMessage("");

                const { data } =
                    await api.put(
                        `/presentation-details/telecaller-appointments/${appointment._id}/assign-ba`,
                        {
                            assignedBaId
                        }
                    );

                setMessage(
                    data.message ||
                    "BA assigned successfully"
                );

                await fetchAppointments();
            } catch (error) {
                setMessage(
                    error.response?.data
                        ?.message ||
                    "Failed to assign BA"
                );
            } finally {
                setAssigningId("");
            }
        };



    // =====================================
    // MOVE TO NO NEED / RESTORE APPOINTMENT
    // =====================================

    const handleNoNeedChange = async (appointment, archived) => {
        const action = archived
            ? "move to the No Need list"
            : "restore";

        const confirmed = window.confirm(
            `Are you sure you want to ${action} "${appointment.businessName || "this business"}"?`
        );

        if (!confirmed) return;

        try {
            setMovingId(appointment._id);

            const { data } = await api.patch(
                `/presentation-details/telecaller-appointments/${appointment._id}/no-need`,
                {
                    archived
                }
            );

            await fetchAppointments();

            setMessage(
                data.message ||
                "Appointment updated successfully"
            );

        } catch (error) {
            setMessage(
                error.response?.data?.message ||
                "Failed to update appointment"
            );
        } finally {
            setMovingId("");
        }
    };

    // =====================================
    // APPOINTMENT DATE FILTERING
    // Uses appointmentDate only.
    // item.date is NOT used for filtering.
    // =====================================

    const tomorrowDate = addDaysToDate(
        getIndiaToday(),
        1
    );

    const { start: weekStart, end: weekEnd } =
        getWeekRange(selectedWeekDate);


    // =====================================
    // ACTIVE AND REMOVED APPOINTMENTS
    // =====================================

    const activeAppointments = appointments.filter(
        (item) => item.adminNoNeed !== true
    );

    // Build Telecaller dropdown options
    // using the appointments returned by the API.

    const telecallerOptions = Array.from(
        new Map(
            appointments
                .filter((item) => item.telecallerId?._id)
                .map((item) => [
                    String(item.telecallerId._id),
                    {
                        id: String(item.telecallerId._id),
                        name:
                            item.telecallerId.name ||
                            "Unknown Telecaller"
                    }
                ])
        ).values()
    ).sort((a, b) =>
        a.name.localeCompare(b.name)
    );

    // =====================================
    // COMBINED FILTER FUNCTION
    // =====================================

    const matchesAppointmentFilters = (
        item,
        period = activeTab
    ) => {
        const appointmentDate = getScheduledDate(item);

        // SEARCH BY BUSINESS NAME OR CONTACT NUMBER

        const search = searchTerm.trim().toLowerCase();

        if (search) {
            const businessName = String(
                item.businessName || ""
            ).toLowerCase();

            const contact = String(
                item.contact || ""
            ).toLowerCase();

            const searchDigits = search.replace(/\D/g, "");
            const contactDigits = contact.replace(/\D/g, "");

            const matchesBusiness =
                businessName.includes(search);

            const matchesContact =
                contact.includes(search) ||
                (
                    searchDigits.length > 0 &&
                    contactDigits.includes(searchDigits)
                );

            if (!matchesBusiness && !matchesContact) {
                return false;
            }
        }


        const telecallerId = String(
            item.telecallerId?._id ||
            item.telecallerId ||
            ""
        );

        // Filter by Telecaller

        if (
            selectedTelecaller !== "all" &&
            telecallerId !== selectedTelecaller
        ) {
            return false;
        }

        // Filter by assignment status

        const isAssigned =
            item.assignmentStatus === "ASSIGNED";

        if (
            assignmentFilter === "assigned" &&
            !isAssigned
        ) {
            return false;
        }

        if (
            assignmentFilter === "unassigned" &&
            isAssigned
        ) {
            return false;
        }

        // Filter by appointment date

        switch (period) {
            case "tomorrow":
                return appointmentDate === tomorrowDate;

            case "day":
                return appointmentDate === selectedDay;

            case "week":
                return (
                    appointmentDate >= weekStart &&
                    appointmentDate <= weekEnd
                );

            case "month":
                return (
                    appointmentDate.slice(0, 7) ===
                    selectedMonth
                );

            case "all":
            default:
                return true;
        }
    };

    // =====================================
    // MAIN APPOINTMENTS TABLE
    // =====================================

    const displayedAppointments = activeAppointments.filter(
        (item) => matchesAppointmentFilters(item)
    );

    // =====================================
    // BOTTOM NO NEED BUSINESS LIST
    // =====================================

    const noNeedAppointments = appointments.filter(
        (item) =>
            item.adminNoNeed === true &&
            matchesAppointmentFilters(item)
    );

    // Tomorrow count for the period dropdown

    const tomorrowAppointments = activeAppointments.filter(
        (item) =>
            matchesAppointmentFilters(item, "tomorrow")
    );

    // =====================================
    // SUMMARY COUNTS
    // =====================================

    const pendingCount = displayedAppointments.filter(
        (item) =>
            item.assignmentStatus !== "ASSIGNED"
    ).length;

    const assignedCount = displayedAppointments.filter(
        (item) =>
            item.assignmentStatus === "ASSIGNED"
    ).length;




    return (
        <div className="admin-tc-page">
            <div className="admin-tc-header">
                <div>
                    <h2>
                        Telecaller Appointments
                    </h2>

                    <p>
                        Review appointments fixed
                        by Telecallers and assign
                        them to active BAs.
                    </p>
                </div>

                <button
                    type="button"
                    className="admin-tc-refresh-btn"
                    onClick={() => {
                        fetchBaUsers();
                        fetchAppointments();
                    }}
                >
                    Refresh
                </button>
            </div>

            {message && (
                <div className="admin-tc-message">
                    {message}
                </div>
            )}

            <div className="admin-tc-summary-grid">
                <div className="admin-tc-summary-card">
                    <span>
                        Total Appointments
                    </span>

                    <strong>
                        {displayedAppointments.length}
                    </strong>
                </div>

                <div className="admin-tc-summary-card">
                    <span>
                        Pending Assignment
                    </span>

                    <strong>
                        {pendingCount}
                    </strong>
                </div>

                <div className="admin-tc-summary-card">
                    <span>
                        Assigned
                    </span>

                    <strong>
                        {assignedCount}
                    </strong>
                </div>
            </div>



            {/* APPOINTMENT FILTERS */}

            <div className="admin-tc-filter-toolbar">

                <div className="admin-tc-filter-field">
                    <label htmlFor="admin-tc-filter">
                        Filter Appointments
                    </label>

                    <select
                        id="admin-tc-filter"
                        className="admin-tc-filter-select"
                        value={activeTab}
                        onChange={(event) =>
                            setActiveTab(event.target.value)
                        }
                    >
                        <option value="all">
                            All Appointments ({activeAppointments.length})
                        </option>

                        <option value="tomorrow">
                            Tomorrow ({tomorrowAppointments.length})
                        </option>

                        <option value="day">
                            Specific Day
                        </option>

                        <option value="week">
                            Specific Week
                        </option>

                        <option value="month">
                            Specific Month
                        </option>
                    </select>
                </div>

                {/* TELECALLER FILTER */}

                <div className="admin-tc-filter-field">
                    <label htmlFor="admin-tc-telecaller">
                        Telecaller
                    </label>

                    <select
                        id="admin-tc-telecaller"
                        className="admin-tc-filter-select"
                        value={selectedTelecaller}
                        onChange={(event) =>
                            setSelectedTelecaller(
                                event.target.value
                            )
                        }
                    >
                        <option value="all">
                            All Telecallers
                        </option>

                        {telecallerOptions.map((telecaller) => (
                            <option
                                key={telecaller.id}
                                value={telecaller.id}
                            >
                                {telecaller.name}
                            </option>
                        ))}
                    </select>
                </div>

                {/* ASSIGNMENT STATUS FILTER */}

                <div className="admin-tc-filter-field">
                    <label htmlFor="admin-tc-assignment">
                        Assignment Status
                    </label>

                    <select
                        id="admin-tc-assignment"
                        className="admin-tc-filter-select"
                        value={assignmentFilter}
                        onChange={(event) =>
                            setAssignmentFilter(
                                event.target.value
                            )
                        }
                    >
                        <option value="all">
                            All Statuses
                        </option>

                        <option value="assigned">
                            Assigned
                        </option>

                        <option value="unassigned">
                            Not Assigned
                        </option>
                    </select>

                </div>


                {/* SEARCH BUSINESS NAME / CONTACT NUMBER */}

                <div className="admin-tc-filter-field admin-tc-search-field">
                    <label htmlFor="admin-tc-search">
                        Search Business / Contact
                    </label>

                    <input
                        id="admin-tc-search"
                        type="search"
                        className="admin-tc-filter-input"
                        placeholder="Enter business name or phone number"
                        value={searchTerm}
                        onChange={(event) =>
                            setSearchTerm(event.target.value)
                        }
                    />
                </div>

                {activeTab === "day" && (
                    <div className="admin-tc-filter-field">
                        <label htmlFor="admin-tc-day">
                            Select Appointment Date
                        </label>

                        <input
                            id="admin-tc-day"
                            className="admin-tc-filter-input"
                            type="date"
                            value={selectedDay}
                            onChange={(event) =>
                                setSelectedDay(event.target.value)
                            }
                        />
                    </div>
                )}

                {activeTab === "week" && (
                    <div className="admin-tc-filter-field">
                        <label htmlFor="admin-tc-week">
                            Select Date Within Week
                        </label>

                        <input
                            id="admin-tc-week"
                            className="admin-tc-filter-input"
                            type="date"
                            value={selectedWeekDate}
                            onChange={(event) =>
                                setSelectedWeekDate(event.target.value)
                            }
                        />
                    </div>
                )}

                {activeTab === "week" && (
                    <span className="admin-tc-period-info">
                        {formatDate(weekStart)}
                        {" to "}
                        {formatDate(weekEnd)}
                    </span>
                )}

                {activeTab === "month" && (
                    <div className="admin-tc-filter-field">
                        <label htmlFor="admin-tc-month">
                            Select Appointment Month
                        </label>

                        <input
                            id="admin-tc-month"
                            className="admin-tc-filter-input"
                            type="month"
                            value={selectedMonth}
                            onChange={(event) =>
                                setSelectedMonth(event.target.value)
                            }
                        />
                    </div>
                )}

                {activeTab === "tomorrow" && (
                    <span className="admin-tc-period-info">
                        Tomorrow: {formatDate(tomorrowDate)}
                    </span>
                )}

            </div>

            {activeTab !== "all" && (
                <div className="admin-tc-filter-result">
                    Showing {displayedAppointments.length} appointment(s)
                    based on scheduled appointment date.
                </div>
            )}

            {loading ? (
                <div className="admin-tc-empty">
                    Loading Telecaller
                    appointments...
                </div>
            ) : displayedAppointments.length === 0 ? (
                <div className="admin-tc-empty">
                    {activeTab === "tomorrow"
                        ? `No appointments scheduled for tomorrow (${formatDate(tomorrowDate)}).`
                        : "No Telecaller appointments found."}
                </div>
            ) : (
                <div className="admin-tc-table-wrap">
                    <table className="admin-tc-table">
                        <thead>
                            <tr>
                                <th>Business</th>

                                <th>
                                    Contact
                                </th>

                                <th>
                                    Map
                                </th>

                                <th>
                                    Appointment
                                </th>

                                <th>
                                    Telecaller
                                </th>

                                <th>
                                    Status
                                </th>

                                <th>
                                    Assign BA
                                </th>

                                <th>
                                    Action
                                </th>
                            </tr>
                        </thead>

                        <tbody>
                            {displayedAppointments.map(
                                (item) => {
                                    const telecaller =
                                        item.telecallerId;

                                    const assignedBa =
                                        item.assignedBaId;

                                    return (
                                        <tr
                                            key={
                                                item._id
                                            }
                                        >
                                            <td>
                                                <div className="admin-tc-business">
                                                    <strong>
                                                        {item.businessName ||
                                                            "-"}
                                                    </strong>

                                                    <small>
                                                        Fixed on{" "}
                                                        {formatDate(
                                                            item.date
                                                        )}
                                                    </small>
                                                </div>
                                            </td>

                                            <td>
                                                {item.contact ||
                                                    "-"}
                                            </td>

                                            <td>
                                                {item.mapLink ? (
                                                    <a
                                                        href={getMapLink(
                                                            item.mapLink
                                                        )}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="admin-tc-map-link"
                                                    >
                                                        Open Map
                                                    </a>
                                                ) : (
                                                    "-"
                                                )}
                                            </td>

                                            <td>
                                                <div className="admin-tc-appointment-time">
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
                                                <div className="admin-tc-person">
                                                    <strong>
                                                        {telecaller?.name ||
                                                            "-"}
                                                    </strong>

                                                    <small>
                                                        Telecaller
                                                    </small>
                                                </div>
                                            </td>

                                            <td>
                                                <span
                                                    className={`admin-tc-status ${item.assignmentStatus ===
                                                        "ASSIGNED"
                                                        ? "assigned"
                                                        : "pending"
                                                        }`}
                                                >
                                                    {item.assignmentStatus ===
                                                        "ASSIGNED"
                                                        ? "Assigned"
                                                        : "Pending"}
                                                </span>

                                                {assignedBa?.name && (
                                                    <small className="admin-tc-current-ba">
                                                        BA:{" "}
                                                        {
                                                            assignedBa.name
                                                        }
                                                    </small>
                                                )}
                                            </td>

                                            <td>
                                                <select
                                                    className="admin-tc-ba-select"
                                                    value={
                                                        baSelections[
                                                        item._id
                                                        ] || ""
                                                    }
                                                    onChange={(
                                                        event
                                                    ) =>
                                                        handleBaChange(
                                                            item._id,
                                                            event
                                                                .target
                                                                .value
                                                        )
                                                    }
                                                >
                                                    <option value="">
                                                        Select BA
                                                    </option>

                                                    {baUsers.map(
                                                        (ba) => (
                                                            <option
                                                                key={
                                                                    ba._id
                                                                }
                                                                value={
                                                                    ba._id
                                                                }
                                                            >
                                                                {ba.name}
                                                                {ba.employeeId
                                                                    ? ` - ${ba.employeeId}`
                                                                    : ""}
                                                            </option>
                                                        )
                                                    )}
                                                </select>
                                            </td>

                                            <td>
                                                <button
                                                    type="button"
                                                    className="admin-tc-assign-btn"
                                                    disabled={
                                                        assigningId ===
                                                        item._id
                                                    }
                                                    onClick={() =>
                                                        handleAssignBa(
                                                            item
                                                        )
                                                    }
                                                >
                                                    {assigningId ===
                                                        item._id
                                                        ? "Assigning..."
                                                        : item.assignmentStatus ===
                                                            "ASSIGNED"
                                                            ? "Reassign"
                                                            : "Assign BA"}
                                                </button>

                                                {!item.isVisitedAppointment &&
                                                    ![
                                                        "VISITED",
                                                        "DEAL_CLOSED",
                                                        "NOT_INTERESTED",
                                                        "FORM_COMPLETED"
                                                    ].includes(
                                                        item.tcAppointmentStatus
                                                    ) && (
                                                        <button
                                                            type="button"
                                                            className="admin-tc-no-need-btn"
                                                            disabled={
                                                                movingId === item._id ||
                                                                assigningId === item._id
                                                            }
                                                            onClick={() =>
                                                                handleNoNeedChange(
                                                                    item,
                                                                    true
                                                                )
                                                            }
                                                        >
                                                            {movingId === item._id
                                                                ? "Moving..."
                                                                : "No Need"}
                                                        </button>
                                                    )}

                                            </td>
                                        </tr>
                                    );
                                }
                            )}
                        </tbody>
                    </table>
                </div>
            )}

            {/* =====================================
                NO NEED / REMOVED BUSINESSES
            ===================================== */}

            <section className="admin-tc-no-need-section">

                <div className="admin-tc-no-need-heading">
                    <div>
                        <h3>No Need / Removed Businesses</h3>

                        <p>
                            Appointments removed from the active
                            BA assignment list.
                        </p>
                    </div>

                    <span>
                        {noNeedAppointments.length}
                    </span>
                </div>

                {noNeedAppointments.length === 0 ? (
                    <div className="admin-tc-empty">
                        No removed appointments match
                        the selected filters.
                    </div>
                ) : (
                    <div className="admin-tc-table-wrap">

                        <table className="admin-tc-table admin-tc-no-need-table">

                            <thead>
                                <tr>
                                    <th>Business</th>
                                    <th>Contact</th>
                                    <th>Telecaller</th>
                                    <th>Appointment Date</th>
                                    <th>Assignment Status</th>
                                    <th>Action</th>
                                </tr>
                            </thead>

                            <tbody>
                                {noNeedAppointments.map((item) => (
                                    <tr key={item._id}>

                                        <td>
                                            {item.businessName || "-"}
                                        </td>

                                        <td>
                                            {item.contact || "-"}
                                        </td>

                                        <td>
                                            {item.telecallerId?.name || "-"}
                                        </td>

                                        <td>
                                            {formatDate(item.appointmentDate)}
                                        </td>

                                        <td>
                                            {item.assignmentStatus === "ASSIGNED"
                                                ? "Assigned"
                                                : "Not Assigned"}
                                        </td>

                                        <td>
                                            <button
                                                type="button"
                                                className="admin-tc-restore-btn"
                                                disabled={
                                                    movingId === item._id
                                                }
                                                onClick={() =>
                                                    handleNoNeedChange(
                                                        item,
                                                        false
                                                    )
                                                }
                                            >
                                                {movingId === item._id
                                                    ? "Restoring..."
                                                    : "Restore"}
                                            </button>
                                        </td>

                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

            </section>

        </div>
    );
};

export default AdminTelecallerAppointmentsPage;