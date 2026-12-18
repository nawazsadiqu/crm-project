import mongoose from "mongoose";
import FormDetail from "../models/FormDetail.js";
import FormApprovalRequest from "../models/FormApprovalRequest.js";
import EmployeeDetail from "../models/EmployeeDetail.js";
import User from "../models/User.js";
import PresentationDetail from "../models/PresentationDetail.js";
import sendEmail from "../utils/sendEmail.js";
import { encryptCredential } from "../utils/credentialEncryption.js";

// =============================
// 🔥 SERVICE TIMELINE LOGIC
// =============================
const getServiceTimelineLines = (services = []) => {
  const lines = [];
  const lowerServices = services.map((s) => s.toLowerCase());

  // PHOTOSHOOT
  if (lowerServices.some((s) => s.includes("photo"))) {
    lines.push(
      "Within 7 working days, you will receive a confirmation call regarding the photoshoot date."
    );
    lines.push(
      "Within 15 working days, your photoshoot process will be completed."
    );
    lines.push(
      "Within 21 working days, the photoshoot will be published on your Google Business Profile."
    );
  }

  // OPTIMIZATION
  if (lowerServices.some((s) => s.includes("optimiz"))) {
    lines.push(
      "The optimization process will be completed within 20-25 working days."
    );
  }

  // CONTACT NUMBER
  if (lowerServices.some((s) => s.includes("contact"))) {
    lines.push(
      "The contact number update process will be completed within 21 working days."
    );
  }

  return lines;
};

const escapeRegex = (value = "") => {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

const getExactCaseInsensitiveRegex = (value = "") => {
  return new RegExp(`^${escapeRegex(value.trim())}$`, "i");
};

// Google Maps Place URL validation for new forms only.
const isValidGoogleMapsPlaceLink = (value) => {
  return /^https:\/\/www\.google\.com\/maps\/place\/[^/?#\s]+/i.test(
    String(value || "").trim()
  );
};

const mergeUnique = (...arrays) => {
  return [...new Set(arrays.flat().filter(Boolean))];
};

const buildServiceList = (record) => {
  return [
    ...(Array.isArray(record.googleServices) ? record.googleServices : []),
    ...(record.googleServicesOther ? [record.googleServicesOther] : []),
    ...(Array.isArray(record.otherServices) ? record.otherServices : []),
    ...(record.otherServicesOther ? [record.otherServicesOther] : [])
  ];
};

const ACCESS_REQUIRED_GOOGLE_SERVICES = [
  "GMB Profile",
  "Suspended Page",
  "Contact Number",
];

const requiresGoogleAccess = (
  serviceCategory,
  googleServices = []
) => {
  if (
    serviceCategory !== "googleServices"
  ) {
    return false;
  }

  return ACCESS_REQUIRED_GOOGLE_SERVICES.some(
    (service) =>
      googleServices.includes(service)
  );
};

export const getFormDetailsByMonth = async (
  req,
  res
) => {
  try {
    const { month } = req.query;

    if (!month) {
      return res.status(400).json({
        message: "Month is required"
      });
    }

    /*
      Return forms when either:

      1. The original payment was made
        during the selected month.

      2. An additional installment was
        made during the selected month.
    */
    const records =
      await FormDetail.find({
        userId: req.user.id,

        $or: [
          {
            date: {
              $regex: `^${month}`
            }
          },
          {
            "paymentHistory.paymentDate": {
              $regex: `^${month}`
            }
          }
        ]
      })
        .select("+accessPasswordEncrypted")
        .sort({
          date: -1,
          createdAt: -1
        })
        .lean();

    const monthlyRecords = records.map(
      (record) => {
        /*
          First/original payment belongs to
          the month stored in record.date.
        */

        const allPaymentHistory =
          Array.isArray(record.paymentHistory)
            ? record.paymentHistory
            : [];

        const historicalPaymentTotal =
          allPaymentHistory.reduce(
            (sum, payment) =>
              sum + Number(payment.amount || 0),
            0
          );

        const initialPaymentAmount =
          Number(record.amountReceivedNow) > 0
            ? Number(record.amountReceivedNow)
            : Math.max(
              Number(record.revenue || 0) -
              historicalPaymentTotal,
              0
            );

        const originalPaymentAmount =
          String(record.date || "").startsWith(month)
            ? initialPaymentAmount
            : 0;


        /*
          Only installments whose paymentDate
          belongs to the selected month.
        */
        const monthlyPaymentHistory =
          Array.isArray(
            record.paymentHistory
          )
            ? record.paymentHistory.filter(
              (payment) =>
                String(
                  payment.paymentDate || ""
                ).startsWith(month)
            )
            : [];

        const additionalPaymentAmount =
          monthlyPaymentHistory.reduce(
            (sum, payment) =>
              sum +
              Number(
                payment.amount || 0
              ),
            0
          );

        const monthlyRevenue =
          originalPaymentAmount +
          additionalPaymentAmount;

        const monthlyExGst = Number(
          (
            monthlyRevenue / 1.18
          ).toFixed(2)
        );


        const profitPercentage =
          record.serviceCategory === "googleServices" ||
            (
              Array.isArray(record.googleServices) &&
              record.googleServices.length > 0
            )
            ? 0.30
            : 0.20;


        const monthlyProfitSharing =
          Number(
            (
              monthlyExGst *
              profitPercentage
            ).toFixed(2)
          );

        const {
          accessPasswordEncrypted,
          ...safeRecord
        } = record;

        return {
          ...safeRecord,

          hasAccessPassword:
            Boolean(accessPasswordEncrypted),

          /*
            These values are only for the
            selected month's totals.
          */
          monthlyRevenue,

          monthlyExGst,

          monthlyProfitSharing,

          monthlyPaymentHistory
        };
      }
    );

    res.status(200).json(
      monthlyRecords
    );
  } catch (error) {
    console.error(
      "getFormDetailsByMonth error:",
      error
    );

    res.status(500).json({
      message: error.message
    });
  }
};

export const getActiveBasForTelecaller = async (req, res) => {
  try {
    if (req.user?.role !== "telecaller") {
      return res.status(403).json({
        message: "Only Telecallers can access the active BA list"
      });
    }

    // Only active login accounts with BA role
    const baUsers = await User.find({
      role: "ba",
      isActive: true
    })
      .select("_id name email")
      .sort({ name: 1 })
      .lean();

    const employeeProfiles = await EmployeeDetail.find({
      userId: {
        $in: baUsers.map((user) => user._id)
      }
    })
      .select("userId name employeeId status")
      .lean();

    const profileMap = new Map(
      employeeProfiles.map((profile) => [
        String(profile.userId),
        profile
      ])
    );

    const activeBas = baUsers
      // Exclude employees marked inactive by HR
      .filter((user) => {
        const profile = profileMap.get(String(user._id));

        return profile?.status !== "inactive";
      })
      .map((user) => {
        const profile = profileMap.get(String(user._id));

        return {
          userId: String(user._id),
          name:
            user.name ||
            profile?.name ||
            user.email ||
            "Unnamed BA",
          employeeId: profile?.employeeId || ""
        };
      });

    return res.status(200).json(activeBas);

  } catch (error) {
    console.error("getActiveBasForTelecaller error:", error);

    return res.status(500).json({
      message: "Failed to load active BA employees"
    });
  }
};


export const getTelecallerFormsClosedByBa = async (req, res) => {
  try {
    if (req.user?.role !== "ba") {
      return res.status(403).json({
        message: "Only Business Associates can access this list"
      });
    }

    const month = String(req.query.month || "");

    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      return res.status(400).json({
        message: "A valid YYYY-MM month is required"
      });
    }

    // Only Telecaller forms attributed to the logged-in BA.
    // parentFormId: null also matches legacy records
    // where the field does not exist.
    const forms = await FormDetail.find({
      dealSource: "telecaller",
      closedByBaId: req.user.id,
      parentFormId: null,
      $or: [
        { date: { $regex: `^${month}` } },
        {
          "paymentHistory.paymentDate": {
            $regex: `^${month}`
          }
        }
      ]
    })
      .select(
        "userId date businessName mobileNumber " +
        "serviceCategory googleServices packageAmount balanceAmount " +
        "paymentStatus amountReceivedNow revenue " +
        "totalReceivedAmount paymentHistory"
      )
      .populate("userId", "name")
      .sort({ date: -1, createdAt: -1 })
      .lean();

    const records = forms.map((form) => {
      const originalInMonth =
        String(form.date || "").startsWith(month);


      const allPaymentHistory =
        Array.isArray(form.paymentHistory)
          ? form.paymentHistory
          : [];

      const historicalPaymentTotal =
        allPaymentHistory.reduce(
          (sum, payment) =>
            sum + Number(payment.amount || 0),
          0
        );

      const initialPaymentAmount =
        Number(form.amountReceivedNow) > 0
          ? Number(form.amountReceivedNow)
          : Math.max(
            Number(form.revenue || 0) -
            historicalPaymentTotal,
            0
          );

      const originalAmount =
        originalInMonth ? initialPaymentAmount : 0;


      const monthlyPayments = (
        Array.isArray(form.paymentHistory)
          ? form.paymentHistory
          : []
      )
        .filter((payment) =>
          String(payment.paymentDate || "").startsWith(month)
        )
        .map((payment) => ({
          paymentDate: payment.paymentDate,
          amount: Number(payment.amount || 0),
          transactionIdOrChequeNumber:
            payment.transactionIdOrChequeNumber || ""
        }));

      const additionalAmount = monthlyPayments.reduce(
        (sum, payment) => sum + payment.amount,
        0
      );

      const monthlyReceived = Number(
        (originalAmount + additionalAmount).toFixed(2)
      );

      // Telecaller deal: BA receives 50% performance credit.
      const monthlyBaRevenueCredit = Number(
        (monthlyReceived * 0.5).toFixed(2)
      );

      const monthlyBaExGst = Number(
        (monthlyBaRevenueCredit / 1.18).toFixed(2)
      );


      const profitRate =
        form.serviceCategory === "googleServices" ||
          (
            Array.isArray(form.googleServices) &&
            form.googleServices.length > 0
          )
          ? 0.30
          : 0.20;


      const monthlyBaProfitSharing = Number(
        (monthlyBaExGst * profitRate).toFixed(2)
      );

      return {
        _id: form._id,
        date: form.date,
        businessName: form.businessName,
        mobileNumber: form.mobileNumber,
        telecallerName: form.userId?.name || "-",
        serviceCategory: form.serviceCategory,
        packageAmount: form.packageAmount,
        totalReceivedAmount: form.totalReceivedAmount,
        balanceAmount: form.balanceAmount,
        paymentStatus: form.paymentStatus,
        originalAmountThisMonth: originalAmount,
        monthlyPayments,
        monthlyReceived,
        monthlyBaRevenueCredit,
        monthlyBaExGst,
        monthlyBaProfitSharing
      };
    });

    const totals = records.reduce(
      (sum, form) => ({
        monthlyReceived:
          sum.monthlyReceived + form.monthlyReceived,
        baRevenueCredit:
          sum.baRevenueCredit + form.monthlyBaRevenueCredit,
        baExGst:
          sum.baExGst + form.monthlyBaExGst,
        baProfitSharing:
          sum.baProfitSharing + form.monthlyBaProfitSharing
      }),
      {
        monthlyReceived: 0,
        baRevenueCredit: 0,
        baExGst: 0,
        baProfitSharing: 0
      }
    );

    return res.status(200).json({
      records,
      totals
    });
  } catch (error) {
    console.error("getTelecallerFormsClosedByBa:", error);

    return res.status(500).json({
      message: "Failed to fetch Telecaller forms"
    });
  }
};


