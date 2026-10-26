
import mongoose from "mongoose";
import Offer from "../models/Offer.js";
import Product from "../models/Product.js";

const allowedTypes = [
  "product_discount",
  "percentage_discount",
  "quantity_price",
  "bill_discount",
  "combo_offer",
];

const validateOffer = (data) => {
  const {
    name,
    type,
    product,
    comboItems = [],
    discountValue = 0,
    minimumQuantity,
    bundlePrice,
    minimumBill = 0,
    startDate,
    endDate,
  } = data;

  if (!name || !String(name).trim()) {
    return "Offer name is required.";
  }

  if (!allowedTypes.includes(type)) {
    return "Invalid offer type.";
  }

  if (
    !Number.isFinite(Number(discountValue)) ||
    Number(discountValue) < 0
  ) {
    return "Discount value must be zero or greater.";
  }

  if (
    !Number.isFinite(Number(minimumBill)) ||
    Number(minimumBill) < 0
  ) {
    return "Minimum bill must be zero or greater.";
  }

  // Normal product offers require one product.
  if (!["bill_discount", "combo_offer"].includes(type)) {
    if (!product || !mongoose.isValidObjectId(product)) {
      return "Please select a valid product.";
    }
  }

  if (
    type === "percentage_discount" &&
    (Number(discountValue) <= 0 || Number(discountValue) > 100)
  ) {
    return "Percentage discount must be greater than 0 and at most 100.";
  }

  if (
    ["product_discount","bill_discount"].includes(type) &&
    Number(discountValue) <= 0
  ) {
    return "Discount value must be greater than zero.";
  }

  // Quantity-based offers.
if (
  type === "quantity_price" &&
  (!Number.isInteger(Number(minimumQuantity)) ||
    Number(minimumQuantity) < 1)
) {
    return "Minimum quantity must be a positive whole number.";
  }

  if (
    ["quantity_price", "combo_offer"].includes(type) &&
    (!Number.isFinite(Number(bundlePrice)) || Number(bundlePrice) < 0)
  ) {
    return "Please enter a valid offer price.";
  }

  // Combo offers require at least two different products.
  if (type === "combo_offer") {
    if (!Array.isArray(comboItems) || comboItems.length < 2) {
      return "A combo offer must contain at least two products.";
    }

    const productIds = [];

    for (const item of comboItems) {
      if (
        !item.product ||
        !mongoose.isValidObjectId(item.product)
      ) {
        return "Every combo item must have a valid product.";
      }

      if (
        !Number.isInteger(Number(item.quantity)) ||
        Number(item.quantity) < 1
      ) {
        return "Each combo product quantity must be a positive whole number.";
      }

      productIds.push(String(item.product));
    }

    if (new Set(productIds).size !== productIds.length) {
      return "Select each product only once in a combo. Set its quantity instead.";
    }
  }

  if (startDate && Number.isNaN(Date.parse(startDate))) {
    return "Invalid start date.";
  }

  if (endDate && Number.isNaN(Date.parse(endDate))) {
    return "Invalid end date.";
  }

  if (startDate && endDate && new Date(endDate) < new Date(startDate)) {
    return "End date must be on or after the start date.";
  }

  return null;
};

const normalizeOffer = (data) => ({
  name: String(data.name).trim(),
  type: data.type,

  product:
    ["bill_discount", "combo_offer"].includes(data.type)
      ? null
      : data.product,

  comboItems:
    data.type === "combo_offer"
      ? data.comboItems.map((item) => ({
          product: item.product,
          quantity: Number(item.quantity),
        }))
      : [],

  discountValue: Number(data.discountValue ?? 0),
minimumQuantity:
  data.type === "quantity_price"
    ? Number(data.minimumQuantity)
    : null,

  bundlePrice: ["quantity_price", "combo_offer"].includes(data.type)
    ? Number(data.bundlePrice)
    : null,

  minimumBill: Number(data.minimumBill ?? 0),
  startDate: data.startDate || null,
  endDate: data.endDate || null,
  isActive: data.isActive ?? true,
  allowCombine: data.allowCombine ?? false,
});

