import mongoose from "mongoose";
import Product from "../models/Product.js";
import cloudinary from "../config/cloudinary.js";

// Upload processed image buffer to Cloudinary.
const uploadProductImageToCloudinary = (file) => {
  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: "fried-chicken-pos/products",
        resource_type: "image",
        format: "webp",
      },
      (error, result) => {
       if (error) return reject(error);

if (!result?.secure_url || !result?.public_id) {
  return reject(new Error("Invalid Cloudinary upload response."));
}

resolve(result);
      }
    );

    uploadStream.end(file.buffer);
  });
};

// Delete an image from Cloudinary.
const deleteProductImage = async (publicId) => {
  if (!publicId) return;

  try {
    await cloudinary.uploader.destroy(publicId, {
      resource_type: "image",
    });
  } catch (error) {
    console.error("Delete Cloudinary image error:", error.message);
  }
};

// GET /api/products
// Admin sees all products; staff see available products only.
export const getProducts = async (req, res) => {
  try {
    const filter =
      req.user.role === "admin" ? {} : { isAvailable: true };

    const products = await Product.find(filter).sort({ name: 1 });

    return res.status(200).json({
      status: "success",
      results: products.length,
      products,
    });
  } catch (error) {
    console.error("Get products error:", error.message);

    return res.status(500).json({
      status: "error",
      message: "Unable to load products.",
    });
  }
};

// POST /api/products
// Admin only.
export const createProduct = async (req, res) => {
  let uploadedImage;

  try {
    const name = String(req.body.name || "").trim();
    const description = String(req.body.description || "").trim();
    const sellingPrice = req.body.sellingPrice;

    if (description.length > 500) {
      return res.status(400).json({
        status: "fail",
        message: "Description must be 500 characters or fewer.",
      });
    }

    if (!name || name.length > 100) {
      return res.status(400).json({
        status: "fail",
        message:
          "Product name is required and must be 100 characters or fewer.",
      });
    }

    if (
      sellingPrice === undefined ||
      sellingPrice === null ||
      sellingPrice === "" ||
      !Number.isFinite(Number(sellingPrice)) ||
      Number(sellingPrice) < 0
    ) {
      return res.status(400).json({
        status: "fail",
        message: "Enter a valid selling price of zero or more.",
      });
    }

    if (req.file) {
      uploadedImage = await uploadProductImageToCloudinary(req.file);
    }

    const product = await Product.create({
      name,
      description,
      sellingPrice: Number(sellingPrice),
      image: uploadedImage?.secure_url || "",
      imagePublicId: uploadedImage?.public_id || "",
    });

    return res.status(201).json({
      status: "success",
      product,
    });
  } catch (error) {
    if (uploadedImage?.public_id) {
      await deleteProductImage(uploadedImage.public_id);
    }

 console.error("Create product error:", {
  message: error.message,
  http_code: error.http_code,
  name: error.name,
  response: error.response?.body || error.response?.data,
  headers: error.response?.headers,
});

    return res.status(500).json({
      status: "error",
      message: "Unable to create product.",
    });
  }
};

// PATCH /api/products/:id
// Admin only.
export const updateProduct = async (req, res) => {
  let uploadedImage;

  try {

    if (!mongoose.isValidObjectId(req.params.id)) {
  return res.status(400).json({
    status: "fail",
    message: "Invalid product ID.",
  });
}

    const updates = {};

    if (typeof req.body.description === "string") {
      const description = req.body.description.trim();

      if (description.length > 500) {
        return res.status(400).json({
          status: "fail",
          message: "Description must be 500 characters or fewer.",
        });
      }

      updates.description = description;
    }

    if (typeof req.body.name === "string") {
      const name = req.body.name.trim();

      if (!name || name.length > 100) {
        return res.status(400).json({
          status: "fail",
          message:
            "Product name is required and must be 100 characters or fewer.",
        });
      }

      updates.name = name;
    }

    if (req.body.sellingPrice !== undefined) {
      const price = req.body.sellingPrice;

      if (
        price === "" ||
        price === null ||
        !Number.isFinite(Number(price)) ||
        Number(price) < 0
      ) {
        return res.status(400).json({
          status: "fail",
          message: "Enter a valid selling price of zero or more.",
        });
      }

      updates.sellingPrice = Number(price);
    }

    const existingProduct = await Product.findById(req.params.id);

    if (!existingProduct) {
      return res.status(404).json({
        status: "fail",
        message: "Product not found.",
      });
    }

    if (req.file) {
      uploadedImage = await uploadProductImageToCloudinary(req.file);

      updates.image = uploadedImage.secure_url;
      updates.imagePublicId = uploadedImage.public_id;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        status: "fail",
        message:
          "Provide a product name, description, selling price, or image to update.",
      });
    }

    const product = await Product.findByIdAndUpdate(
      req.params.id,
      updates,
      { new: true, runValidators: true }
    );
                                                                                                                                                                                                                                   
    if (!product) {
  if (uploadedImage?.public_id) {
    await deleteProductImage(uploadedImage.public_id);
  }

  return res.status(404).json({
    status: "fail",
    message: "Product not found.",
  });
}

    // Delete the old image only after the database update succeeds.
    if (uploadedImage && existingProduct.imagePublicId) {
      await deleteProductImage(existingProduct.imagePublicId);
    }

    return res.status(200).json({
      status: "success",
      product,
    });
  } catch (error) {
    if (uploadedImage?.public_id) {
      await deleteProductImage(uploadedImage.public_id);
    }

    console.error("Update product error:", error.message);

    if (error.name === "CastError") {
      return res.status(400).json({
        status: "fail",
        message: "Invalid product ID.",
      });
    }

    return res.status(500).json({
      status: "error",
      message: "Unable to update product.",
    });
  }
};

// PATCH /api/products/:id/availability
// Admin only.
export const updateProductAvailability = async (req, res) => {
  try {

    if (!mongoose.isValidObjectId(req.params.id)) {
  return res.status(400).json({
    status: "fail",
    message: "Invalid product ID.",
  });
}

    if (typeof req.body.isAvailable !== "boolean") {
      return res.status(400).json({
        status: "fail",
        message: "isAvailable must be true or false.",
      });
    }

    const product = await Product.findByIdAndUpdate(
      req.params.id,
      { isAvailable: req.body.isAvailable },
      { new: true, runValidators: true }
    );

    if (!product) {
      return res.status(404).json({
        status: "fail",
        message: "Product not found.",
      });
    }

    return res.status(200).json({
      status: "success",
      product,
    });
  } catch (error) {
    console.error("Update product availability error:", error.message);

    if (error.name === "CastError") {
      return res.status(400).json({
        status: "fail",
        message: "Invalid product ID.",
      });
    }

    return res.status(500).json({
      status: "error",
      message: "Unable to update product availability.",
    });
  }
};