export const getClosedClients = async (
  req,
  res
) => {
  try {
    const {
      view = "all",
      date = "",
      month = "",
      search = ""
    } = req.query;

    if (
      ![
        "all",
        "daily",
        "weekly",
        "monthly"
      ].includes(view)
    ) {
      return res.status(400).json({
        message:
          "Invalid view. Use all, daily, weekly, or monthly."
      });
    }


    const ownershipFilter =
      req.user?.role === "ba"
        ? {
          $or: [
            {
              userId: req.user.id,
              dealSource: { $ne: "telecaller" }
            },
            {
              dealSource: "telecaller",
              closedByBaId: req.user.id
            }
          ]
        }
        : {
          userId: req.user.id
        };

    const query = {
      $and: [
        ownershipFilter,
        {
          $or: [
            { parentFormId: null },
            { parentFormId: { $exists: false } }
          ]
        }
      ]
    };


    // =============================
    // DAILY
    // =============================
    if (view === "daily") {
      if (!date) {
        return res.status(400).json({
          message:
            "Date is required for daily view"
        });
      }

      query.date = date;
    }

    // =============================
    // WEEKLY - MONDAY TO SUNDAY
    // =============================
    if (view === "weekly") {
      if (!date) {
        return res.status(400).json({
          message:
            "Date is required for weekly view"
        });
      }

      const [
        year,
        monthNumber,
        day
      ] = date
        .split("-")
        .map(Number);

      const selectedDate =
        new Date(
          Date.UTC(
            year,
            monthNumber - 1,
            day
          )
        );

      const weekDay =
        selectedDate.getUTCDay();

      const diffToMonday =
        weekDay === 0
          ? -6
          : 1 - weekDay;

      const monday =
        new Date(selectedDate);

      monday.setUTCDate(
        selectedDate.getUTCDate() +
        diffToMonday
      );

      const sunday =
        new Date(monday);

      sunday.setUTCDate(
        monday.getUTCDate() + 6
      );

      const startDate =
        monday
          .toISOString()
          .slice(0, 10);

      const endDate =
        sunday
          .toISOString()
          .slice(0, 10);

      query.date = {
        $gte: startDate,
        $lte: endDate
      };
    }

    // =============================
    // MONTHLY
    // =============================
    if (view === "monthly") {
      if (!month) {
        return res.status(400).json({
          message:
            "Month is required for monthly view"
        });
      }

      query.date = {
        $regex: `^${month}`
      };
    }

    // =============================
    // SEARCH
    // =============================
    if (search.trim()) {
      const searchRegex =
        new RegExp(
          escapeRegex(
            search.trim()
          ),
          "i"
        );

      query.$and.push(
        {
          $or: [
            {
              businessName:
                searchRegex
            },
            {
              fullName:
                searchRegex
            },
            {
              mobileNumber:
                searchRegex
            },
            {
              city:
                searchRegex
            },
            {
              area:
                searchRegex
            }
          ]
        }
      );
    }

    const records =
      await FormDetail.find(query)
        .select("+accessPasswordEncrypted")
        .sort({
          date: -1,
          createdAt: -1
        })
        .lean();

    /*
    * Do not expose encrypted Google
    * credentials on this history page.
    */


    const safeRecords = records.map((record) => {
      const isTelecallerDeal =
        record.dealSource === "telecaller";

      const actualReceived = Number(
        record.totalReceivedAmount ??
        record.revenue ??
        0
      );

      const baCreditedGross = Number(
        (
          actualReceived *
          (isTelecallerDeal ? 0.5 : 1)
        ).toFixed(2)
      );

      const baCreditedExGst = Number(
        (baCreditedGross / 1.18).toFixed(2)
      );

      const hasGoogleServices =
        record.serviceCategory === "googleServices" ||
        (
          Array.isArray(record.googleServices) &&
          record.googleServices.length > 0
        );

      const baProfitSharing = Number(
        (
          baCreditedExGst *
          (hasGoogleServices ? 0.30 : 0.20)
        ).toFixed(2)
      );

      const {
        accessPasswordEncrypted,
        ...safeRecord
      } = record;

      return {
        ...safeRecord,
        hasAccessPassword:
          Boolean(accessPasswordEncrypted),

        isTelecallerDeal,
        baCreditedGross,
        baCreditedExGst,
        baProfitSharing
      };
    });



    res.status(200).json({
      total:
        safeRecords.length,

      records:
        safeRecords
    });
  } catch (error) {
    console.error(
      "getClosedClients error:",
      error
    );

    res.status(500).json({
      message:
        error.message ||
        "Failed to fetch closed clients"
    });
  }
};

