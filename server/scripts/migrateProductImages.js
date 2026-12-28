
import "dotenv/config";
import mongoose from "mongoose";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import Product from "../models/Product.js";
import cloudinary from "../config/cloudinary.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const uploadsDirectory = path.resolve(
  __dirname,
  "../uploads/products"
);

const isDryRun = process.argv.includes("--dry-run");

const uploadToCloudinary = (filePath) => {
  return new Promise((resolve, reject) => {
    cloudinary.uploader.upload(
      filePath,
      {
        folder: "fried-chicken-pos/products",
        resource_type: "image",
        format: "webp",
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    );
  });
};

const migrateProductImages = async () => {
  let migrated = 0;
  let failed = 0;

  try {
    await mongoose.connect(process.env.MONGO_URI);

    console.log("MongoDB connected:", mongoose.connection.name);
    console.log(isDryRun ? "\nDRY RUN — no changes will be made.\n" : "\nStarting image migration...\n");

    const products = await Product.find({
      image: { $regex: /^\/uploads\/products\// },
    });

    console.log(`Found ${products.length} products with local image paths.\n`);

    for (const product of products) {
      const filename = path.basename(product.image);
      const filePath = path.join(uploadsDirectory, filename);

      console.log(`Product: ${product.name}`);
      console.log(`Image: ${filename}`);

      if (!fs.existsSync(filePath)) {
        console.error("FAILED: Local image file not found.\n");
        failed++;
        continue;
      }

      if (isDryRun) {
        console.log("DRY RUN: File exists. Ready for upload.\n");
        migrated++;
        continue;
      }

      let uploadedImage;

      try {
        uploadedImage = await uploadToCloudinary(filePath);

        if (!uploadedImage?.secure_url || !uploadedImage?.public_id) {
  throw new Error("Cloudinary did not return a valid image URL and public ID.");
}

        product.image = uploadedImage.secure_url;
        product.imagePublicId = uploadedImage.public_id;

        await product.save();

        console.log("Uploaded and database updated successfully.\n");
        migrated++;
      } catch (error) {
        console.error("Migration failed:", error.message);

        // Remove an uploaded image if saving its database record failed.
        if (uploadedImage?.public_id) {
          try {
            await cloudinary.uploader.destroy(uploadedImage.public_id, {
              resource_type: "image",
            });
          } catch (cleanupError) {
            console.error("Cloudinary cleanup failed:", cleanupError.message);
          }
        }

        failed++;
      }
    }

    console.log("\n========== MIGRATION SUMMARY ==========");
    console.log(`Ready / migrated: ${migrated}`);
    console.log(`Skipped: ${skipped}`);
    console.log(`Failed: ${failed}`);
    console.log("=======================================\n");
  } catch (error) {
    console.error("Migration script error:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
    console.log("MongoDB disconnected.");
  }
};

migrateProductImages();
