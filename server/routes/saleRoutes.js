
import express from "express";
import {
  createSale,
  getSales,
  getDashboardSummary,
  cancelSale,
} from "../controllers/saleController.js";
import {
  protect,
  restrictTo,
} from "../middleware/authMiddleware.js";

const router = express.Router();

// Dashboard summary: admin sees shop totals; staff see their own totals
router.get(
  "/dashboard-summary",
  protect,
  restrictTo("admin"),
  getDashboardSummary
);

// Admin and staff can create sales
router.post(
  "/",
  protect,
  restrictTo("admin", "staff"),
  createSale
);

// Only admin can view sales history
router.get(
  "/",
  protect,
  restrictTo("admin"),
  getSales
);
// Only admin can cancel a sale
router.patch(
  "/:id/cancel",
  protect,
  restrictTo("admin"),
  cancelSale
);

export default router;