export const saveFormDetail = async (req, res) => {
  try {
    const {
      sourcePresentationId,
      date,
      email,
      accessEmail,
      accessPassword,
      revenue,
      paymentType,
      packageAmount,
      parentFormId,
      pincode,
      city,
      area,
      businessName,
      mobileNumber,
      fullName,
      address,
      gstNumber,
      gstInvoiceName,
      typeOfBusiness,
      typeOfBusinessOther,
      googleMapLink,
      transactionIdOrChequeNumber,
      paymentDetails,
      paymentDetailsOther,
      serviceCategory,
      googleServices,
      googleServicesOther,
      otherServices,
      otherServicesOther
    } = req.body;

    // Validate only newly created business forms.
    // Additional payment submissions are exempt.
    if (!parentFormId) {
      if (!isValidGoogleMapsPlaceLink(googleMapLink)) {
        return res.status(400).json({
          message:
            "Invalid Google Maps link. Please provide a valid https://www.google.com/maps/place/ link."
        });
      }
    }

    if (!date || !businessName || revenue === undefined || revenue === "") {
      return res.status(400).json({
        message: "Date, business name and revenue are required"
      });
    }

    const transactionValue = transactionIdOrChequeNumber?.trim();

    if (!transactionValue) {
      return res.status(400).json({
        message: "Transaction ID / Cheque number is required"
      });
    }

    if (!serviceCategory) {
      return res.status(400).json({
        message: "Service category is required"
      });
    }

    if (
      serviceCategory !== "googleServices" &&
      serviceCategory !== "otherServices"
    ) {
      return res.status(400).json({
        message: "Invalid service category"
      });
    }

    const revenueNumber = Number(revenue);

    if (Number.isNaN(revenueNumber) || revenueNumber <= 0) {
      return res.status(400).json({
        message: "Payment received amount must be a valid positive number"
      });
    }

    const finalPaymentType = parentFormId
      ? "additional"
      : paymentType === "partial"
        ? "partial"
        : "complete";

    const isTelecallerSubmission =
      req.user?.role === "telecaller";

    let packageAmountNumber =
      finalPaymentType === "complete"
        ? revenueNumber
        : Number(packageAmount || 0);

    let parentFormObjectId = null;
    let paymentGroupObjectId = null;
    let totalReceivedBefore = 0;
    let paymentSequence = 1;

    if (finalPaymentType === "additional") {
      const parentForm = await FormDetail.findOne({
        _id: parentFormId,
        userId: req.user.id
      });

      if (!parentForm) {
        return res.status(404).json({
          message: "Original partial payment form not found"
        });
      }

      const groupId = parentForm.paymentGroupId || parentForm._id;

      const existingPayments = await FormDetail.find({
        userId: req.user.id,
        $or: [{ _id: groupId }, { parentFormId: groupId }]
      });

      totalReceivedBefore = existingPayments.reduce(
        (sum, item) => sum + Number(item.amountReceivedNow || item.revenue || 0),
        0
      );

      packageAmountNumber = Number(
        packageAmount || parentForm.packageAmount || parentForm.revenue || 0
      );

      parentFormObjectId = groupId;
      paymentGroupObjectId = groupId;
      paymentSequence = existingPayments.length + 1;
    }

    if (finalPaymentType === "partial" || finalPaymentType === "additional") {
      if (
        Number.isNaN(packageAmountNumber) ||
        packageAmountNumber <= 0
      ) {
        return res.status(400).json({
          message: "Package amount is required for partial/additional payment"
        });
      }

      if (packageAmountNumber < totalReceivedBefore + revenueNumber) {
        return res.status(400).json({
          message:
            "Package amount cannot be less than total received amount"
        });
      }
    }

    const totalReceivedAmount = totalReceivedBefore + revenueNumber;
    const balanceAmount = Number(
      Math.max(packageAmountNumber - totalReceivedAmount, 0).toFixed(2)
    );

    const paymentStatus =
      balanceAmount > 0 ? "Partially Paid" : "Paid";

    const exGst = Number((revenueNumber / 1.18).toFixed(2));

    let finalGoogleServices = Array.isArray(googleServices) ? googleServices : [];
    let finalGoogleServicesOther = "";
    let finalOtherServices = Array.isArray(otherServices) ? otherServices : [];
    let finalOtherServicesOther = "";

    if (serviceCategory === "googleServices") {
      if (finalGoogleServices.length === 0) {
        return res.status(400).json({
          message: "Please select at least one Google service"
        });
      }

      finalGoogleServicesOther = finalGoogleServices.includes("Others")
        ? googleServicesOther || ""
        : "";

      finalOtherServices = [];
      finalOtherServicesOther = "";
    }

    if (serviceCategory === "otherServices") {
      if (finalOtherServices.length === 0) {
        return res.status(400).json({
          message: "Please select at least one Other service"
        });
      }

      finalOtherServicesOther = finalOtherServices.includes("Other Services")
        ? otherServicesOther || ""
        : "";

      finalGoogleServices = [];
      finalGoogleServicesOther = "";
    }

    const accessRequired =
      requiresGoogleAccess(
        serviceCategory,
        finalGoogleServices
      );

    const finalAccessEmail =
      String(accessEmail || "").trim();

    const finalAccessPassword =
      String(accessPassword || "");

    if (accessRequired) {
      if (!finalAccessEmail) {
        return res.status(400).json({
          message:
            "Access email ID is required for the selected Google service"
        });
      }

      if (!finalAccessPassword) {
        return res.status(400).json({
          message:
            "Access password is required for the selected Google service"
        });
      }
    }

    let validatedSourcePresentationId = null;

    let sourceAppointment = null;

    /*
  Normal BA form:
  userId = logged-in BA.

  Telecaller form:
  userId = Telecaller who fills and manages the form.

  Closing BA is stored separately
  in closedByBaId.
*/
    let formOwnerUserId =
      req.user.id;

    let dealSource =
      isTelecallerSubmission
        ? "telecaller"
        : "ba";

    let fixedByTelecallerId =
      isTelecallerSubmission
        ? req.user.id
        : null;

    let closedByBaId =
      isTelecallerSubmission
        ? null
        : req.user.id;

    let manuallySelectedBaName = "";

    if (sourcePresentationId) {
      if (
        !mongoose.Types.ObjectId.isValid(
          sourcePresentationId
        )
      ) {
        return res.status(400).json({
          message:
            "Invalid source appointment ID"
        });
      }


      /*
        ============================
        TELECALLER DEAL
        ============================
      */
      if (isTelecallerSubmission) {
        sourceAppointment =
          await PresentationDetail.findOne({
            _id: sourcePresentationId,

            fixedByRole: "telecaller",

            telecallerId: req.user.id,

            isVisitedAppointment: true,

            tcAppointmentStatus:
              "DEAL_CLOSED",

            dealClosedByBaId: {
              $ne: null
            }
          });

        if (!sourceAppointment) {
          return res.status(404).json({
            message:
              "Closed deal not found for this Telecaller"
          });
        }

        /*
      Telecaller filled the form,
      so the form belongs to the Telecaller.

      The closing BA is stored separately
      in closedByBaId.
    */
        formOwnerUserId =
          req.user.id;

        dealSource =
          "telecaller";

        fixedByTelecallerId =
          req.user.id;

        closedByBaId =
          sourceAppointment.dealClosedByBaId;
      }

      /*
        ============================
        NORMAL BA DEAL
        ============================
      */
      else {
        sourceAppointment =
          await PresentationDetail.findOne({
            _id: sourcePresentationId,

            userId: req.user.id,

            isVisitedAppointment: true
          });

        if (!sourceAppointment) {
          return res.status(404).json({
            message:
              "Visited appointment not found for this BA"
          });
        }
      }


      /*
        Prevent duplicate root form
        for the same appointment.
      */
      const existingClosedDeal =
        await FormDetail.findOne({
          sourcePresentationId:
            sourceAppointment._id,

          $or: [
            {
              parentFormId: null
            },
            {
              parentFormId: {
                $exists: false
              }
            }
          ]
        });

      if (existingClosedDeal) {
        return res.status(409).json({
          message:
            "A deal has already been created for this appointment"
        });
      }

      validatedSourcePresentationId =
        sourceAppointment._id;
    }



    /*
      =============================================
      MANUAL TELECALLER FORM — OPTIONAL CLOSING BA
      =============================================
    
      No appointment is required.
    
      Selected BA:
        closedByBaId = linked BA User ID
    
      No BA selected:
        closedByBaId = null
    
      Existing appointment flow is unaffected.
    */


    if (
      isTelecallerSubmission &&
      !sourcePresentationId &&
      finalPaymentType !== "additional"
    ) {
      const manualClosingBaId = String(
        req.body.closedByBaId || ""
      ).trim();

      if (manualClosingBaId) {
        if (!mongoose.Types.ObjectId.isValid(manualClosingBaId)) {
          return res.status(400).json({
            message: "Invalid closing BA selection"
          });
        }

        // Validate using the login account role and status
        const activeBaUser = await User.findOne({
          _id: manualClosingBaId,
          role: "ba",
          isActive: true
        }).select("_id name");

        if (!activeBaUser) {
          return res.status(400).json({
            message: "Selected user is not an active BA"
          });
        }

        // Check HR status only if an employee profile exists.
        // Do not filter by HR role or position.
        const baProfile = await EmployeeDetail.findOne({
          userId: activeBaUser._id
        }).select("status");

        if (baProfile?.status === "inactive") {
          return res.status(400).json({
            message: "Selected BA has been marked inactive by HR"
          });
        }

        closedByBaId = activeBaUser._id;
        manuallySelectedBaName = activeBaUser.name || "";

      } else {
        // Manual deal closed directly without a BA
        closedByBaId = null;
        manuallySelectedBaName = "";
      }
    }


    /*
  employeeProfile = form owner.

  Normal BA deal:
  employeeProfile = BA.

  Telecaller deal:
  employeeProfile = Telecaller.

  closingBaProfile separately stores
  the BA who closed the Telecaller deal.
*/
    const employeeProfile =
      await EmployeeDetail.findOne({
        userId: formOwnerUserId
      });

    const closingBaProfile =
      dealSource === "telecaller"
        ? closedByBaId
          ? await EmployeeDetail.findOne({
            userId: closedByBaId
          })
          : null
        : employeeProfile;

    const submitterProfile =
      await EmployeeDetail.findOne({
        userId: req.user.id
      });


    /*
  Employee performance attribution.

  Normal BA deal:
  BA = 100%

  Telecaller deal:
  Telecaller = 100%
  Closing BA = 50%

  These credits are for employee performance.
  Company revenue is still counted only once.
*/
    const baRevenueCredit =
      dealSource === "telecaller"
        ? closedByBaId
          ? Number(
            (
              revenueNumber * 0.5
            ).toFixed(2)
          )
          : 0
        : revenueNumber;


    const telecallerRevenueCredit =
      dealSource === "telecaller"
        ? revenueNumber
        : 0;

    const baCreditedExGst =
      Number(
        (
          baRevenueCredit / 1.18
        ).toFixed(2)
      );

    const finalProfitSharing =
      serviceCategory ===
        "googleServices"
        ? Number(
          (
            baCreditedExGst * 0.30
          ).toFixed(2)
        )
        : Number(
          (
            baCreditedExGst * 0.20
          ).toFixed(2)
        );


    const recordPayload = {
      userId:
        formOwnerUserId,

      sourcePresentationId:
        validatedSourcePresentationId,

      createdByUserId:
        req.user.id,

      createdByRole:
        req.user?.role || "",

      dealSource,

      fixedByTelecallerId,

      closedByBaId,

      baRevenueCredit,

      telecallerRevenueCredit,

      date,
      email: email || "",
      accessEmail:
        accessRequired
          ? finalAccessEmail
          : "",

      accessPasswordEncrypted:
        accessRequired
          ? encryptCredential(
            finalAccessPassword
          )
          : "",
      revenue: revenueNumber,
      exGst,
      profitSharing: finalProfitSharing,
      paymentType: finalPaymentType,
      packageAmount: packageAmountNumber,
      amountReceivedNow: revenueNumber,
      totalReceivedAmount,
      balanceAmount,
      paymentStatus,
      parentFormId: parentFormObjectId,
      paymentGroupId: paymentGroupObjectId,
      paymentSequence,
      pincode: pincode || "",
      city: city || "",
      area: area || "",
      baName:
        manuallySelectedBaName ||
        closingBaProfile?.name ||
        "",

      baId:
        closingBaProfile?.employeeId || "",
      businessName: businessName || "",
      mobileNumber: mobileNumber || "",
      fullName: fullName || "",
      address: address || "",
      gstNumber: gstNumber || "",
      gstInvoiceName: gstInvoiceName || "",
      typeOfBusiness: typeOfBusiness || "",
      typeOfBusinessOther:
        typeOfBusiness === "Other" ? typeOfBusinessOther || "" : "",
      googleMapLink: googleMapLink || "",
      transactionIdOrChequeNumber: transactionValue,
      paymentDetails: paymentDetails || "",
      paymentDetailsOther:
        paymentDetails === "Other" ? paymentDetailsOther || "" : "",
      serviceCategory,
      googleServices: finalGoogleServices,
      googleServicesOther: finalGoogleServicesOther,
      otherServices: finalOtherServices,
      otherServicesOther: finalOtherServicesOther
    };

    // =============================
    // 🔒 DUPLICATE TRANSACTION CHECK
    // =============================

    const duplicateRecord = await FormDetail.findOne({
      $or: [
        {
          transactionIdOrChequeNumber:
            getExactCaseInsensitiveRegex(transactionValue)
        },
        {
          "paymentHistory.transactionIdOrChequeNumber":
            getExactCaseInsensitiveRegex(transactionValue)
        }
      ]
    }).select(
      "_id date businessName baName baId revenue " +
      "transactionIdOrChequeNumber paymentDetails paymentHistory createdAt"
    );


    if (duplicateRecord) {
      const transactionKey = transactionValue.toUpperCase();

      const existingPendingRequest = await FormApprovalRequest.findOne({
        transactionKey,
        requestedBy: req.user.id,
        status: "PENDING",
        "formData.businessName": recordPayload.businessName,
        "formData.mobileNumber": recordPayload.mobileNumber,
        "formData.revenue": recordPayload.revenue
      });

      if (existingPendingRequest) {
        return res.status(202).json({
          requiresAdminApproval: true,
          message:
            "This Transaction ID / Cheque Number is already pending for admin approval."
        });
      }

      await FormApprovalRequest.create({
        requestType: "DUPLICATE_TRANSACTION",
        approvalReason: "Duplicate Transaction ID / Cheque Number found.",
        transactionIdOrChequeNumber: transactionValue,
        transactionKey,
        existingFormId: duplicateRecord._id,
        existingFormSnapshot: {
          _id: duplicateRecord._id,
          date: duplicateRecord.date,
          businessName: duplicateRecord.businessName,
          baName: duplicateRecord.baName,
          baId: duplicateRecord.baId,
          revenue: duplicateRecord.revenue,
          transactionIdOrChequeNumber: transactionValue,
          paymentDetails: duplicateRecord.paymentDetails,
          createdAt: duplicateRecord.createdAt
        },
        formData: recordPayload,
        requestedBy:
          req.user.id,

        requestedByName:
          submitterProfile?.name || "",

        requestedByEmployeeId:
          submitterProfile?.employeeId || "",
        status: "PENDING"
      });

      return res.status(202).json({
        requiresAdminApproval: true,
        message:
          "This Transaction ID / Cheque Number already exists. Request sent to admin approval."
      });
    }

    const newRecord = await FormDetail.create(recordPayload);

    /*
  After a Telecaller successfully submits
  the form, remove the deal from
  Form Pending.
*/


    if (!paymentGroupObjectId) {
      newRecord.paymentGroupId = newRecord._id;
      await newRecord.save();
    }

    if (paymentGroupObjectId) {
      await FormDetail.updateMany(
        {
          userId: req.user.id,
          $or: [{ _id: paymentGroupObjectId }, { parentFormId: paymentGroupObjectId }]
        },
        {
          packageAmount: packageAmountNumber,
          balanceAmount,
          paymentStatus
        }
      );
    }

    if (
      isTelecallerSubmission &&
      sourceAppointment
    ) {
      await PresentationDetail.findOneAndUpdate(
        {
          _id:
            sourceAppointment._id,

          telecallerId:
            req.user.id,

          dealClosedByBaId:
            closedByBaId,

          tcAppointmentStatus:
            "DEAL_CLOSED"
        },
        {
          tcAppointmentStatus:
            "FORM_COMPLETED",

          presentationUpdatedAt:
            new Date()
        }
      );
    }

    // =============================
    // 📧 SEND EMAIL TO CUSTOMER
    // =============================
    try {
      if (newRecord.email) {
        const selectedServices = [
          ...finalGoogleServices,
          ...(finalGoogleServicesOther ? [finalGoogleServicesOther] : []),
          ...finalOtherServices,
          ...(finalOtherServicesOther ? [finalOtherServicesOther] : [])
        ];

        const serviceList =
          selectedServices.length > 0
            ? selectedServices.join(", ")
            : "Selected Services";

        const timelineLines = getServiceTimelineLines(selectedServices);

        const timelineSection =
          timelineLines.length > 0
            ? `What happens next:\n\n${timelineLines.join("\n")}\n\n`
            : "";

        const message = `Hi ${newRecord.fullName || "Sir/Madam"},

  Thank you for choosing Conquest Techno Solutions.

  We are happy to inform you that we have received your request successfully.

  Business Name: ${newRecord.businessName}
  Owner Name: ${newRecord.fullName || "N/A"}
  Services Opted: ${serviceList}
  Selected Package Amount: ₹${Number(newRecord.packageAmount || newRecord.revenue || 0).toLocaleString("en-IN", {
          maximumFractionDigits: 0
        })}
  Payment Received Now: ₹${Number(newRecord.amountReceivedNow || newRecord.revenue || 0).toLocaleString("en-IN", {
          maximumFractionDigits: 0
        })}
  Balance Amount: ₹${Number(newRecord.balanceAmount || 0).toLocaleString("en-IN", {
          maximumFractionDigits: 0
        })}
  Payment Status: ${newRecord.paymentStatus || "Paid"}

  ${timelineSection}If you have any queries, feel free to connect with us.

  Email: info@conquesttechnosolutions.com
  Mobile: 7094090508

  Thanks & Regards
  Conquest Techno Solutions`;

        await sendEmail(
          newRecord.email,
          "Thank You for Choosing Conquest Techno Solutions",
          message
        );
      }
    } catch (emailError) {
      console.error("Email sending failed:", emailError.message);
    }

    const safeNewRecord =
      newRecord.toObject();

    delete safeNewRecord.accessPasswordEncrypted;

    safeNewRecord.hasAccessPassword =
      Boolean(
        newRecord.accessPasswordEncrypted
      );

    res.status(201).json({
      message: "Form details saved successfully",
      data: safeNewRecord
    });
  } catch (error) {
    console.error("saveFormDetail error:", error);
    res.status(500).json({ message: error.message });
  }
};

