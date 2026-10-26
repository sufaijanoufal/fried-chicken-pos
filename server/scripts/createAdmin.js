
import "dotenv/config";
import readline from "node:readline/promises";
import { stdin, stdout } from "node:process";
import mongoose from "mongoose";

import connectDB from "../config/db.js";
import User from "../models/User.js";

const rl = readline.createInterface({ input: stdin, output: stdout });

try {
  await connectDB();

  const existingAdmin = await User.findOne({ role: "admin" });

  if (existingAdmin) {
    console.log("An admin account already exists. Setup cancelled.");
    process.exitCode = 1;
  } else {
    const name = (await rl.question("Admin display name: ")).trim();
    const username = (
      await rl.question("Admin username: ")
    ).trim().toLowerCase();
    const password = await rl.question("Admin password (8+ characters): ");

    if (!name || username.length < 3 || password.length < 8) {
      throw new Error(
        "Name is required, username must be at least 3 characters, and password must be at least 8 characters."
      );
    }

    const existingUser = await User.findOne({ username });

    if (existingUser) {
      throw new Error("That username already exists. Choose another.");
    }

    await User.create({
      name,
      username,
      password,
      role: "admin",
      isActive: true,
    });

    console.log("Admin account created successfully.");
    console.log(`Username: ${username}`);
    console.log("Keep your password private.");
  }
} catch (error) {
  console.error("Admin setup failed:", error.message);
  process.exitCode = 1;
} finally {
  rl.close();
  await mongoose.disconnect();
}
