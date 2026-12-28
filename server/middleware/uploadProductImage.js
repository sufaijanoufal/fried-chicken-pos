
import multer from "multer";
import sharp from "sharp";

const allowedMimeTypes = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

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

   if (!req.file.buffer || req.file.size === 0) {
    return res.status(400).json({
      status: "fail",
      message: "The uploaded image is empty.",
    });
  }

  try {
    const options = {
      limitInputPixels: 20_000_000,
      failOn: "error",
    };

    // Validate actual image contents.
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

    // Resize and convert the image to WebP in memory.
    const { data, info } = await sharp(req.file.buffer, options)
      .rotate()
      .resize({
        width: 800,
        height: 800,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 80, effort: 4 })
      .toBuffer({ resolveWithObject: true });

    req.file.buffer = data;
    req.file.mimetype = "image/webp";
    req.file.size = info.size;
    req.file.width = info.width;
    req.file.height = info.height;

    return next();
  } catch (error) {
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