export const updateFormDetail = async (req, res) => {
  try {
    const { id } = req.params;

    // =====================================
    // ADD PAYMENT: update same form record
    // =====================================
    if (req.body.paymentType === "additional") {
      const existingRecord = await FormDetail.findOne({
        _id: id,
        userId: req.user.id
      }).select("+accessPasswordEncrypted");

      if (!existingRecord) {
        return res.status(404).json({ message: "Form record not found" });
      }


      if (existingRecord.parentFormId) {
        return res.status(409).json({
          message:
            "Additional payments must be added to the original business form."
        });
      }

      if (
        existingRecord.dealSource === "telecaller" &&
        (
          req.user?.role !== "telecaller" ||
          String(existingRecord.fixedByTelecallerId || existingRecord.userId) !==
          String(req.user.id)
        )
      ) {
        return res.status(403).json({
          message:
            "Only the original Telecaller can manage payments for this deal."
        });
      }


      const currentEmployeeProfile =
        await EmployeeDetail.findOne({
          userId: req.user.id
        })
          .select("name employeeId")
          .lean();

      const transactionValue = req.body.transactionIdOrChequeNumber?.trim();

      if (!transactionValue) {
        return res.status(400).json({
          message: "Transaction ID / Cheque number is required"
        });
      }

      const additionalAmount = Number(req.body.revenue || 0);

      if (Number.isNaN(additionalAmount) || additionalAmount <= 0) {
        return res.status(400).json({
          message: "Payment received amount must be greater than 0"
        });
      }

      const packageAmountNumber = Number(
        req.body.packageAmount ||
        existingRecord.packageAmount ||
        existingRecord.revenue ||
        0
      );

      const alreadyReceived = Number(
        existingRecord.totalReceivedAmount ||
        existingRecord.revenue ||
        0
      );

      const newTotalReceived = alreadyReceived + additionalAmount;

      const isTelecallerDeal =
        existingRecord.dealSource ===
        "telecaller";

      const hasClosingBa =
        Boolean(
          existingRecord.closedByBaId
        );

      const updatedBaRevenueCredit =
        Number(
          (
            isTelecallerDeal
              ? hasClosingBa
                ? newTotalReceived * 0.5
                : 0
              : newTotalReceived
          ).toFixed(2)
        );


      const updatedTelecallerRevenueCredit =
        isTelecallerDeal
          ? newTotalReceived
          : 0;

      if (newTotalReceived > packageAmountNumber) {
        return res.status(400).json({
          message: "Total received amount cannot be greater than package amount"
        });
      }

      // =====================================
      // DUPLICATE TRANSACTION CHECK
      // Checks:
      // 1. Main transactionIdOrChequeNumber
      // 2. paymentHistory transaction IDs
      // =====================================


      const transactionRegex =
        getExactCaseInsensitiveRegex(transactionValue);

      const alreadyUsedOnThisForm =
        transactionRegex.test(
          existingRecord.transactionIdOrChequeNumber || ""
        ) ||
        (existingRecord.paymentHistory || []).some(
          (payment) =>
            transactionRegex.test(
              payment.transactionIdOrChequeNumber || ""
            )
        );

      if (alreadyUsedOnThisForm) {
        return res.status(409).json({
          message:
            "This transaction is already recorded on this form. The same payment cannot be added twice."
        });
      }


      const duplicateTransaction = await FormDetail.findOne({
        _id: { $ne: existingRecord._id },

        $or: [
          {
            transactionIdOrChequeNumber:
              getExactCaseInsensitiveRegex(transactionValue)
          },
          {
            "paymentHistory.transactionIdOrChequeNumber":
              getExactCaseInsensitiveRegex(transactionValue)
          }
        ]
      }).select(
        "_id date businessName baName baId revenue " +
        "transactionIdOrChequeNumber paymentDetails paymentHistory"
      );

      if (duplicateTransaction) {
        const transactionKey =
          `DUPLICATE-ADDITIONAL-${existingRecord._id}-${transactionValue.toUpperCase()}`;

        const existingPendingRequest =
          await FormApprovalRequest.findOne({
            transactionKey,
            requestType: "DUPLICATE_ADDITIONAL_PAYMENT",
            requestedBy: req.user.id,
            status: "PENDING"
          });

        if (existingPendingRequest) {
          return res.status(202).json({
            requiresAdminApproval: true,
            message:
              "This additional payment is already pending Admin approval."
          });
        }

        const balanceAmount = Number(
          Math.max(
            packageAmountNumber - newTotalReceived,
            0
          ).toFixed(2)
        );

        const paymentStatus =
          balanceAmount > 0 ? "Partially Paid" : "Paid";

        const safeApprovalFormData = { ...req.body };

        delete safeApprovalFormData.accessPassword;
        delete safeApprovalFormData.hasAccessPassword;
        delete safeApprovalFormData.accessPasswordEncrypted;

        await FormApprovalRequest.create({
          requestType: "DUPLICATE_ADDITIONAL_PAYMENT",

          approvalReason:
            `The same transaction reference is used for multiple business forms. ` +
            `Verify the bank receipt and ₹${additionalAmount} allocated to ` +
            `${existingRecord.businessName}. ` +
            `Remaining balance after this payment: ₹${balanceAmount}.`,

          transactionIdOrChequeNumber: transactionValue,
          transactionKey,

          // Form that must receive this installment.
          existingFormId: existingRecord._id,
          parentFormId: existingRecord._id,

          // Different form already using this transaction.
          existingFormSnapshot: {
            _id: duplicateTransaction._id,
            date: duplicateTransaction.date,
            businessName:
              duplicateTransaction.businessName || "",
            baName: duplicateTransaction.baName || "",
            baId: duplicateTransaction.baId || "",
            revenue: duplicateTransaction.revenue || 0,
            transactionIdOrChequeNumber:
              transactionValue,
            paymentDetails:
              duplicateTransaction.paymentDetails || ""
          },

          formData: {
            ...safeApprovalFormData,

            businessName: existingRecord.businessName,
            mobileNumber: existingRecord.mobileNumber,
            paymentType: "additional",

            date: req.body.date || "",
            revenue: additionalAmount,
            packageAmount: packageAmountNumber,
            newTotalReceived,
            balanceAmount,
            paymentStatus,

            transactionIdOrChequeNumber:
              transactionValue
          },

          requestedBy: req.user.id,

          requestedByName:
            currentEmployeeProfile?.name || "",

          requestedByEmployeeId:
            currentEmployeeProfile?.employeeId || "",

          status: "PENDING"
        });

        return res.status(202).json({
          requiresAdminApproval: true,
          message:
            "This transaction is already used for another business. The additional payment has been sent for Admin approval."
        });
      }


      const balanceAmount = Number(
        Math.max(packageAmountNumber - newTotalReceived, 0).toFixed(2)
      );

      const paymentStatus = balanceAmount > 0 ? "Partially Paid" : "Paid";

      // =====================================
      // UNDERPAYMENT APPROVAL CHECK
      // Additional payment still has balance
      // =====================================
      if (balanceAmount > 0) {
        const transactionKey = `UNDERPAYMENT-ADDITIONAL-${existingRecord._id}-${transactionValue.toUpperCase()}`;

        const existingPendingRequest = await FormApprovalRequest.findOne({
          transactionKey,
          requestedBy: req.user.id,
          status: "PENDING",
          requestType: "UNDERPAYMENT_ADDITIONAL_PAYMENT"
        });

        if (existingPendingRequest) {
          return res.status(202).json({
            requiresAdminApproval: true,
            message:
              "This additional payment is already pending for admin approval."
          });
        }

        const safeApprovalFormData = {
          ...req.body
        };

        delete safeApprovalFormData.accessPassword;
        delete safeApprovalFormData.hasAccessPassword;
        delete safeApprovalFormData.accessPasswordEncrypted;

        await FormApprovalRequest.create({
          requestType: "UNDERPAYMENT_ADDITIONAL_PAYMENT",
          approvalReason: `Additional payment received, but balance amount ₹${balanceAmount} is still pending.`,
          transactionIdOrChequeNumber: transactionValue,
          transactionKey,
          existingFormId: existingRecord._id,
          parentFormId: existingRecord._id,
          existingFormSnapshot: {
            _id: existingRecord._id,
            date: existingRecord.date,
            businessName: existingRecord.businessName,
            baName: existingRecord.baName,
            baId: existingRecord.baId,
            revenue: existingRecord.revenue,
            packageAmount: existingRecord.packageAmount,
            totalReceivedAmount: existingRecord.totalReceivedAmount,
            balanceAmount: existingRecord.balanceAmount,
            paymentStatus: existingRecord.paymentStatus,
            transactionIdOrChequeNumber:
              existingRecord.transactionIdOrChequeNumber,
            paymentDetails: existingRecord.paymentDetails,
            createdAt: existingRecord.createdAt
          },
          formData: {
            ...safeApprovalFormData,
            date: req.body.date || "",
            revenue: additionalAmount,
            packageAmount: packageAmountNumber,
            newTotalReceived,
            balanceAmount,
            paymentStatus,
            transactionIdOrChequeNumber: transactionValue
          },
          requestedBy: req.user.id,
          requestedByName:
            currentEmployeeProfile?.name || "",

          requestedByEmployeeId:
            currentEmployeeProfile?.employeeId || "",
          status: "PENDING"
        });

        return res.status(202).json({
          requiresAdminApproval: true,
          message:
            "Additional payment still has balance amount pending. Request sent to admin approval."
        });
      }

      const totalExGst = Number((newTotalReceived / 1.18).toFixed(2));

      const mergedGoogleServices = mergeUnique(
        existingRecord.googleServices || [],
        Array.isArray(req.body.googleServices) ? req.body.googleServices : []
      );

      const mergedOtherServices = mergeUnique(
        existingRecord.otherServices || [],
        Array.isArray(req.body.otherServices) ? req.body.otherServices : []
      );

      const additionalAccessRequired = requiresGoogleAccess(
        req.body.serviceCategory ||
        existingRecord.serviceCategory,
        mergedGoogleServices
      );

      const additionalAccessEmail = String(
        req.body.accessEmail ||
        existingRecord.accessEmail ||
        ""
      ).trim();

      const additionalAccessPassword = String(req.body.accessPassword || "");

      if (
        additionalAccessRequired &&
        !additionalAccessEmail
      ) {
        return res.status(400).json({
          message:
            "Access email ID is required for the selected Google service"
        });
      }

      if (
        additionalAccessRequired &&
        !additionalAccessPassword &&
        !existingRecord.accessPasswordEncrypted
      ) {
        return res.status(400).json({
          message:
            "Access password is required for the selected Google service"
        });
      }

      const baCreditedExGst =
        Number(
          (
            updatedBaRevenueCredit / 1.18
          ).toFixed(2)
        );

      let totalProfitSharing = 0;

      if (
        existingRecord.serviceCategory === "googleServices" ||
        req.body.serviceCategory === "googleServices"
      ) {
        totalProfitSharing =
          Number(
            (
              baCreditedExGst * 0.3
            ).toFixed(2)
          );
      } else {
        totalProfitSharing =
          Number(
            (
              baCreditedExGst * 0.20
            ).toFixed(2)
          );
      }

      const paymentEntry = {
        paymentDate: req.body.date || "",
        amount: additionalAmount,
        transactionIdOrChequeNumber: transactionValue,
        paymentDetails: req.body.paymentDetails || "",
        paymentDetailsOther:
          req.body.paymentDetails === "Other"
            ? req.body.paymentDetailsOther || ""
            : "",
        googleServices: Array.isArray(req.body.googleServices)
          ? req.body.googleServices
          : [],
        googleServicesOther: req.body.googleServicesOther || "",
        otherServices: Array.isArray(req.body.otherServices)
          ? req.body.otherServices
          : [],
        otherServicesOther: req.body.otherServicesOther || ""
      };

      const updatedRecord = await FormDetail.findOneAndUpdate(
        {
          _id: id,
          userId: req.user.id
        },
        {
          $set: {
            revenue:
              newTotalReceived,

            exGst:
              totalExGst,

            profitSharing:
              totalProfitSharing,

            baRevenueCredit:
              updatedBaRevenueCredit,

            telecallerRevenueCredit:
              updatedTelecallerRevenueCredit,

            packageAmount:
              packageAmountNumber,

            totalReceivedAmount:
              newTotalReceived,

            balanceAmount,

            paymentStatus,

            accessEmail:
              additionalAccessRequired
                ? additionalAccessEmail
                : "",

            accessPasswordEncrypted:
              additionalAccessRequired
                ? additionalAccessPassword
                  ? encryptCredential(
                    additionalAccessPassword
                  )
                  : existingRecord
                    .accessPasswordEncrypted
                : "",

            googleServices: mergedGoogleServices,
            googleServicesOther:
              req.body.googleServicesOther ||
              existingRecord.googleServicesOther ||
              "",

            otherServices: mergedOtherServices,
            otherServicesOther:
              req.body.otherServicesOther ||
              existingRecord.otherServicesOther ||
              ""
          },
          $push: {
            paymentHistory: paymentEntry
          }
        },
        { new: true }
      );

      // =====================================
      // SEND EMAIL FOR ADDITIONAL PAYMENT
      // =====================================
      try {
        if (updatedRecord.email) {
          const selectedServices = buildServiceList(updatedRecord);
          const serviceList =
            selectedServices.length > 0
              ? selectedServices.join(", ")
              : "Selected Services";

          const timelineLines = getServiceTimelineLines(selectedServices);

          const timelineSection =
            timelineLines.length > 0
              ? `What happens next:\n\n${timelineLines.join("\n")}\n\n`
              : "";

          const message = `Hi ${updatedRecord.fullName || "Sir/Madam"},

  Thank you for choosing Conquest Techno Solutions.

  We have received your additional payment successfully.

  Business Name: ${updatedRecord.businessName}
  Owner Name: ${updatedRecord.fullName || "N/A"}
  Services Opted: ${serviceList}

  Package Amount: ₹${Number(packageAmountNumber || 0).toLocaleString("en-IN", {
            maximumFractionDigits: 0
          })}
  Payment Received Now: ₹${Number(additionalAmount || 0).toLocaleString("en-IN", {
            maximumFractionDigits: 0
          })}
  Total Received Amount: ₹${Number(newTotalReceived || 0).toLocaleString("en-IN", {
            maximumFractionDigits: 0
          })}
  Balance Amount: ₹${Number(balanceAmount || 0).toLocaleString("en-IN", {
            maximumFractionDigits: 0
          })}
  Payment Status: ${paymentStatus}
  Transaction ID / Cheque Number: ${transactionValue}
  Payment Date: ${req.body.date || "N/A"}

  ${timelineSection}If you have any queries, feel free to connect with us.

  Email: info@conquesttechnosolutions.com
  Mobile: 7094090508

  Thanks & Regards
  Conquest Techno Solutions`;

          await sendEmail(
            updatedRecord.email,
            "Payment Received - Conquest Techno Solutions",
            message
          );
        }
      } catch (emailError) {
        console.error("Additional payment email failed:", emailError.message);
      }

      return res.status(200).json({
        message: "Payment added successfully",
        data: updatedRecord
      });
    }

    // =====================================
    // NORMAL EDIT FORM
    // =====================================
    const existingRecord =
      await FormDetail.findOne({
        _id: id,
        userId: req.user.id
      }).select(
        "+accessPasswordEncrypted"
      );

    if (!existingRecord) {
      return res.status(404).json({
        message: "Form record not found"
      });
    }


    const hasAdditionalPayments =
      Array.isArray(existingRecord.paymentHistory) &&
      existingRecord.paymentHistory.length > 0;

    if (hasAdditionalPayments) {
      const savedTotal = Number(
        existingRecord.totalReceivedAmount ??
        existingRecord.revenue ??
        0
      );

      const savedPackage = Number(
        existingRecord.packageAmount ?? 0
      );

      if (
        Number(req.body.revenue) !== savedTotal ||
        Number(req.body.packageAmount) !== savedPackage ||
        req.body.paymentType !== existingRecord.paymentType
      ) {
        return res.status(409).json({
          message:
            "This form has additional payments. Financial values cannot be changed through Edit Form."
        });
      }
    }


    const editServiceCategory =
      req.body.serviceCategory ||
      existingRecord.serviceCategory;

    const editGoogleServices =
      Array.isArray(
        req.body.googleServices
      )
        ? req.body.googleServices
        : existingRecord.googleServices || [];

    const accessRequired =
      requiresGoogleAccess(
        editServiceCategory,
        editGoogleServices
      );

    const accessEmail =
      String(
        req.body.accessEmail || ""
      ).trim();

    const newAccessPassword =
      String(
        req.body.accessPassword || ""
      );

    if (accessRequired && !accessEmail) {
      return res.status(400).json({
        message:
          "Access email ID is required for the selected Google service"
      });
    }

    if (
      accessRequired &&
      !newAccessPassword &&
      !existingRecord.accessPasswordEncrypted
    ) {
      return res.status(400).json({
        message:
          "Access password is required for the selected Google service"
      });
    }

    const revenueNumber = Number(
      req.body.revenue || 0
    );

    if (
      Number.isNaN(revenueNumber) ||
      revenueNumber < 0
    ) {
      return res.status(400).json({
        message: "Invalid received amount"
      });
    }

    const paymentType =
      req.body.paymentType === "partial"
        ? "partial"
        : "complete";

    const packageAmountNumber =
      paymentType === "complete"
        ? revenueNumber
        : Number(req.body.packageAmount || 0);

    if (
      paymentType === "partial" &&
      (
        Number.isNaN(packageAmountNumber) ||
        packageAmountNumber <= 0
      )
    ) {
      return res.status(400).json({
        message:
          "Package amount is required for partial payment"
      });
    }

    if (
      paymentType === "partial" &&
      packageAmountNumber < revenueNumber
    ) {
      return res.status(400).json({
        message:
          "Package amount cannot be less than the received amount"
      });
    }

    const totalReceivedAmount =
      revenueNumber;

    const editIsTelecallerDeal =
      existingRecord.dealSource ===
      "telecaller";

    const editHasClosingBa =
      Boolean(
        existingRecord.closedByBaId
      );

    const editBaRevenueCredit =
      Number(
        (
          editIsTelecallerDeal
            ? editHasClosingBa
              ? totalReceivedAmount * 0.5
              : 0
            : totalReceivedAmount
        ).toFixed(2)
      );


    const editTelecallerRevenueCredit =
      editIsTelecallerDeal
        ? totalReceivedAmount
        : 0;

    const balanceAmount = Number(
      Math.max(
        packageAmountNumber -
        totalReceivedAmount,
        0
      ).toFixed(2)
    );

    const paymentStatus =
      balanceAmount > 0
        ? "Partially Paid"
        : "Paid";

    const exGst = Number(
      (
        totalReceivedAmount / 1.18
      ).toFixed(2)
    );

    const baCreditedExGst =
      Number(
        (
          editBaRevenueCredit / 1.18
        ).toFixed(2)
      );

    let profitSharing = 0;

    if (
      req.body.serviceCategory ===
      "googleServices"
    ) {
      profitSharing = Number(
        (
          baCreditedExGst * 0.3
        ).toFixed(2)
      );
    } else {
      profitSharing = Number(
        (
          baCreditedExGst * 0.20
        ).toFixed(2)
      );
    }

    // Remove empty ObjectId fields before updating
    const safeUpdateBody = {
      ...req.body
    };

    // Closing BA identity cannot be changed through normal Edit Form.
    // It was verified and saved when the form was created.
    delete safeUpdateBody.baName;
    delete safeUpdateBody.baId;


    [
      "userId",
      "sourcePresentationId",
      "createdByUserId",
      "createdByRole",
      "dealSource",
      "fixedByTelecallerId",
      "closedByBaId",
      "amountReceivedNow",
      "paymentHistory",
      "parentFormId",
      "paymentGroupId",
      "paymentSequence"
    ].forEach((field) => {
      delete safeUpdateBody[field];
    });


    delete safeUpdateBody.accessPassword;
    delete safeUpdateBody.hasAccessPassword;
    delete safeUpdateBody.accessPasswordEncrypted;

    [
      "parentFormId",
      "paymentGroupId",
      "balanceClosedApprovalRequestId",
      "balanceClosedBy",
      "duplicateTransactionApprovalRequestId",
      "duplicateTransactionApprovedBy"
    ].forEach((field) => {
      if (safeUpdateBody[field] === "") {
        delete safeUpdateBody[field];
      }
    });

    const updatedRecord =
      await FormDetail.findOneAndUpdate(
        {
          _id: id,
          userId: req.user.id
        },
        {
          $set: {
            ...safeUpdateBody,

            accessEmail:
              accessRequired
                ? accessEmail
                : "",

            accessPasswordEncrypted:
              accessRequired
                ? newAccessPassword
                  ? encryptCredential(
                    newAccessPassword
                  )
                  : existingRecord
                    .accessPasswordEncrypted
                : "",

            paymentType,

            packageAmount:
              packageAmountNumber,


            revenue:
              totalReceivedAmount,

            amountReceivedNow:
              hasAdditionalPayments
                ? existingRecord.amountReceivedNow
                : totalReceivedAmount,

            totalReceivedAmount,

            balanceAmount,


            paymentStatus,

            exGst,

            profitSharing,

            baRevenueCredit:
              editBaRevenueCredit,

            telecallerRevenueCredit:
              editTelecallerRevenueCredit
          }
        },
        {
          new: true,
          runValidators: true
        }
      );

    if (!updatedRecord) {
      return res.status(404).json({
        message: "Form record not found"
      });
    }

    res.status(200).json({
      message:
        "Form updated successfully",
      data: updatedRecord
    });
  } catch (error) {
    console.error("updateFormDetail error:", error);
    res.status(500).json({ message: error.message });
  }
};

