
import express from "express";
import {
  getProducts,
  createProduct,
  updateProduct,
  updateProductAvailability,
} from "../controllers/productController.js";
import {
  protect,
  restrictTo,
} from "../middleware/authMiddleware.js";
import {
  uploadProductImage,
  processProductImage,
} from "../middleware/uploadProductImage.js";

const router = express.Router();
const handleUpload = (req, res, next) =>
  uploadProductImage.single("image")(req, res, (err) =>
    err
      ? res.status(400).json({
          status: "fail",
          message: err.message,
        })
      : next()
  );
// List products
router.get("/", protect, getProducts);

// Create product (admin only)
router.post(
  "/",
  protect,
  restrictTo("admin"),
  handleUpload,
  processProductImage,
  createProduct
);
// Edit product name, selling price, or image (admin only)

router.patch(
  "/:id",
  protect,
  restrictTo("admin"),
  handleUpload,
  processProductImage,
  updateProduct
);

// Enable or disable product (admin only)
router.patch(
  "/:id/availability",
  protect,
  restrictTo("admin"),
  updateProductAvailability
);

export default router;
