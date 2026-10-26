
import "dotenv/config";
import path from "path";
import express from "express";
import cors from "cors";
import helmet from "helmet";

import connectDB from "./config/db.js";

import authRoutes from "./routes/authRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import productRoutes from "./routes/productRoutes.js";
import saleRoutes from "./routes/saleRoutes.js";
import offerRoutes from "./routes/offerRoutes.js";

import {
  protect,
  restrictTo,
} from "./middleware/authMiddleware.js";

const app = express();
const PORT = process.env.PORT || 5001;

// Middleware
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(cors());
app.use(express.json());

// Serve product images
app.use(
  "/uploads/products",
  express.static(
    path.join(process.cwd(), "uploads", "products")
  )
);

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/products", productRoutes);
app.use("/api/sales", saleRoutes);
app.use("/api/offers", offerRoutes);

// Health check
app.get("/api/health", (req, res) => {
  res.status(200).json({
    status: "success",
    message: "Fried Chicken POS backend is running",
  });
});

// Get current authenticated user
app.get("/api/auth/me", protect, (req, res) => {
  res.status(200).json({
    status: "success",
    user: {
      id: req.user._id,
      username: req.user.username,
      name: req.user.name,
      role: req.user.role,
    },
  });
});

// Admin access test
app.get(
  "/api/auth/admin-test",
  protect,
  restrictTo("admin"),
  (req, res) => {
    res.status(200).json({
      status: "success",
      message: "Admin access verified.",
    });
  }
);

// Start server
const startServer = async () => {
  if (!process.env.MONGO_URI || !process.env.JWT_SECRET) {
    console.error(
      "Missing MONGO_URI or JWT_SECRET in .env"
    );
    process.exit(1);
  }

  try {
    await connectDB();

    app.listen(PORT, "0.0.0.0", () => {
      console.log(
        `Backend running at http://127.0.0.1:${PORT}`
      );
    });
  } catch (error) {
    console.error("Failed to start backend:", error.message);
    process.exit(1);
  }
};

startServer();
