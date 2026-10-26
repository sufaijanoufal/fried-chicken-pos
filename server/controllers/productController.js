import Product from "../models/Product.js";
import fs from "fs/promises";
import path from "path";


const deleteProductImage = async (imagePath) => {
  if (!imagePath || typeof imagePath !== "string") return;

  const filename = path.basename(imagePath);

  // Only delete files from the product image folder.
  if (!/^product-[a-z0-9-]+\.(jpg|jpeg|png|webp)$/i.test(filename)) {
  return;
}

  const fullPath = path.join(
    process.cwd(),
    "uploads",
    "products",
    filename
  );

  try {
    await fs.unlink(fullPath);
  } catch (error) {
    if (error.code !== "ENOENT") {
      console.error("Delete product image error:", error.message);
    }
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

 
const image = req.file
  ? `/uploads/products/${req.file.filename}`
  : "";

const product = await Product.create({
  name,
  description,
  sellingPrice: Number(sellingPrice),
  image,
});


    return res.status(201).json({
      status: "success",
      product,
    });
  } catch (error) {
    console.error("Create product error:", error.message);

    return res.status(500).json({
      status: "error",
      message: "Unable to create product.",
    });
  }
};

// PATCH /api/products/:id
// Admin only. Update the name and/or selling price.

export const updateProduct = async (req, res) => {
  try {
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

    if (req.file) {
      updates.image = `/uploads/products/${req.file.filename}`;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        status: "fail",
        message:
          "Provide a product name, description,selling price, or image to update.",
      });
    }

    // Fetch the existing product before updating it.
    const existingProduct = await Product.findById(req.params.id);

    if (!existingProduct) {
      return res.status(404).json({
        status: "fail",
        message: "Product not found.",
      });
    }

    const oldImage = existingProduct.image;

    const product = await Product.findByIdAndUpdate(
      req.params.id,
      updates,
      { new: true, runValidators: true }
    );

    // Delete the previous image only after a successful update.
    if (req.file && oldImage) {
      await deleteProductImage(oldImage);
    }

    return res.status(200).json({
      status: "success",
      product,
    });
  } catch (error) {
    console.error("Update product error:", error.message);

    // Remove the newly uploaded file if the update failed.
    if (req.file) {
      await deleteProductImage(
        `/uploads/products/${req.file.filename}`
      );
    }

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
