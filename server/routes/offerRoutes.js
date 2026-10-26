
import express from "express";
import {
  getOffers,
  createOffer,
  updateOffer,
  deactivateOffer,
} from "../controllers/offerController.js";
import { protect, restrictTo } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/", protect, getOffers);
router.post("/", protect, restrictTo("admin"), createOffer);
router.patch("/:id", protect, restrictTo("admin"), updateOffer);
router.patch(
  "/:id/deactivate",
  protect,
  restrictTo("admin"),
  deactivateOffer
);

export default router;
