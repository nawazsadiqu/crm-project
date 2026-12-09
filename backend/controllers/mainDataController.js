
import TmcLog from "../models/TmcLog.js";
import PresentationDetail from "../models/PresentationDetail.js";

import {
  buildAppointmentVisitFilter
} from "../utils/appointmentVisitFilter.js";

export const getMainDataByDate = async (req, res) => {
  try {
    const { date } = req.query;

    if (
      typeof date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date)
    ) {
      return res.status(400).json({
        message: "Valid date is required (YYYY-MM-DD)"
      });
    }

    const [tmcLog, appointmentsVisited] =
      await Promise.all([
        TmcLog.findOne({
          userId: req.user.id,
          date
        }),

        PresentationDetail.countDocuments(
          buildAppointmentVisitFilter({
            userId: req.user.id,
            role:
              req.user.role === "telecaller"
                ? "telecaller"
                : "ba",
            visitedDate: date
          })
        )
      ]);

    const totalCalls =
      tmcLog?.calls?.length || 0;

    const totalPresentations =
      tmcLog?.presentations?.length || 0;

    const totalAppointments =
      tmcLog?.presentations?.filter(
        (item) => item.status === "Appointment Fixed"
      ).length || 0;

    return res.status(200).json({
      date,
      totalCalls,
      totalPresentations,
      totalAppointments,
      appointmentsVisited,
      forms: tmcLog?.forms || 0,
      revenue: tmcLog?.revenue || 0
    });

  } catch (error) {
    console.error("getMainDataByDate error:", error);

    return res.status(500).json({
      message: error.message
    });
  }
};
