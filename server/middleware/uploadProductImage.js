
import multer from "multer";
import path from "path";
import fs from "fs/promises";
import sharp from "sharp";
import { randomUUID } from "crypto";

const uploadDir = path.join(
  process.cwd(),
  "uploads",
  "products"
);

await fs.mkdir(uploadDir, { recursive: true });

const allowedMimeTypes = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

// Store the upload in memory first so the original file
// is not saved to disk before its contents are validated.
const uploadProductImage = multer({
  storage: multer.memoryStorage(),

  fileFilter: (req, file, cb) => {
    if (!allowedMimeTypes.includes(file.mimetype)) {
      return cb(
        new Error("Only JPG, PNG, and WebP images are allowed.")
      );
    }

    cb(null, true);
  },

  limits: {
    fileSize: 2 * 1024 * 1024,
    files: 1,
  },
});

export const processProductImage = async (req, res, next) => {
  if (!req.file) return next();

  let outputPath;

  try {
    const options = {
      limitInputPixels: 20_000_000,
      failOn: "error",
    };

    // Validate the actual image contents, not just its MIME type.
    const metadata = await sharp(req.file.buffer, options).metadata();

    if (
      !["jpeg", "png", "webp"].includes(metadata.format) ||
      !metadata.width ||
      !metadata.height
    ) {
      return res.status(400).json({
        status: "fail",
        message: "Upload a valid JPG, PNG, or WebP image.",
      });
    }

    const filename = `product-${randomUUID()}.webp`;
    outputPath = path.join(uploadDir, filename);

    const result = await sharp(req.file.buffer, options)
      .rotate()
      .resize({
        width: 800,
        height: 800,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 80, effort: 4 })
      .toFile(outputPath);

    // Keep the properties expected by your existing controller.
    req.file.filename = filename;
    req.file.path = outputPath;
    req.file.destination = uploadDir;
    req.file.mimetype = "image/webp";
    req.file.size = result.size;
    req.file.width = result.width;
    req.file.height = result.height;

    delete req.file.buffer;

    return next();
  } catch (error) {
    if (outputPath) {
      await fs.unlink(outputPath).catch(() => {});
    }

    console.error("Product image processing failed:", error.message);

    return res.status(400).json({
      status: "fail",
      message:
        "Unable to process this image. Please upload a valid JPG, PNG, or WebP image.",
    });
  }
};
export { uploadProductImage };
export default uploadProductImage;
