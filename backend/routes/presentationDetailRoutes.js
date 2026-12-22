
import express from "express";

import {
  protect,
  authorizeRoles
} from "../middleware/authMiddleware.js";

import PresentationDetail from "../models/PresentationDetail.js";

import {
  getPresentationDetailByDate,
  savePresentationDetail,
  deletePresentationDetail,
  getAppointmentsByDate,
  getCallbackAppointmentsByDate,
  getRejectedAppointmentsByDate,
  updateVisitedAppointmentStatus,
  getVisitedAppointmentsByDate,
  updateAppointmentNotes,
  updateAppointmentDate,
  updateCallbackAppointmentNotes,
  updateCallbackAppointmentDate,
  updateVisitedResponse,
  updateAppointmentResponse,
  markAppointmentNotInterested,
  markVisitedAppointmentNotInterested,
  markCallbackAppointmentNotInterested,
  getTelecallerAppointmentsForAdmin,
  assignTelecallerAppointmentToBa,
  getAssignedTelecallerAppointmentsForBa,
  updateTelecallerAppointmentVisitStatus,
  updateTelecallerAppointmentVisitedResponse,
  reopenTelecallerAppointment,
  markTelecallerAppointmentDealClosed,
  markTelecallerAppointmentNotInterested,
  getTelecallerClosedDealsPendingForm,

  // TELECALLER BA ASSIGNMENT
  getMyBaAssignments,
  assignMyAppointmentToBa,

  // NEW: Admin No Need / Restore
  setTelecallerAppointmentNoNeed

} from "../controllers/presentationDetailController.js";

const router = express.Router();


// =============================================
// NEW: BLOCK ACTIONS ON NO NEED APPOINTMENTS
// =============================================

const rejectNoNeedAppointment = async (req, res, next) => {
  try {

    const appointment = await PresentationDetail.findOne({
      _id: req.params.id,
      fixedByRole: "telecaller"
    }).select("adminNoNeed");

    if (!appointment) {
      return res.status(404).json({
        message: "Telecaller appointment not found"
      });
    }

    if (appointment.adminNoNeed === true) {
      return res.status(409).json({
        message:
          "This appointment is in the No Need list. Ask Admin to restore it."
      });
    }

    next();

  } catch (error) {
    return res.status(500).json({
      message: error.message
    });
  }
};


// =============================================
// EXISTING PRESENTATION ROUTES
// =============================================

router.get(
  "/",
  protect,
  getPresentationDetailByDate
);

router.get(
  "/appointments",
  protect,
  getAppointmentsByDate
);

router.get(
  "/callback-appointments",
  protect,
  getCallbackAppointmentsByDate
);

router.get(
  "/rejected-appointments",
  protect,
  getRejectedAppointmentsByDate
);

router.get(
  "/visited-appointments",
  protect,
  getVisitedAppointmentsByDate
);

router.post(
  "/",
  protect,
  savePresentationDetail
);

router.put(
  "/callback-appointments/:id/notes",
  protect,
  updateCallbackAppointmentNotes
);

router.put(
  "/callback-appointments/:id/callback-date",
  protect,
  updateCallbackAppointmentDate
);

router.put(
  "/callback-appointments/:id/not-interested",
  protect,
  markCallbackAppointmentNotInterested
);

router.put(
  "/appointments/:id/appointment-date",
  protect,
  updateAppointmentDate
);

router.put(
  "/appointments/:id/response",
  protect,
  updateAppointmentResponse
);

router.put(
  "/visited-appointments/:id/response",
  protect,
  updateVisitedResponse
);

router.put(
  "/visited-appointments/:id/not-interested",
  protect,
  markVisitedAppointmentNotInterested
);

router.put(
  "/appointments/:id/not-interested",
  protect,
  markAppointmentNotInterested
);

router.put(
  "/appointments/:id/visit-status",
  protect,
  updateVisitedAppointmentStatus
);

router.put(
  "/appointments/:id/notes",
  protect,
  updateAppointmentNotes
);


// =============================================
// ADMIN: TELECALLER APPOINTMENTS
// =============================================

// Existing: Fetch all Telecaller appointments

router.get(
  "/telecaller-appointments/admin",
  protect,
  authorizeRoles("admin"),
  getTelecallerAppointmentsForAdmin
);


// NEW: Move appointment to No Need or Restore

router.patch(
  "/telecaller-appointments/:id/no-need",
  protect,
  authorizeRoles("admin"),
  setTelecallerAppointmentNoNeed
);


// Existing: Assign or Reassign BA
// Updated: Archived appointments are blocked

router.put(
  "/telecaller-appointments/:id/assign-ba",
  protect,
  authorizeRoles("admin"),
  rejectNoNeedAppointment,
  assignTelecallerAppointmentToBa
);


// =============================================
// BA: ASSIGNED TELECALLER APPOINTMENTS
// =============================================

router.get(
  "/telecaller-appointments/ba",
  protect,
  authorizeRoles("ba"),
  getAssignedTelecallerAppointmentsForBa
);


// Existing: BA marks Visited / Not Visited
// Updated: Archived appointments are blocked

router.put(
  "/telecaller-appointments/:id/visit-status",
  protect,
  authorizeRoles("ba"),
  rejectNoNeedAppointment,
  updateTelecallerAppointmentVisitStatus
);


// Existing: BA saves visited response

router.put(
  "/telecaller-appointments/:id/visited-response",
  protect,
  authorizeRoles("ba"),
  rejectNoNeedAppointment,
  updateTelecallerAppointmentVisitedResponse
);


// Existing: Reopen appointment

router.put(
  "/telecaller-appointments/:id/reopen",
  protect,
  authorizeRoles("ba"),
  rejectNoNeedAppointment,
  reopenTelecallerAppointment
);


// Existing: Mark Deal Closed

router.put(
  "/telecaller-appointments/:id/deal-closed",
  protect,
  authorizeRoles("ba"),
  rejectNoNeedAppointment,
  markTelecallerAppointmentDealClosed
);


// Existing: Mark Not Interested

router.put(
  "/telecaller-appointments/:id/not-interested",
  protect,
  authorizeRoles("ba"),
  rejectNoNeedAppointment,
  markTelecallerAppointmentNotInterested
);

// =============================================
// TELECALLER: BA ASSIGNMENT
// =============================================

// Fetch own appointments and active BA list

router.get(
  "/telecaller-appointments/my-assignments",
  protect,
  authorizeRoles("telecaller"),
  getMyBaAssignments
);


// Assign or reassign own appointment

router.put(
  "/telecaller-appointments/:id/my-assign-ba",
  protect,
  authorizeRoles("telecaller"),
  assignMyAppointmentToBa
);

// =============================================
// TELECALLER: FORM PENDING
// =============================================

router.get(
  "/telecaller-appointments/form-pending",
  protect,
  authorizeRoles("telecaller"),
  getTelecallerClosedDealsPendingForm
);


// =============================================
// EXISTING DELETE ROUTE
// =============================================

router.delete(
  "/:id",
  protect,
  deletePresentationDetail
);


export default router;
