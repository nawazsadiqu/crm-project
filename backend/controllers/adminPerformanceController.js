import EmployeeDetail from "../models/EmployeeDetail.js";
import TmcLog from "../models/TmcLog.js";
import PresentationDetail from "../models/PresentationDetail.js";
import FormDetail from "../models/FormDetail.js";
import { getRevenueByPaymentDate, getRevenueBreakupByPaymentDate } from "../utils/revenueByPaymentDate.js";
import { buildAppointmentVisitFilter } from "../utils/appointmentVisitFilter.js";
import Attendance from "../models/Attendance.js";
import GoalDetail from "../models/GoalDetail.js";

// CRM
import CrmGoalResult from "../models/CrmGoalResult.js";
import ContactNumberUpdate from "../models/ContactNumberUpdate.js";
import GmbProfileUpdate from "../models/GmbProfileUpdate.js";
import OptimizationUpdate from "../models/OptimizationUpdate.js";
import ReviewReplyUpdate from "../models/ReviewReplyUpdate.js";
import PageHandlingUpdate from "../models/PageHandlingUpdate.js";
import PhotoshootUpdate from "../models/PhotoshootUpdate.js";
import SuspendedPageUpdate from "../models/SuspendedPageUpdate.js";

// HR
import HrGoalDetail from "../models/HrGoalDetail.js";
import HrCallLog from "../models/HrCallLog.js";
import HrCandidatePipeline from "../models/HrCandidatePipeline.js";

// Developer
import WebsiteProjectPlanner from "../models/WebsiteProjectPlanner.js";

// Marketing
import DigitalMarketingPlanner from "../models/DigitalMarketingPlanner.js";

