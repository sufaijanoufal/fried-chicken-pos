
import jwt from "jsonwebtoken";
import User from "../models/User.js";

export const login = async (req, res) => {
  try {
    const username = String(req.body.username || "")
      .trim()
      .toLowerCase();

    const password = req.body.password;

    if (
      !username ||
      typeof password !== "string" ||
      !password
    ) {
      return res.status(400).json({
        status: "fail",
        message: "Username and password are required.",
      });
    }

    const user = await User.findOne({ username }).select("+password");

    // Use the same response for unknown users and incorrect passwords.
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({
        status: "fail",
        message: "Invalid username or password.",
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        status: "fail",
        message: "This account has been disabled. Contact the admin.",
      });
    }

    const token = jwt.sign(
      {
        id: user._id.toString(),
      },
      process.env.JWT_SECRET,
      {
        expiresIn: process.env.JWT_EXPIRES_IN || "8h",
      }
    );

    return res.status(200).json({
      status: "success",
      token,
      user: {
        id: user._id,
        username: user.username,
        name: user.name,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Login error:", error.message);

    return res.status(500).json({
      status: "error",
      message: "Unable to process login.",
    });
  }
};