export const deleteFormDetail = async (req, res) => {
  try {
    const { id } = req.params;

    const existingRecord = await FormDetail.findOne({
      _id: id,
      userId: req.user.id
    });

    if (!existingRecord) {
      return res.status(404).json({
        message: "Form record not found"
      });
    }

    const isOriginalForm = !existingRecord.parentFormId;

    // Protect forms with additional payments.
    if (isOriginalForm) {
      const hasOldInstallments = await FormDetail.exists({
        parentFormId: existingRecord._id
      });

      const hasPaymentHistory =
        Array.isArray(existingRecord.paymentHistory) &&
        existingRecord.paymentHistory.length > 0;

      if (hasOldInstallments || hasPaymentHistory) {
        return res.status(409).json({
          message:
            "This form contains additional payments. Contact Admin before deleting it."
        });
      }
    }

    const deletedRecord = await FormDetail.findOneAndDelete({
      _id: id,
      userId: req.user.id
    });

    if (!deletedRecord) {
      return res.status(404).json({
        message: "Form record not found"
      });
    }

    let appointmentRestored = false;

    // Only original forms can complete an appointment.
    if (
      isOriginalForm &&
      deletedRecord.sourcePresentationId
    ) {
      const remainingOriginalForm = await FormDetail.exists({
        sourcePresentationId:
          deletedRecord.sourcePresentationId,

        $or: [
          { parentFormId: null },
          {
            parentFormId: {
              $exists: false
            }
          }
        ]
      });

      // Restore only when no original form remains.
      if (!remainingOriginalForm) {
        const result = await PresentationDetail.updateOne(
          {
            _id: deletedRecord.sourcePresentationId,

            fixedByRole: "telecaller",

            telecallerId: req.user.id,

            tcAppointmentStatus: "FORM_COMPLETED",

            dealClosedByBaId: {
              $ne: null
            }
          },
          {
            $set: {
              tcAppointmentStatus: "DEAL_CLOSED",

              presentationUpdatedAt: new Date()
            }
          }
        );

        appointmentRestored = result.modifiedCount > 0;
      }
    }

    res.status(200).json({
      message: appointmentRestored
        ? "Form deleted. Appointment returned to Form Pending."
        : "Form record deleted successfully",

      appointmentRestored
    });
  } catch (error) {
    console.error("deleteFormDetail error:", error);

    res.status(500).json({
      message:
        error.message ||
        "Failed to delete form record"
    });
  }
};