
import "dotenv/config";
import path from "path";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import mongoose from "mongoose";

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

if (process.env.NODE_ENV === "production") {
  app.set("trust proxy", 1);
}

const PORT = process.env.PORT || 5001;

// Middleware
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));

const allowedOrigins =
  process.env.NODE_ENV === "production"
    ? [process.env.CLIENT_URL].filter(Boolean)
    : ["http://localhost:5173", process.env.CLIENT_URL].filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests without an Origin header (e.g. local tools).
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      callback(new Error("Not allowed by CORS"));
    },
  })
);

app.use(express.json({ limit: "1mb" }));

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
  const isDatabaseConnected = mongoose.connection.readyState === 1;

  res.status(isDatabaseConnected ? 200 : 503).json({
    status: isDatabaseConnected ? "success" : "error",
    message: isDatabaseConnected
      ? "Fried Chicken POS backend is running"
      : "Database connection unavailable",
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

// Handle unknown routes
app.use((req, res) => {
  res.status(404).json({
    status: "fail",
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// Centralized error handler
app.use((err, req, res, next) => {
  console.error("API Error:", err);

  // Malformed JSON
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({
      status: "fail",
      message: "Invalid JSON request body.",
    });
  }

  // CORS rejection
  if (err.message === "Not allowed by CORS") {
    return res.status(403).json({
      status: "fail",
      message: "This origin is not allowed.",
    });
  }

  const statusCode = err.statusCode || err.status || 500;

  return res.status(statusCode).json({
    status: "error",
    message:
      process.env.NODE_ENV === "production" && statusCode >= 500
        ? "Internal server error."
        : err.message || "Something went wrong.",
  });
});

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
     console.log(`Backend listening on port ${PORT}`);
    });
  } catch (error) {
    console.error("Failed to start backend:", error.message);
    process.exit(1);
  }
};

startServer();
