import express from "express";
import mongoose from "mongoose";
import PresentationDetail from "../models/PresentationDetail.js";
import { protect, authorizeRoles } from "../middleware/authMiddleware.js";
import {
  getAdminDashboard,
  getAllUsers,
  getActiveCallingUsers,
  getAttendanceOverview
} from "../controllers/adminController.js";

const router = express.Router();

// 🔒 All routes below are ADMIN ONLY
router.use(protect, authorizeRoles("admin"));

// 📊 Dashboard
router.get("/dashboard", getAdminDashboard);

// 👥 Users
router.get("/users", getAllUsers);

router.get("/calling-users", getActiveCallingUsers);

router.get("/attendance", getAttendanceOverview);


// ==============================================
// ADMIN APPOINTMENT RESPONSE
// ==============================================

const appointmentFilter = (id) => ({
  _id: id,
  $or: [
    { isAppointment: true },
    { isVisitedAppointment: true },
    { rejectedFromAppointment: true }
  ]
});

router.patch("/appointments/:id/admin-response", async (req, res) => {
  try {
    const { id } = req.params;
    const { adminResponse } = req.body;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid appointment ID"
      });
    }

    if (
      typeof adminResponse !== "string" ||
      adminResponse.trim().length > 2000
    ) {
      return res.status(400).json({
        message: "Admin response must be text up to 2000 characters"
      });
    }

    const updated = await PresentationDetail.findOneAndUpdate(
      appointmentFilter(id),
      {
        $set: {
          adminResponse: adminResponse.trim(),
          adminResponseUpdatedBy: req.user.id,
          adminResponseUpdatedAt: new Date()
        }
      },
      {
        new: true,
        runValidators: true
      }
    );

    if (!updated) {
      return res.status(404).json({
        message: "Appointment not found"
      });
    }

    return res.status(200).json({
      message: "Admin response saved successfully",
      data: updated
    });
  } catch (error) {
    console.error("Admin response update error:", error);

    return res.status(500).json({
      message: "Failed to save Admin response"
    });
  }
});

// ==============================================
// ADMIN-ONLY REMOVE / RESTORE
// DOES NOT DELETE THE APPOINTMENT
// ==============================================

router.patch("/appointments/:id/admin-visibility", async (req, res) => {
  try {
    const { id } = req.params;
    const { hidden } = req.body;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid appointment ID"
      });
    }

    if (typeof hidden !== "boolean") {
      return res.status(400).json({
        message: "Hidden must be true or false"
      });
    }

    const updated = await PresentationDetail.findOneAndUpdate(
      appointmentFilter(id),
      {
        $set: {
          adminHidden: hidden,
          adminHiddenBy: hidden ? req.user.id : null,
          adminHiddenAt: hidden ? new Date() : null
        }
      },
      {
        new: true,
        runValidators: true
      }
    );

    if (!updated) {
      return res.status(404).json({
        message: "Appointment not found"
      });
    }

    return res.status(200).json({
      message: hidden
        ? "Appointment removed from Admin views"
        : "Appointment restored to Admin views",
      data: updated
    });
  } catch (error) {
    console.error("Admin visibility update error:", error);

    return res.status(500).json({
      message: "Failed to update appointment visibility"
    });
  }
});


export default router;