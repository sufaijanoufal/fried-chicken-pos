
import express from "express";
import User from "../models/User.js";
import {
  protect,
  restrictTo,
} from "../middleware/authMiddleware.js";

const router = express.Router();

// All routes below require an active admin account.
router.use(protect, restrictTo("admin"));

// List staff accounts (never return password hashes).
router.get("/staff", async (req, res) => {
  try {
    const staff = await User.find({ role: "staff" })
      .select("name username isActive createdAt")
      .sort({ createdAt: -1 });

    res.json({
      status: "success",
      results: staff.length,
      staff,
    });
  } catch (error) {
    console.error("List staff error:", error.message);
    res.status(500).json({
      status: "error",
      message: "Unable to load staff accounts.",
    });
  }
});

// Create a billing staff account.
router.post("/staff", async (req, res) => {
  try {
    const name =
      typeof req.body.name === "string" ? req.body.name.trim() : "";
    const username =
      typeof req.body.username === "string"
        ? req.body.username.trim().toLowerCase()
        : "";
    const password = req.body.password;

    if (
      !name ||
      username.length < 3 ||
      username.length > 30 ||
      !/^[a-z0-9._-]+$/.test(username) ||
      typeof password !== "string" ||
      password.length < 8 ||
      password.length > 72
    ) {
      return res.status(400).json({
        status: "fail",
        message:
          "Enter a name, a username of 3–30 letters/numbers/dots/underscores/hyphens, and a password of 8–72 characters.",
      });
    }

    const existing = await User.findOne({ username });

    if (existing) {
      return res.status(409).json({
        status: "fail",
        message: "That username is already in use.",
      });
    }

    const staff = await User.create({
      name,
      username,
      password,
      role: "staff",
      isActive: true,
    });

    res.status(201).json({
      status: "success",
      staff: {
        id: staff._id,
        name: staff.name,
        username: staff.username,
        role: staff.role,
        isActive: staff.isActive,
        createdAt: staff.createdAt,
      },
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        status: "fail",
        message: "That username is already in use.",
      });
    }

    console.error("Create staff error:", error.message);

    res.status(500).json({
      status: "error",
      message: "Unable to create staff account.",
    });
  }
});

// Activate or deactivate a staff account.
router.patch("/staff/:id/status", async (req, res) => {
  try {
    if (typeof req.body.isActive !== "boolean") {
      return res.status(400).json({
        status: "fail",
        message: "isActive must be true or false.",
      });
    }

    const staff = await User.findOneAndUpdate(
      { _id: req.params.id, role: "staff" },
      { isActive: req.body.isActive },
      { new: true, runValidators: true }
    ).select("name username role isActive");

    if (!staff) {
      return res.status(404).json({
        status: "fail",
        message: "Staff account not found.",
      });
    }

    res.json({ status: "success", staff });
  } catch (error) {
    console.error("Update staff status error:", error.message);

    res.status(400).json({
      status: "error",
      message: "Unable to update staff account.",
    });
  }
});

export default router;