const formatDate = (date) => {
  const d = new Date(date);

  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const getDateRange = (type, date) => {
  const d = new Date(date);

  let startDate, endDate;

  if (type === "daily") {
    startDate = new Date(d);
    startDate.setHours(0, 0, 0, 0);

    endDate = new Date(d);
    endDate.setHours(23, 59, 59, 999);
  } else if (type === "weekly") {
    const temp = new Date(`${date}T12:00:00`);

    const day = temp.getDay(); // Sunday = 0, Monday = 1
    const mondayOffset = day === 0 ? -6 : 1 - day;

    startDate = new Date(temp);
    startDate.setDate(temp.getDate() + mondayOffset);
    startDate.setHours(0, 0, 0, 0);

    endDate = new Date(startDate);
    endDate.setDate(startDate.getDate() + 6);
    endDate.setHours(23, 59, 59, 999);
  } else if (type === "monthly") {
    startDate = new Date(d.getFullYear(), d.getMonth(), 1);
    startDate.setHours(0, 0, 0, 0);

    endDate = new Date(d.getFullYear(), d.getMonth() + 1, 0);
    endDate.setHours(23, 59, 59, 999);
  } else if (type === "yearly") {
    startDate = new Date(d.getFullYear(), 0, 1);
    startDate.setHours(0, 0, 0, 0);

    endDate = new Date(d.getFullYear(), 11, 31);
    endDate.setHours(23, 59, 59, 999);
  }

  return { startDate, endDate };
};

const crmResultKeys = [
  "posters",
  "reviewReplies",
  "contactEscalation",
  "otherEscalation",
  "clientsQuery",
  "schedulingPhotoshoot",
  "uploadingPhotoshoot",
  "contactReEscalation",
  "otherReEscalation",
  "monthlyReports",
  "clientDataRenewal"
];

const getEmptyCrmResults = () => {
  const values = {};

  crmResultKeys.forEach(
    (key) => {
      values[key] = 0;
    }
  );

  return values;
};

const sumCrmDailyResults = (
  documents = []
) => {
  const totals =
    getEmptyCrmResults();

  documents.forEach(
    (document) => {
      crmResultKeys.forEach(
        (key) => {
          totals[key] +=
            Number(
              document?.results?.[
              key
              ] || 0
            );
        }
      );
    }
  );

  return totals;
};

export const getAdminPerformance = async (req, res) => {
  try {
    const { type, date } = req.query;

    if (!type || !date) {
      return res.status(400).json({
        message: "Type and date are required"
      });
    }

    const { startDate, endDate } = getDateRange(type, date);

    const selectedDate = new Date(date);
    const selectedDateString = formatDate(selectedDate);
    const weekStartString = formatDate(startDate);
    const weekEndString = formatDate(endDate);
    const monthString = `${selectedDate.getFullYear()}-${String(
      selectedDate.getMonth() + 1
    ).padStart(2, "0")}`;

    const employees = await EmployeeDetail.find().sort({ name: 1 });

    const performanceData = await Promise.all(
      employees.map(async (employee) => {
        const role = employee.role;

        if (!employee.userId) {
          return {
            employeeId: employee.employeeId,
            name: employee.name,
            role,
            metrics: {},
            score: 0
          };
        }

        let metrics = {};
        let score = 0;

        // =========================
        // 🟢 BA (SALES)
        // =========================
        if (role === "ba") {
          let tmcFilter = { userId: employee.userId };
          let presentationFilter = { userId: employee.userId };
          let formFilter = { userId: employee.userId };

          if (type === "daily") {
            tmcFilter.date = selectedDateString;
            presentationFilter.date = selectedDateString;
            formFilter.date = selectedDateString;
          } else if (type === "weekly") {
            tmcFilter.date = { $gte: weekStartString, $lte: weekEndString };
            presentationFilter.date = {
              $gte: weekStartString,
              $lte: weekEndString
            };
            formFilter.date = { $gte: weekStartString, $lte: weekEndString };
          } else if (type === "monthly") {
            tmcFilter.date = { $regex: `^${monthString}` };
            presentationFilter.date = { $regex: `^${monthString}` };
            formFilter.date = { $regex: `^${monthString}` };
          } else if (type === "yearly") {
            const yearString = `${selectedDate.getFullYear()}`;
            tmcFilter.date = { $regex: `^${yearString}` };
            presentationFilter.date = { $regex: `^${yearString}` };
            formFilter.date = { $regex: `^${yearString}` };
          }

          const tmcLogs = await TmcLog.find(tmcFilter);

          const calls = tmcLogs.reduce(
            (sum, item) =>
              sum +
              (
                Array.isArray(item.calls)
                  ? item.calls.filter(
                    (call) => call.status
                  ).length
                  : 0
              ),
            0
          );

          const callDetails = {
            AP: 0,
            CBA: 0,
            CBP: 0,
            CCB: 0,
            NI: 0,
            CC: 0,
            NC: 0,
            NA: 0,
            P: 0,
            CTS_CLIENT: 0
          };

          const callRecords = [];

          const tmcPresentationDetails = [];

          tmcLogs.forEach((log) => {
            if (Array.isArray(log.calls)) {
              log.calls.forEach((call) => {
                if (
                  call.status &&
                  Object.prototype.hasOwnProperty.call(
                    callDetails,
                    call.status
                  )
                ) {
                  callDetails[call.status] += 1;
                }

                callRecords.push({
                  _id:
                    `${log._id}-call-${call.callNumber}`,

                  logId: log._id,

                  baName:
                    employee.name || "-",

                  date:
                    log.date || "",

                  callNumber:
                    call.callNumber,

                  businessName:
                    call.businessName || "",

                  status:
                    call.status || "",

                  respondedAt:
                    call.respondedAt || null,

                  notes:
                    call.notes || ""
                });
              });
            }

            if (
              Array.isArray(
                log.presentations
              )
            ) {
              log.presentations.forEach(
                (presentation) => {
                  tmcPresentationDetails.push({
                    _id:
                      `${log._id}-presentation-${presentation.presentationNumber}`,

                    logId: log._id,

                    baName:
                      employee.name || "-",

                    date:
                      log.date || "",

                    presentationNumber:
                      presentation.presentationNumber,

                    businessName:
                      presentation.businessName || "",

                    status:
                      presentation.status || "",

                    respondedAt:
                      presentation.respondedAt ||
                      null,

                    notes:
                      presentation.notes || ""
                  });
                }
              );
            }
          });

          const presentationDetails =
            await PresentationDetail.find(
              presentationFilter
            );

          const presentations =
            presentationDetails.length;

          const addBaName = (items) =>
            items.map((item) => {
              const obj = item.toObject ? item.toObject() : item;

              return {
                ...obj,
                baName: employee.name
              };
            });

          const appointmentFixing = presentationDetails.filter(
            (item) => item.isAppointment === true
          ).length;

          let appointmentVisiting = 0;

          const baVisitFilter = {
            $or: [
              {
                userId:
                  employee.userId
              },
              {
                visitedByBaId:
                  employee.userId
              }
            ],

            isVisitedAppointment:
              true
          };

          if (type === "daily") {

            appointmentVisiting =
              await PresentationDetail.countDocuments({
                ...baVisitFilter,

                visitedDate:
                  selectedDateString
              });

          } else if (type === "weekly") {

            appointmentVisiting =
              await PresentationDetail.countDocuments({
                ...baVisitFilter,

                visitedDate: {
                  $gte:
                    weekStartString,

                  $lte:
                    weekEndString
                }
              });

          } else if (type === "monthly") {

            appointmentVisiting =
              await PresentationDetail.countDocuments({
                ...baVisitFilter,

                visitedDate: {
                  $regex:
                    `^${monthString}`
                }
              });

          } else if (type === "yearly") {

            const yearString =
              String(
                selectedDate.getFullYear()
              );

            appointmentVisiting =
              await PresentationDetail.countDocuments({
                ...baVisitFilter,

                visitedDate: {
                  $regex:
                    `^${yearString}`
                }
              });
          }

          const formsData = await FormDetail.find(formFilter);

          const forms = formsData.length;

          const revenueBreakup =
            await getRevenueBreakupByPaymentDate({

              userId:
                employee.userId,

              exactDate:
                type === "daily"
                  ? selectedDateString
                  : "",

              startDate:
                type === "weekly"
                  ? weekStartString
                  : "",

              endDate:
                type === "weekly"
                  ? weekEndString
                  : "",

              monthPrefix:
                type === "monthly"
                  ? monthString
                  : "",

              yearPrefix:
                type === "yearly"
                  ? String(
                    selectedDate.getFullYear()
                  )
                  : "",

              creditRole:
                "ba",

              useRevenueCredit:
                true

            });

          const revenue = revenueBreakup.exGst;
          const profitSharing = revenueBreakup.profitSharing;

          let goalDoc = null;

          if (type === "daily") {
            goalDoc = await GoalDetail.findOne({
              userId: employee.userId,
              date: selectedDateString,
              goalType: "daily"
            });

            if (!goalDoc) {
              goalDoc = await GoalDetail.findOne({
                userId: employee.userId,
                date: selectedDateString,
                goalType: { $exists: false }
              });
            }
          } else if (type === "weekly") {
            goalDoc = await GoalDetail.findOne({
              userId: employee.userId,
              date: weekStartString,
              goalType: "weekly"
            });

            if (!goalDoc) {
              goalDoc = await GoalDetail.findOne({
                userId: employee.userId,
                date: { $gte: weekStartString, $lte: weekEndString },
                goalType: { $exists: false }
              }).sort({ date: -1 });
            }
          } else if (type === "monthly") {
            goalDoc = await GoalDetail.findOne({
              userId: employee.userId,
              date: `${monthString}-01`,
              goalType: "monthly"
            });

            if (!goalDoc) {
              goalDoc = await GoalDetail.findOne({
                userId: employee.userId,
                date: { $regex: `^${monthString}` },
                goalType: { $exists: false }
              }).sort({ date: -1 });
            }
          } else if (type === "yearly") {
            goalDoc = null;
          }

          let goals = {
            calls: 0,
            presentations: 0,
            appointmentFixing: 0,
            appointmentVisiting: 0,
            forms: 0,
            revenue: 0
          };

          if (type === "daily") {
            goals = {
              calls: Number(goalDoc?.dailyCallsGoal || 0),
              presentations: Number(goalDoc?.dailyPresentationsGoal || 0),
              appointmentFixing: Number(goalDoc?.appointmentFixingGoal || 0),
              appointmentVisiting: Number(goalDoc?.appointmentVisitingGoal || 0),
              forms: Number(goalDoc?.formsGoal || 0),
              revenue: Number(goalDoc?.revenueGoal || 0)
            };
          } else if (type === "weekly") {
            goals = {
              calls: Number(goalDoc?.weeklyCallsGoal || 0),
              presentations: Number(goalDoc?.weeklyPresentationsGoal || 0),
              appointmentFixing: Number(
                goalDoc?.weeklyAppointmentFixingGoal || 0
              ),
              appointmentVisiting: Number(
                goalDoc?.weeklyAppointmentVisitingGoal || 0
              ),
              forms: Number(goalDoc?.weeklyFormsGoal || 0),
              revenue: Number(goalDoc?.weeklyRevenueGoal || 0)
            };
          } else if (type === "monthly") {
            goals = {
              calls: Number(goalDoc?.monthlyCallsGoal || 0),
              presentations: Number(goalDoc?.monthlyPresentationsGoal || 0),
              appointmentFixing: Number(
                goalDoc?.monthlyAppointmentFixingGoal || 0
              ),
              appointmentVisiting: Number(
                goalDoc?.monthlyAppointmentVisitingGoal || 0
              ),
              forms: Number(goalDoc?.monthlyFormsGoal || 0),
              revenue: Number(goalDoc?.monthlyRevenueGoal || 0)
            };
          } else if (type === "yearly") {
            goals = {
              calls: 0,
              presentations: 0,
              appointmentFixing: 0,
              appointmentVisiting: 0,
              forms: 0,
              revenue: 0
            };
          }

          const appointmentVisitingDetailsData =
            await PresentationDetail.find({

              $or: [
                {
                  userId:
                    employee.userId
                },
                {
                  visitedByBaId:
                    employee.userId
                }
              ],

              isVisitedAppointment:
                true,

              ...(type === "daily"
                ? {
                  visitedDate:
                    selectedDateString
                }

                : type === "weekly"
                  ? {
                    visitedDate: {
                      $gte:
                        weekStartString,

                      $lte:
                        weekEndString
                    }
                  }

                  : type === "monthly"
                    ? {
                      visitedDate: {
                        $regex:
                          `^${monthString}`
                      }
                    }

                    : type === "yearly"
                      ? {
                        visitedDate: {
                          $regex:
                            `^${selectedDate.getFullYear()}`
                        }
                      }

                      : {})
            });

          const results = {
            calls,
            presentations,
            appointmentFixing,
            appointmentVisiting,
            forms,
            revenue,
            profitSharing,

            callDetails,

            callRecords,

            tmcPresentationDetails,

            presentationDetails: addBaName(presentationDetails),

            appointmentFixingDetails: addBaName(
              presentationDetails.filter((item) => item.isAppointment === true)
            ),

            appointmentVisitingDetails: addBaName(appointmentVisitingDetailsData),

            formsDetails: addBaName(formsData),

            revenueDetails: addBaName(
              revenueBreakup.details.map((item) => ({
                ...item,
                totalRevenue: item.revenue,
                revenue: item.exGst
              }))
            )
          };

          metrics = {
            goals,
            results,
            goalLastUpdatedAt: goalDoc?.lastUpdatedAt || null,
            goalLastUpdatedBy: goalDoc?.lastUpdatedBy || null
          };

          score =
            calls * 1 +
            presentations * 2 +
            appointmentFixing * 3 +
            appointmentVisiting * 3 +
            forms * 5 +
            revenue / 1000;
        }

        // =========================
        // 📞 TELECALLER
        // =========================
        else if (role === "telecaller") {

          // -----------------------------------------
          // DATE FILTERS
          // -----------------------------------------

          let tmcFilter = {
            userId: employee.userId
          };

          let presentationFilter = {
            userId: employee.userId
          };

          let formFilter = {
            fixedByTelecallerId: employee.userId,
            dealSource: "telecaller"
          };


          if (type === "daily") {

            tmcFilter.date =
              selectedDateString;

            presentationFilter.date =
              selectedDateString;

            formFilter.date =
              selectedDateString;

          }

          else if (type === "weekly") {

            tmcFilter.date = {
              $gte: weekStartString,
              $lte: weekEndString
            };

            presentationFilter.date = {
              $gte: weekStartString,
              $lte: weekEndString
            };

            formFilter.date = {
              $gte: weekStartString,
              $lte: weekEndString
            };

          }

          else if (type === "monthly") {

            tmcFilter.date = {
              $regex: `^${monthString}`
            };

            presentationFilter.date = {
              $regex: `^${monthString}`
            };

            formFilter.date = {
              $regex: `^${monthString}`
            };

          }

          else if (type === "yearly") {

            const yearString =
              String(
                selectedDate.getFullYear()
              );

            tmcFilter.date = {
              $regex: `^${yearString}`
            };

            presentationFilter.date = {
              $regex: `^${yearString}`
            };

            formFilter.date = {
              $regex: `^${yearString}`
            };

          }


          // -----------------------------------------
          // TMC
          // -----------------------------------------

          const tmcLogs =
            await TmcLog.find(
              tmcFilter
            );


          const calls =
            tmcLogs.reduce(
              (sum, item) =>
                sum +
                (
                  Array.isArray(
                    item.calls
                  )
                    ? item.calls.filter(
                      (call) =>
                        call.status
                    ).length
                    : 0
                ),
              0
            );

          // -----------------------------------------
          // CALL DETAILS
          // -----------------------------------------

          const callDetails = {
            AP: 0,
            CBA: 0,
            CBP: 0,
            CCB: 0,
            NI: 0,
            CC: 0,
            NC: 0,
            NA: 0,
            P: 0,
            CTS_CLIENT: 0
          };


          const callRecords = [];

          const tmcPresentationDetails = [];


          tmcLogs.forEach(
            (log) => {

              if (
                Array.isArray(
                  log.calls
                )
              ) {

                log.calls.forEach(
                  (call) => {

                    if (
                      call.status &&
                      Object.prototype
                        .hasOwnProperty.call(
                          callDetails,
                          call.status
                        )
                    ) {
                      callDetails[
                        call.status
                      ] += 1;
                    }


                    callRecords.push({
                      _id:
                        `${log._id}-call-${call.callNumber}`,

                      logId:
                        log._id,

                      telecallerName:
                        employee.name || "-",

                      employeeName:
                        employee.name || "-",

                      date:
                        log.date || "",

                      callNumber:
                        call.callNumber,

                      businessName:
                        call.businessName || "",

                      status:
                        call.status || "",

                      respondedAt:
                        call.respondedAt || null,

                      notes:
                        call.notes || ""
                    });

                  }
                );

              }


              if (
                Array.isArray(
                  log.presentations
                )
              ) {

                log.presentations.forEach(
                  (presentation) => {

                    tmcPresentationDetails.push({
                      _id:
                        `${log._id}-presentation-${presentation.presentationNumber}`,

                      logId:
                        log._id,

                      telecallerName:
                        employee.name || "-",

                      employeeName:
                        employee.name || "-",

                      date:
                        log.date || "",

                      presentationNumber:
                        presentation.presentationNumber,

                      businessName:
                        presentation.businessName || "",

                      status:
                        presentation.status || "",

                      respondedAt:
                        presentation.respondedAt || null,

                      notes:
                        presentation.notes || ""
                    });

                  }
                );

              }

            }
          );


          // -----------------------------------------
          // PRESENTATIONS / APPOINTMENT FIXING
          // -----------------------------------------

          const presentationDetails =
            await PresentationDetail.find(
              presentationFilter
            );

          const presentations =
            presentationDetails.length;


          const appointmentFixing =
            presentationDetails.filter(
              (item) =>
                item.isAppointment === true
            ).length;


          const addTelecallerName =
            (items) =>
              items.map(
                (item) => {

                  const obj =
                    item.toObject
                      ? item.toObject()
                      : item;

                  return {
                    ...obj,

                    telecallerName:
                      employee.name,

                    employeeName:
                      employee.name
                  };

                }
              );


          // -----------------------------------------
          // TELECALLER APPOINTMENT VISITING
          // -----------------------------------------

          const visitingDateFilter =
            type === "daily"
              ? selectedDateString
              : type === "weekly"
                ? {
                  $gte: weekStartString,
                  $lte: weekEndString
                }
                : type === "monthly"
                  ? {
                    $regex: `^${monthString}`
                  }
                  : {
                    $regex: `^${selectedDate.getFullYear()}`
                  };

          const telecallerVisitedRecords =
            await PresentationDetail.find(
              buildAppointmentVisitFilter({
                userId: employee.userId,
                role: "telecaller",
                visitedDate: visitingDateFilter
              })
            ).populate(
              "visitedByBaId",
              "name"
            );

          const appointmentVisiting =
            telecallerVisitedRecords.length;

          const appointmentVisitingDetails =
            telecallerVisitedRecords.map((item) => ({
              ...item.toObject(),

              employeeName: employee.name,

              telecallerName: employee.name,

              visitingBaName:
                item.visitedByBaId?.name || "-"
            }));

          // -----------------------------------------
          // FORMS
          // -----------------------------------------

          const formsData =
            await FormDetail.find(
              formFilter
            );


          const forms =
            formsData.length;


          // -----------------------------------------
          // REVENUE
          //
          // Telecaller gets 100% Ex-GST performance
          // credit for Telecaller-owned deals.
          // -----------------------------------------

          const revenue =
            await getRevenueByPaymentDate({

              userId:
                employee.userId,

              exactDate:
                type === "daily"
                  ? selectedDateString
                  : "",

              startDate:
                type === "weekly"
                  ? weekStartString
                  : "",

              endDate:
                type === "weekly"
                  ? weekEndString
                  : "",

              monthPrefix:
                type === "monthly"
                  ? monthString
                  : "",

              yearPrefix:
                type === "yearly"
                  ? String(
                    selectedDate.getFullYear()
                  )
                  : "",

              creditRole:
                "telecaller",

              useRevenueCredit:
                true

            });


          /*
           * We use this only to build payment/detail
           * records for the Admin modal.
           *
           * Telecaller profit sharing is NOT shown.
           */

          const revenueBreakup =
            await getRevenueBreakupByPaymentDate({

              userId:
                employee.userId,

              exactDate:
                type === "daily"
                  ? selectedDateString
                  : "",

              startDate:
                type === "weekly"
                  ? weekStartString
                  : "",

              endDate:
                type === "weekly"
                  ? weekEndString
                  : "",

              monthPrefix:
                type === "monthly"
                  ? monthString
                  : "",

              yearPrefix:
                type === "yearly"
                  ? String(
                    selectedDate.getFullYear()
                  )
                  : "",
              creditRole:
                "telecaller",

              useRevenueCredit:
                true

            });


          // -----------------------------------------
          // GOALS
          // -----------------------------------------

          let goalDoc = null;


          if (type === "daily") {

            goalDoc =
              await GoalDetail.findOne({
                userId:
                  employee.userId,

                date:
                  selectedDateString,

                goalType:
                  "daily"
              });


            if (!goalDoc) {

              goalDoc =
                await GoalDetail.findOne({
                  userId:
                    employee.userId,

                  date:
                    selectedDateString,

                  goalType: {
                    $exists: false
                  }
                });

            }

          }


          else if (type === "weekly") {

            goalDoc =
              await GoalDetail.findOne({
                userId:
                  employee.userId,

                date:
                  weekStartString,

                goalType:
                  "weekly"
              });


            if (!goalDoc) {

              goalDoc =
                await GoalDetail.findOne({
                  userId:
                    employee.userId,

                  date: {
                    $gte:
                      weekStartString,

                    $lte:
                      weekEndString
                  },

                  goalType: {
                    $exists: false
                  }
                }).sort({
                  date: -1
                });

            }

          }


          else if (type === "monthly") {

            goalDoc =
              await GoalDetail.findOne({
                userId:
                  employee.userId,

                date:
                  `${monthString}-01`,

                goalType:
                  "monthly"
              });


            if (!goalDoc) {

              goalDoc =
                await GoalDetail.findOne({
                  userId:
                    employee.userId,

                  date: {
                    $regex:
                      `^${monthString}`
                  },

                  goalType: {
                    $exists: false
                  }
                }).sort({
                  date: -1
                });

            }

          }


          // -----------------------------------------
          // TELECALLER GOALS
          // -----------------------------------------


          let goals = {
            calls: 0,
            presentations: 0,
            appointmentFixing: 0,
            appointmentVisiting: 0,
            forms: 0,
            revenue: 0
          };



          if (type === "daily") {

            goals = {
              calls:
                Number(
                  goalDoc
                    ?.dailyCallsGoal ||
                  0
                ),

              presentations:
                Number(
                  goalDoc
                    ?.dailyPresentationsGoal ||
                  0
                ),


              appointmentFixing:
                Number(
                  goalDoc
                    ?.appointmentFixingGoal ||
                  0
                ),

              appointmentVisiting:
                Number(
                  goalDoc?.appointmentVisitingGoal || 0
                ),

              forms:

                Number(
                  goalDoc
                    ?.formsGoal ||
                  0
                ),

              revenue:
                Number(
                  goalDoc
                    ?.revenueGoal ||
                  0
                )
            };

          }


          else if (type === "weekly") {

            goals = {
              calls:
                Number(
                  goalDoc
                    ?.weeklyCallsGoal ||
                  0
                ),

              presentations:
                Number(
                  goalDoc
                    ?.weeklyPresentationsGoal ||
                  0
                ),


              appointmentFixing:
                Number(
                  goalDoc
                    ?.weeklyAppointmentFixingGoal ||
                  0
                ),

              appointmentVisiting:
                Number(
                  goalDoc?.weeklyAppointmentVisitingGoal || 0
                ),

              forms:

                Number(
                  goalDoc
                    ?.weeklyFormsGoal ||
                  0
                ),

              revenue:
                Number(
                  goalDoc
                    ?.weeklyRevenueGoal ||
                  0
                )
            };

          }


          else if (type === "monthly") {

            goals = {
              calls:
                Number(
                  goalDoc
                    ?.monthlyCallsGoal ||
                  0
                ),

              presentations:
                Number(
                  goalDoc
                    ?.monthlyPresentationsGoal ||
                  0
                ),


              appointmentFixing:
                Number(
                  goalDoc
                    ?.monthlyAppointmentFixingGoal ||
                  0
                ),

              appointmentVisiting:
                Number(
                  goalDoc?.monthlyAppointmentVisitingGoal || 0
                ),

              forms:

                Number(
                  goalDoc
                    ?.monthlyFormsGoal ||
                  0
                ),

              revenue:
                Number(
                  goalDoc
                    ?.monthlyRevenueGoal ||
                  0
                )
            };

          }


          // -----------------------------------------
          // RESULTS
          // -----------------------------------------

          const results = {

            calls,

            presentations,

            appointmentFixing,

            appointmentVisiting,

            forms,

            revenue,

            callDetails,

            callRecords,

            tmcPresentationDetails,

            presentationDetails:
              addTelecallerName(
                presentationDetails
              ),



            appointmentFixingDetails:
              addTelecallerName(
                presentationDetails.filter(
                  (item) =>
                    item.isAppointment === true
                )
              ),

            appointmentVisitingDetails,

            formsDetails:

              addTelecallerName(
                formsData
              ),


            revenueDetails:
              (
                revenueBreakup.details || []
              ).map(
                (item) => ({
                  ...item,

                  telecallerName:
                    employee.name,

                  employeeName:
                    employee.name,

                  totalRevenue:
                    item.revenue,

                  revenue:
                    item.exGst,

                  /*
                   * Telecaller has no
                   * profit-sharing entitlement.
                   */
                  profitSharing:
                    0
                })
              )

          };


          metrics = {

            goals,

            results,

            goalLastUpdatedAt:
              goalDoc
                ?.lastUpdatedAt ||
              null,

            goalLastUpdatedBy:
              goalDoc
                ?.lastUpdatedBy ||
              null

          };


          score =
            calls * 1 +
            presentations * 2 +
            appointmentFixing * 3 +
            appointmentVisiting * 3 +
            forms * 5 +
            revenue / 1000;
        }

        // =========================
        // 🔵 CRM
        // =========================
        else if (role === "crm") {
          /*
           * Existing automatic CRM work
           * metrics are retained internally
           * for the performance score.
           */
          const filter = {
            updatedBy:
              employee.userId,

            createdAt: {
              $gte: startDate,
              $lte: endDate
            }
          };

          const contactUpdates =
            await ContactNumberUpdate.countDocuments(
              filter
            );

          const gmbUpdates =
            await GmbProfileUpdate.countDocuments(
              filter
            );

          const optimizations =
            await OptimizationUpdate.countDocuments(
              filter
            );

          const reviewReplies =
            await ReviewReplyUpdate.countDocuments(
              filter
            );

          const pageHandling =
            await PageHandlingUpdate.countDocuments(
              filter
            );

          const photoshoots =
            await PhotoshootUpdate.countDocuments(
              {
                ...filter,
                status: "Done"
              }
            );

          const suspendedFixes =
            await SuspendedPageUpdate.countDocuments(
              filter
            );

          /*
           * =================================
           * FIND CRM GOAL DOCUMENT
           * =================================
           */
          let crmGoalDoc = null;

          if (type === "daily") {
            crmGoalDoc =
              await CrmGoalResult.findOne({
                userId:
                  employee.userId,

                goalType:
                  "daily",

                date:
                  selectedDateString
              });
          }

          if (type === "weekly") {
            /*
             * Correct/new weekly record:
             * Monday.
             */
            crmGoalDoc =
              await CrmGoalResult.findOne({
                userId:
                  employee.userId,

                goalType:
                  "weekly",

                date:
                  weekStartString
              });

            /*
             * Older weekly records.
             */
            if (!crmGoalDoc) {
              crmGoalDoc =
                await CrmGoalResult.findOne({
                  userId:
                    employee.userId,

                  goalType:
                    "weekly",

                  date: {
                    $gte:
                      weekStartString,

                    $lte:
                      weekEndString
                  }
                }).sort({
                  lastUpdatedAt: -1,
                  updatedAt: -1
                });
            }
          }

          if (type === "monthly") {
            const monthGoalDate =
              `${monthString}-01`;

            crmGoalDoc =
              await CrmGoalResult.findOne({
                userId:
                  employee.userId,

                goalType:
                  "monthly",

                date:
                  monthGoalDate
              });

            /*
             * Older monthly records.
             */
            if (!crmGoalDoc) {
              crmGoalDoc =
                await CrmGoalResult.findOne({
                  userId:
                    employee.userId,

                  goalType:
                    "monthly",

                  date: {
                    $regex:
                      `^${monthString}`
                  }
                }).sort({
                  lastUpdatedAt: -1,
                  updatedAt: -1
                });
            }
          }

          /*
           * =================================
           * CALCULATE CRM RESULTS FROM
           * DAILY CRM GOAL/RESULT RECORDS
           * =================================
           */
          let dailyResultFilter = {
            userId:
              employee.userId,

            goalType:
              "daily"
          };

          if (type === "daily") {
            dailyResultFilter.date =
              selectedDateString;
          }

          if (type === "weekly") {
            dailyResultFilter.date = {
              $gte:
                weekStartString,

              $lte:
                weekEndString
            };
          }

          if (type === "monthly") {
            dailyResultFilter.date = {
              $regex:
                `^${monthString}`
            };
          }

          if (type === "yearly") {
            const yearString =
              String(
                selectedDate.getFullYear()
              );

            dailyResultFilter.date = {
              $regex:
                `^${yearString}`
            };
          }

          const dailyResultDocs =
            await CrmGoalResult.find(
              dailyResultFilter
            )
              .select(
                "date results"
              )
              .lean();

          const calculatedCrmResults =
            sumCrmDailyResults(
              dailyResultDocs
            );

          /*
           * Admin page now receives:
           *
           * Goals = manually entered goal
           * Results = calculated from
           *           daily results.
           */
          metrics = {
            contactUpdates,
            gmbUpdates,
            posters:
              optimizations,

            reviewReplies:
              Number(
                reviewReplies || 0
              ),

            pageHandling,
            photoshoots,
            suspendedFixes,

            crmGoals:
              crmGoalDoc?.goals ||
              {},

            crmResults:
              calculatedCrmResults,

            goalLastUpdatedAt:
              crmGoalDoc
                ?.lastUpdatedAt ||
              null,

            goalLastUpdatedBy:
              crmGoalDoc
                ?.lastUpdatedBy ||
              null
          };

          /*
           * Existing score logic remains
           * unchanged.
           */
          score =
            contactUpdates * 2 +
            gmbUpdates * 3 +
            optimizations * 5 +
            reviewReplies * 3 +
            pageHandling * 2 +
            photoshoots * 4 +
            suspendedFixes * 3;
        }

        // =========================
        // 🟡 HR
        // =========================
        else if (role === "hr") {
          let goalDate = selectedDateString;

          if (type === "weekly") {
            goalDate = weekStartString;
          }

          if (type === "monthly") {
            goalDate = `${monthString}-01`;
          }

          const hrGoalDoc =
            type === "yearly"
              ? null
              : await HrGoalDetail.findOne({
                userId: employee.userId,
                date: goalDate,
                goalType: type
              });

          let hrCallFilter = {
            userId: employee.userId
          };

          if (type === "daily") {
            hrCallFilter.date = selectedDateString;
          } else if (type === "weekly") {
            hrCallFilter.date = {
              $gte: weekStartString,
              $lte: weekEndString
            };
          } else if (type === "monthly") {
            hrCallFilter.date = {
              $regex: `^${monthString}`
            };
          } else if (type === "yearly") {
            const yearString = `${selectedDate.getFullYear()}`;
            hrCallFilter.date = {
              $regex: `^${yearString}`
            };
          }

          const hrCallLogs = await HrCallLog.find(hrCallFilter);

          const calls = hrCallLogs.reduce(
            (sum, item) =>
              sum +
              (Array.isArray(item.calls)
                ? item.calls.filter((call) => call.status).length
                : 0),
            0
          );

          let pipelineDateFilter = {};

          if (type === "daily") {
            pipelineDateFilter = {
              updatedAt: {
                $gte: new Date(`${selectedDateString}T00:00:00.000Z`),
                $lte: new Date(`${selectedDateString}T23:59:59.999Z`)
              }
            };
          } else if (type === "weekly") {
            pipelineDateFilter = {
              updatedAt: {
                $gte: new Date(`${weekStartString}T00:00:00.000Z`),
                $lte: new Date(`${weekEndString}T23:59:59.999Z`)
              }
            };
          } else if (type === "monthly") {
            pipelineDateFilter = {
              updatedAt: {
                $gte: new Date(`${monthString}-01T00:00:00.000Z`),
                $lte: new Date(
                  selectedDate.getFullYear(),
                  selectedDate.getMonth() + 1,
                  0,
                  23,
                  59,
                  59,
                  999
                )
              }
            };
          } else if (type === "yearly") {
            pipelineDateFilter = {
              updatedAt: {
                $gte: new Date(`${selectedDate.getFullYear()}-01-01T00:00:00.000Z`),
                $lte: new Date(`${selectedDate.getFullYear()}-12-31T23:59:59.999Z`)
              }
            };
          }

          const resumes = await HrCandidatePipeline.countDocuments({
            resumeGot: "Yes",
            ...pipelineDateFilter
          });

          let interviewDateFilter = {};

          if (type === "daily") {
            interviewDateFilter = {
              interviewDate: selectedDateString
            };
          } else if (type === "weekly") {
            interviewDateFilter = {
              interviewDate: {
                $gte: weekStartString,
                $lte: weekEndString
              }
            };
          } else if (type === "monthly") {
            interviewDateFilter = {
              interviewDate: {
                $regex: `^${monthString}`
              }
            };
          } else if (type === "yearly") {
            const yearString = `${selectedDate.getFullYear()}`;
            interviewDateFilter = {
              interviewDate: {
                $regex: `^${yearString}`
              }
            };
          }

          const schedulingInterview =
            await HrCandidatePipeline.countDocuments({
              interview: true,
              interviewDate: { $ne: "" },
              ...interviewDateFilter
            });

          let hrGoals = {
            calls: 0,
            resumes: 0,
            schedulingInterview: 0,
            dataSourcing: 0
          };

          let dataSourcingResult = 0;

          if (type === "daily") {
            hrGoals = {
              calls: Number(hrGoalDoc?.dailyCallsGoal || 0),
              resumes: Number(hrGoalDoc?.dailyResumesGoal || 0),
              schedulingInterview: Number(
                hrGoalDoc?.dailySchedulingInterviewGoal || 0
              ),
              dataSourcing: Number(hrGoalDoc?.dailyDataSourcingGoal || 0)
            };

            dataSourcingResult = Number(hrGoalDoc?.dailyDataSourcingResult || 0);
          } else if (type === "weekly") {
            hrGoals = {
              calls: Number(hrGoalDoc?.weeklyCallsGoal || 0),
              resumes: Number(hrGoalDoc?.weeklyResumesGoal || 0),
              schedulingInterview: Number(
                hrGoalDoc?.weeklySchedulingInterviewGoal || 0
              ),
              dataSourcing: Number(hrGoalDoc?.weeklyDataSourcingGoal || 0)
            };

            dataSourcingResult = Number(hrGoalDoc?.weeklyDataSourcingResult || 0);
          } else if (type === "monthly") {
            hrGoals = {
              calls: Number(hrGoalDoc?.monthlyCallsGoal || 0),
              resumes: Number(hrGoalDoc?.monthlyResumesGoal || 0),
              schedulingInterview: Number(
                hrGoalDoc?.monthlySchedulingInterviewGoal || 0
              ),
              dataSourcing: Number(hrGoalDoc?.monthlyDataSourcingGoal || 0)
            };

            dataSourcingResult = Number(hrGoalDoc?.monthlyDataSourcingResult || 0);
          }

          const hrResults = {
            calls,
            resumes,
            schedulingInterview,
            dataSourcing: dataSourcingResult
          };

          const attendance = await Attendance.find({
            employeeId: employee.employeeId,
            createdAt: { $gte: startDate, $lte: endDate }
          });

          const presentDays = attendance.filter(
            (a) => a.status === "Present"
          ).length;

          const absentDays = attendance.filter(
            (a) => a.status === "Absent"
          ).length;

          metrics = {
            presentDays,
            absentDays,
            hrGoals,
            hrResults,
            goalLastUpdatedAt: hrGoalDoc?.lastUpdatedAt || null,
            goalLastUpdatedBy: hrGoalDoc?.lastUpdatedBy || null
          };

          score =
            calls * 1 +
            resumes * 3 +
            schedulingInterview * 4 +
            dataSourcingResult * 1 +
            presentDays * 5 -
            absentDays * 2;
        }

        // =========================
        // 🟣 WEBSITE DEVELOPER
        // =========================
        else if (role === "websiteDeveloper") {
          const projects = await WebsiteProjectPlanner.find({
            assignedTo: employee.userId,
            createdAt: { $gte: startDate, $lte: endDate }
          });

          const totalProjects = projects.length;

          const completedProjects = projects.filter(
            (p) => new Date(p.endDate) < new Date()
          ).length;

          const ongoingProjects = totalProjects - completedProjects;

          metrics = {
            totalProjects,
            completedProjects,
            ongoingProjects
          };

          score = completedProjects * 10 + ongoingProjects * 3;
        }

        // =========================
        // 🟠 DIGITAL MARKETING
        // =========================
        else if (role === "digitalMarketing") {
          const campaigns = await DigitalMarketingPlanner.find({
            assignedTo: employee.userId,
            createdAt: { $gte: startDate, $lte: endDate }
          });

          const totalCampaigns = campaigns.length;

          const postersDone = campaigns.reduce(
            (sum, c) => sum + (c.posterImagesDone || 0),
            0
          );

          const reelsDone = campaigns.reduce(
            (sum, c) => sum + (c.reelsDone || 0),
            0
          );

          const activeAds = campaigns.filter(
            (c) =>
              c.googleAdsCampaignStatus === "Active" ||
              c.metaAdsCampaignStatus === "Active"
          ).length;

          metrics = {
            totalCampaigns,
            postersDone,
            reelsDone,
            activeAds
          };

          score = postersDone * 2 + reelsDone * 3 + activeAds * 5;
        }

        return {
          employeeId: employee.employeeId,
          userId: employee.userId,
          name: employee.name,
          role,
          status: employee.status || "active",
          metrics,
          score: Math.round(score)
        };
      })
    );

    res.status(200).json(performanceData);
  } catch (error) {
    console.error("Admin performance error:", error);
    res.status(500).json({ message: error.message });
  }
};

export const getAdminPerformanceChart = async (req, res) => {
  try {
    const { userId, type, date, entity } = req.query;

    if (!userId || !type || !date || !entity) {
      return res.status(400).json({
        message: "userId, type, date, and entity are required"
      });
    }

    if (!["weekly", "monthly"].includes(type)) {
      return res.status(400).json({
        message: "Chart is available only for weekly and monthly"
      });
    }

    const selectedDate = new Date(date);
    const { startDate } = getDateRange(type, date);

    const employee =
      await EmployeeDetail.findOne({
        userId
      })
        .select("role name employeeId")
        .lean();

    if (!employee) {
      return res.status(404).json({
        message: "Employee not found"
      });
    }

    const isTelecaller =
      employee.role === "telecaller";

    const revenueCreditRole =
      isTelecaller
        ? "telecaller"
        : "ba";

    const formatEntityResult = async (entityName, fromDate, toDate) => {
      const fromString = formatDate(fromDate);
      const toString = formatDate(toDate);

      if (entityName === "calls") {
        const tmcLogs = await TmcLog.find({
          userId,
          date: { $gte: fromString, $lte: toString }
        });

        return tmcLogs.reduce(
          (sum, item) =>
            sum +
            (
              Array.isArray(item.calls)
                ? item.calls.filter(
                  (call) => call.status
                ).length
                : 0
            ),
          0
        );
      }

      if (entityName === "presentations") {

        return await PresentationDetail.countDocuments({
          userId,

          date: {
            $gte:
              fromString,

            $lte:
              toString
          }
        });
      }

      if (entityName === "appointmentFixing") {
        const presentationDetails = await PresentationDetail.find({
          userId,
          date: { $gte: fromString, $lte: toString }
        });

        return presentationDetails.filter(
          (item) => item.isAppointment === true
        ).length;
      }


      if (entityName === "appointmentVisiting") {

        return await PresentationDetail.countDocuments(
          buildAppointmentVisitFilter({
            userId,
            role:
              isTelecaller
                ? "telecaller"
                : "ba",

            visitedDate: {
              $gte: fromString,
              $lte: toString
            }
          })
        );

      }


      if (entityName === "forms") {

        const formsData =
          await FormDetail.find({

            ...(isTelecaller
              ? {
                fixedByTelecallerId:
                  userId,

                dealSource:
                  "telecaller"
              }
              : {
                userId
              }),

            date: {
              $gte: fromString,
              $lte: toString
            }

          });

        return formsData.length;
      }
      if (entityName === "revenue") {

        return await getRevenueByPaymentDate({

          userId,

          startDate:
            fromString,

          endDate:
            toString,

          creditRole:
            revenueCreditRole,

          useRevenueCredit:
            true

        });
      }

      return 0;
    };

    const formatEntityGoal = async (entityName, fromDate, mode) => {

      const fromString = formatDate(fromDate);

      const getGoalValue = (doc, entity) => {
        if (!doc) return 0;

        if (entity === "calls") return Number(doc.weeklyCallsGoal || 0);
        if (entity === "presentations") return Number(doc.weeklyPresentationsGoal || 0);
        if (entity === "appointmentFixing") return Number(doc.weeklyAppointmentFixingGoal || 0);
        if (entity === "appointmentVisiting") return Number(doc.weeklyAppointmentVisitingGoal || 0);
        if (entity === "forms") return Number(doc.weeklyFormsGoal || 0);
        if (entity === "revenue") return Number(doc.weeklyRevenueGoal || 0);

        return 0;
      };

      const getDailyGoalValue = (doc, entity) => {
        if (!doc) return 0;

        if (entity === "calls") return Number(doc.dailyCallsGoal || 0);
        if (entity === "presentations") return Number(doc.dailyPresentationsGoal || 0);
        if (entity === "appointmentFixing") return Number(doc.appointmentFixingGoal || 0);
        if (entity === "appointmentVisiting") return Number(doc.appointmentVisitingGoal || 0);
        if (entity === "forms") return Number(doc.formsGoal || 0);
        if (entity === "revenue") return Number(doc.revenueGoal || 0);

        return 0;
      };

      if (mode === "weekly") {
        const dailyGoalDoc = await GoalDetail.findOne({
          userId,
          date: fromString,
          goalType: "daily"
        });

        const dailyGoal = getDailyGoalValue(dailyGoalDoc, entityName);

        if (dailyGoalDoc) {
          return dailyGoal;
        }

        const weekStartString = formatDate(startDate);

        const weeklyGoalDoc = await GoalDetail.findOne({
          userId,
          date: weekStartString,
          goalType: "weekly"
        });

        const weeklyGoal = getGoalValue(weeklyGoalDoc, entityName);

        return weeklyGoal > 0 ? Math.ceil(weeklyGoal / 6) : 0;
      }

      if (mode === "monthly") {
        const { startDate: realWeekStart } = getDateRange("weekly", fromString);
        const realWeekStartString = formatDate(realWeekStart);

        const weeklyGoalDoc = await GoalDetail.findOne({
          userId,
          date: realWeekStartString,
          goalType: "weekly"
        });

        return getGoalValue(weeklyGoalDoc, entityName);
      }

      return 0;
    };

    let chartData = [];

    if (type === "weekly") {
      chartData.push({
        label: "Day 0",
        goal: 0,
        result: 0
      });

      for (let i = 0; i < 6; i++) {
        const dayStart = new Date(startDate);
        dayStart.setDate(startDate.getDate() + i);

        const result = await formatEntityResult(entity, dayStart, dayStart);
        const goal = await formatEntityGoal(entity, dayStart, "weekly");

        chartData.push({
          label: `Day ${i + 1}`,
          result,
          goal
        });
      }
    }

    if (type === "monthly") {
      const year = selectedDate.getFullYear();
      const month = selectedDate.getMonth();

      const monthStart = new Date(year, month, 1);
      monthStart.setHours(0, 0, 0, 0);

      const monthEnd = new Date(year, month + 1, 0);
      monthEnd.setHours(23, 59, 59, 999);

      chartData.push({
        label: "Week 0",
        goal: 0,
        result: 0
      });

      let currentDate = new Date(monthStart);
      let weekNumber = 1;

      while (currentDate <= monthEnd) {
        const { startDate: realWeekStart, endDate: realWeekEnd } =
          getDateRange("weekly", formatDate(currentDate));

        const resultStart = realWeekStart < monthStart ? monthStart : realWeekStart;
        const resultEnd = realWeekEnd > monthEnd ? monthEnd : realWeekEnd;

        const result = await formatEntityResult(entity, resultStart, resultEnd);
        const goalDateForChart =
          realWeekStart < monthStart ? monthStart : realWeekStart;

        const goal = await formatEntityGoal(entity, goalDateForChart, "monthly");

        chartData.push({
          label: `Week ${weekNumber}`,
          goal,
          result
        });

        currentDate = new Date(realWeekEnd);
        currentDate.setDate(currentDate.getDate() + 1);
        currentDate.setHours(0, 0, 0, 0);

        weekNumber++;
      }
    }

    res.status(200).json(chartData);
  } catch (error) {
    console.error("Admin performance chart error:", error);
    res.status(500).json({ message: error.message });
  }
};

export const getAdminGoalDetails = async (req, res) => {
  try {
    const {
      type,
      date,
      entity,
      userId
    } = req.query;

    if (
      !type ||
      !date ||
      !entity
    ) {
      return res.status(400).json({
        message:
          "type, date and entity are required"
      });
    }

    const selectedDate =
      new Date(date);

    const {
      startDate
    } = getDateRange(
      type,
      date
    );

    let goalDate = "";

    if (type === "daily") {
      goalDate =
        formatDate(
          selectedDate
        );
    }

    if (type === "weekly") {
      goalDate =
        formatDate(
          startDate
        );
    }

    if (type === "monthly") {
      goalDate =
        `${selectedDate.getFullYear()}-${String(
          selectedDate.getMonth() + 1
        ).padStart(2, "0")}-01`;
    }

    if (type === "yearly") {
      return res
        .status(200)
        .json([]);
    }


    /*
     * Appointment Visiting belongs
     * only to BA.
     *
     * All other sales goals can belong
     * to BA or Telecaller.
     */
    const allowedRoles = [
      "ba",
      "telecaller"
    ];


    const employees =
      await EmployeeDetail.find({
        role: {
          $in:
            allowedRoles
        },

        userId: {
          $exists: true,
          $ne: null
        },

        ...(userId
          ? {
            userId
          }
          : {})
      });


    const employeeUserIds =
      employees.map(
        (employee) =>
          employee.userId
      );


    const goals =
      await GoalDetail.find({
        userId: {
          $in:
            employeeUserIds
        },

        date:
          goalDate,

        goalType:
          type
      });



    const getGoalValue = (
      goal,
      employeeRole
    ) => {



      if (type === "daily") {

        if (
          entity === "calls"
        ) {
          return (
            goal.dailyCallsGoal ||
            0
          );
        }

        if (
          entity ===
          "presentations"
        ) {
          return (
            goal.dailyPresentationsGoal ||
            0
          );
        }

        if (
          entity ===
          "appointmentFixing"
        ) {
          return (
            goal.appointmentFixingGoal ||
            0
          );
        }

        if (
          entity ===
          "appointmentVisiting"
        ) {
          return (
            goal.appointmentVisitingGoal ||
            0
          );
        }

        if (
          entity === "forms"
        ) {
          return (
            goal.formsGoal ||
            0
          );
        }

        if (
          entity === "revenue"
        ) {
          return (
            goal.revenueGoal ||
            0
          );
        }

      }


      if (type === "weekly") {

        if (
          entity === "calls"
        ) {
          return (
            goal.weeklyCallsGoal ||
            0
          );
        }

        if (
          entity ===
          "presentations"
        ) {
          return (
            goal.weeklyPresentationsGoal ||
            0
          );
        }

        if (
          entity ===
          "appointmentFixing"
        ) {
          return (
            goal.weeklyAppointmentFixingGoal ||
            0
          );
        }

        if (
          entity ===
          "appointmentVisiting"
        ) {
          return (
            goal.weeklyAppointmentVisitingGoal ||
            0
          );
        }

        if (
          entity === "forms"
        ) {
          return (
            goal.weeklyFormsGoal ||
            0
          );
        }

        if (
          entity === "revenue"
        ) {
          return (
            goal.weeklyRevenueGoal ||
            0
          );
        }

      }


      if (type === "monthly") {

        if (
          entity === "calls"
        ) {
          return (
            goal.monthlyCallsGoal ||
            0
          );
        }

        if (
          entity ===
          "presentations"
        ) {
          return (
            goal.monthlyPresentationsGoal ||
            0
          );
        }

        if (
          entity ===
          "appointmentFixing"
        ) {
          return (
            goal.monthlyAppointmentFixingGoal ||
            0
          );
        }

        if (
          entity ===
          "appointmentVisiting"
        ) {
          return (
            goal.monthlyAppointmentVisitingGoal ||
            0
          );
        }

        if (
          entity === "forms"
        ) {
          return (
            goal.monthlyFormsGoal ||
            0
          );
        }

        if (
          entity === "revenue"
        ) {
          return (
            goal.monthlyRevenueGoal ||
            0
          );
        }

      }

      return 0;
    };


    const result =
      goals.map(
        (goal) => {

          const employee =
            employees.find(
              (item) =>
                item.userId
                  .toString() ===
                goal.userId
                  .toString()
            );


          return {
            _id:
              goal._id,

            employeeName:
              employee?.name ||
              "-",

            /*
             * Keep baName temporarily
             * so existing frontend does
             * not break before we update it.
             */
            baName:
              employee?.name ||
              "-",

            employeeId:
              employee?.employeeId ||
              "-",

            role:
              employee?.role ||
              "",

            goalValue:
              Number(
                getGoalValue(
                  goal,
                  employee?.role
                ) || 0
              ),

            goalType:
              goal.goalType,

            date:
              goal.date,

            lastUpdatedAt:
              goal.lastUpdatedAt
          };

        }
      );


    res
      .status(200)
      .json(result);

  } catch (error) {

    console.error(
      "Admin goal details error:",
      error
    );

    res.status(500).json({
      message:
        error.message
    });

  }
};