// Verify that every product in a combo exists.
const validateComboProducts = async (comboItems) => {
  const ids = comboItems.map((item) => String(item.product));

  const products = await Product.find({
    _id: { $in: ids },
  }).select("_id");

  return products.length === new Set(ids).size;
};

const populateOffer = (query) =>
  query
    .populate("product", "name sellingPrice")
    .populate("comboItems.product", "name sellingPrice");

export const getOffers = async (req, res) => {
  try {
    const offers = await populateOffer(
      Offer.find().sort({ createdAt: -1 })
    );

    return res.status(200).json({
      status: "success",
      results: offers.length,
      offers,
    });
  } catch (error) {
    console.error("getOffers error:", error);

    return res.status(500).json({
      status: "error",
      message: "Failed to fetch offers.",
    });
  }
};

export const createOffer = async (req, res) => {
  try {
    const errorMessage = validateOffer(req.body);

    if (errorMessage) {
      return res.status(400).json({
        status: "fail",
        message: errorMessage,
      });
    }

    const { type, product, comboItems = [] } = req.body;

    if (type === "combo_offer") {
      const allProductsExist = await validateComboProducts(comboItems);

      if (!allProductsExist) {
        return res.status(404).json({
          status: "fail",
          message: "One or more combo products were not found.",
        });
      }
    } else if (type !== "bill_discount") {
      const selectedProduct = await Product.findById(product);

      if (!selectedProduct) {
        return res.status(404).json({
          status: "fail",
          message: "Selected product was not found.",
        });
      }
    }

    const offer = await Offer.create(normalizeOffer(req.body));
    await offer.populate([
      { path: "product", select: "name sellingPrice" },
      { path: "comboItems.product", select: "name sellingPrice" },
    ]);

    return res.status(201).json({
      status: "success",
      message: "Offer created successfully.",
      offer,
    });
  } catch (error) {
    console.error("createOffer error:", error);

    return res.status(500).json({
      status: "error",
      message: "Failed to create offer.",
    });
  }
};

export const updateOffer = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        status: "fail",
        message: "Invalid offer ID.",
      });
    }

    const existingOffer = await Offer.findById(req.params.id);

    if (!existingOffer) {
      return res.status(404).json({
        status: "fail",
        message: "Offer not found.",
      });
    }

    const mergedData = {
      ...existingOffer.toObject(),
      ...req.body,
    };

    const errorMessage = validateOffer(mergedData);

    if (errorMessage) {
      return res.status(400).json({
        status: "fail",
        message: errorMessage,
      });
    }

    if (mergedData.type === "combo_offer") {
      const allProductsExist = await validateComboProducts(
        mergedData.comboItems
      );

      if (!allProductsExist) {
        return res.status(404).json({
          status: "fail",
          message: "One or more combo products were not found.",
        });
      }
    } else if (mergedData.type !== "bill_discount") {
      const selectedProduct = await Product.findById(mergedData.product);

      if (!selectedProduct) {
        return res.status(404).json({
          status: "fail",
          message: "Selected product was not found.",
        });
      }
    }

    const updates = normalizeOffer(mergedData);

    const offer = await populateOffer(
      Offer.findByIdAndUpdate(
        req.params.id,
        updates,
        { new: true, runValidators: true }
      )
    );

    return res.status(200).json({
      status: "success",
      message: "Offer updated successfully.",
      offer,
    });
  } catch (error) {
    console.error("updateOffer error:", error);

    return res.status(500).json({
      status: "error",
      message: "Failed to update offer.",
    });
  }
};

export const deactivateOffer = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        status: "fail",
        message: "Invalid offer ID.",
      });
    }

    const offer = await Offer.findByIdAndUpdate(
      req.params.id,
      { isActive: false },
      { new: true }
    );

    if (!offer) {
      return res.status(404).json({
        status: "fail",
        message: "Offer not found.",
      });
    }

    return res.status(200).json({
      status: "success",
      message: "Offer deactivated successfully.",
      offer,
    });
  } catch (error) {
    console.error("deactivateOffer error:", error);

    return res.status(500).json({
      status: "error",
      message: "Failed to deactivate offer.",
    });
  }
};
