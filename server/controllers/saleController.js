
import mongoose from "mongoose";
import Sale from "../models/Sale.js";
import Product from "../models/Product.js";
import Offer from "../models/Offer.js";
import Counter from "../models/Counter.js";


const getIndiaDateRange = () => {
  const now = new Date();

  const indiaDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);

  const [year, month, day] = indiaDate.split("-").map(Number);

  // India is UTC+05:30.
  const startOfDay = Date.UTC(year, month - 1, day) - 330 * 60 * 1000;
  const startOfTomorrow = startOfDay + 24 * 60 * 60 * 1000;

  const startOfMonth =
    Date.UTC(year, month - 1, 1) - 330 * 60 * 1000;

  const startOfNextMonth =
    Date.UTC(year, month, 1) - 330 * 60 * 1000;

  return {
    startOfDay: new Date(startOfDay),
    startOfTomorrow: new Date(startOfTomorrow),
    startOfMonth: new Date(startOfMonth),
    startOfNextMonth: new Date(startOfNextMonth),
  };
};

const getIndiaDateStart = (dateString) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
    return null;
  }

  const [year, month, day] = dateString.split("-").map(Number);

  // Validate that the date actually exists.
  const checkDate = new Date(Date.UTC(year, month - 1, day));

  if (
    checkDate.getUTCFullYear() !== year ||
    checkDate.getUTCMonth() !== month - 1 ||
    checkDate.getUTCDate() !== day
  ) {
    return null;
  }

  // Convert midnight in India (UTC+05:30) to UTC.
  return new Date(
    Date.UTC(year, month - 1, day) - 330 * 60 * 1000
  );
};

export const createSale = async (req, res) => {
  try {
    const { items, paymentMethod } = req.body;

    // Support multiple offers and the legacy single-offer format.
    const offerApplications = Array.isArray(req.body.offerApplications)
      ? req.body.offerApplications
      : req.body.offerId
        ? [{ offerId: req.body.offerId, quantity: 1 }]
        : [];

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        status: "fail",
        message: "Please add at least one product to the bill.",
      });
    }

    if (!["cash", "card", "upi"].includes(paymentMethod)) {
      return res.status(400).json({
        status: "fail",
        message: "Invalid payment method.",
      });
    }

    const roundMoney = (amount) =>
      Math.round((amount + Number.EPSILON) * 100) / 100;

    // Validate and combine duplicate product IDs.
    const quantities = new Map();

    for (const item of items) {
      if (
        !item.productId ||
        !mongoose.isValidObjectId(item.productId) ||
        !Number.isInteger(item.quantity) ||
        item.quantity < 1
      ) {
        return res.status(400).json({
          status: "fail",
          message: "Invalid product or quantity.",
        });
      }

      const id = item.productId.toString();
      quantities.set(id, (quantities.get(id) || 0) + item.quantity);
    }

    const productIds = [...quantities.keys()];

    const products = await Product.find({
      _id: { $in: productIds },
      isAvailable: true,
    });

    if (products.length !== productIds.length) {
      return res.status(400).json({
        status: "fail",
        message: "One or more products are unavailable.",
      });
    }

    const productMap = new Map(
      products.map((product) => [product._id.toString(), product])
    );

    const saleItems = products.map((product) => {
      const quantity = quantities.get(product._id.toString());
      const unitPrice = Number(product.sellingPrice);

      return {
        product: product._id,
        name: product.name,
        unitPrice,
        quantity,
        lineTotal: roundMoney(unitPrice * quantity),
      };
    });

    const subtotal = roundMoney(
      saleItems.reduce((total, item) => total + item.lineTotal, 0)
    );

    let discountAmount = 0;
    const appliedOffers = [];
    const reservedQuantities = new Map();

    const rejectOffer = (message) => {
      const error = new Error(message);
      error.statusCode = 400;
      throw error;
    };

    for (const application of offerApplications) {
      const { offerId } = application;
      const applicationCount = application.quantity ?? 1;

      if (
        !offerId ||
        !mongoose.isValidObjectId(offerId) ||
        !Number.isInteger(applicationCount) ||
        applicationCount < 1 ||
        applicationCount > 100
      ) {
        rejectOffer("Invalid offer application.");
      }

      const offer = await Offer.findById(offerId);

      if (!offer || !offer.isActive) {
        rejectOffer("An applied offer is unavailable.");
      }

      const now = new Date();

      if (
        (offer.startDate && now < offer.startDate) ||
        (offer.endDate && now > offer.endDate)
      ) {
        rejectOffer(`Offer "${offer.name}" is not currently valid.`);
      }

      let applicationDiscount = 0;

       if (offer.type === "combo_offer") {
        if (
          !Array.isArray(offer.comboItems) ||
          offer.comboItems.length < 2 ||
          offer.bundlePrice == null ||
          !Number.isFinite(Number(offer.bundlePrice)) ||
          Number(offer.bundlePrice) < 0
        ) {
          rejectOffer(
            `Combo offer "${offer.name}" is not configured correctly.`
          );
        }

        const seenIds = new Set();
        const requirements = [];
        let normalComboTotal = 0;

        for (const comboItem of offer.comboItems) {
          const id = comboItem.product?.toString();
          const requiredQuantity = Number(comboItem.quantity);

          if (
            !id ||
            !mongoose.isValidObjectId(id) ||
            !Number.isInteger(requiredQuantity) ||
            requiredQuantity < 1 ||
            seenIds.has(id)
          ) {
            rejectOffer(
              `Combo offer "${offer.name}" contains invalid items.`
            );
          }

          seenIds.add(id);

          const product = productMap.get(id);

          if (!product) {
            rejectOffer(`Add all products required for "${offer.name}".`);
          }

          const totalRequired = requiredQuantity * applicationCount;
          const alreadyReserved = reservedQuantities.get(id) || 0;
          const cartQuantity = quantities.get(id) || 0;

          if (cartQuantity - alreadyReserved < totalRequired) {
            rejectOffer(
              `Not enough items in the bill to apply "${offer.name}" ${applicationCount} time(s).`
            );
          }

          requirements.push({ id, totalRequired });

          normalComboTotal +=
            Number(product.sellingPrice) * requiredQuantity;
        }

        normalComboTotal = roundMoney(normalComboTotal);
        const bundlePrice = roundMoney(Number(offer.bundlePrice));

        if (bundlePrice > normalComboTotal) {
          rejectOffer(
            `Combo price for "${offer.name}" exceeds its regular price.`
          );
        }

        for (const requirement of requirements) {
          const id = requirement.id;

          reservedQuantities.set(
            id,
            (reservedQuantities.get(id) || 0) +
              requirement.totalRequired
          );
        }

        applicationDiscount = roundMoney(
          (normalComboTotal - bundlePrice) * applicationCount
        );
      } else {
        const productId = offer.product?.toString();

        const eligibleItem = saleItems.find(
          (item) => item.product.toString() === productId
        );

        if (!eligibleItem) {
          rejectOffer(
            `Offer "${offer.name}" does not apply to any product in the bill.`
          );
        }

        // FIX: Define the discount value in the correct scope.
        const value = Number(offer.discountValue);

        if (
          ["product_discount", "percentage_discount"].includes(
            offer.type
          ) &&
          (!Number.isFinite(value) || value <= 0)
        ) {
          rejectOffer(
            `Offer "${offer.name}" has an invalid discount value.`
          );
        }

        switch (offer.type) {
          case "product_discount": {
            if (value > eligibleItem.unitPrice) {
              rejectOffer(
                `Discount for "${offer.name}" cannot exceed the product price.`
              );
            }

            const alreadyReserved =
              reservedQuantities.get(productId) || 0;

            if (
              (quantities.get(productId) || 0) - alreadyReserved <
              applicationCount
            ) {
              rejectOffer(
                `Not enough units to apply "${offer.name}" ${applicationCount} time(s).`
              );
            }

            reservedQuantities.set(
              productId,
              alreadyReserved + applicationCount
            );

            applicationDiscount = roundMoney(value * applicationCount);
            break;
          }

          case "percentage_discount": {
            if (value > 100) {
              rejectOffer(
                `Percentage discount for "${offer.name}" cannot exceed 100%.`
              );
            }

            const alreadyReserved =
              reservedQuantities.get(productId) || 0;

            if (
              (quantities.get(productId) || 0) - alreadyReserved <
              applicationCount
            ) {
              rejectOffer(
                `Not enough units to apply "${offer.name}" ${applicationCount} time(s).`
              );
            }

            reservedQuantities.set(
              productId,
              alreadyReserved + applicationCount
            );

            applicationDiscount = roundMoney(
              eligibleItem.unitPrice * (value / 100) * applicationCount
            );
            break;
          }

          case "quantity_price": {
            const minimumQuantity = Number(offer.minimumQuantity);
            const bundlePrice = Number(offer.bundlePrice);

            if (
              !Number.isInteger(minimumQuantity) ||
              minimumQuantity < 1 ||
              offer.bundlePrice == null ||
              !Number.isFinite(bundlePrice) ||
              bundlePrice < 0
            ) {
              rejectOffer(
                `Offer "${offer.name}" is not configured correctly.`
              );
            }

            const regularBundlePrice = roundMoney(
              eligibleItem.unitPrice * minimumQuantity
            );

            if (bundlePrice > regularBundlePrice) {
              rejectOffer(
                `Combo price for "${offer.name}" exceeds its regular price.`
              );
            }

            const required = minimumQuantity * applicationCount;
            const alreadyReserved =
              reservedQuantities.get(productId) || 0;

            if (
              (quantities.get(productId) || 0) - alreadyReserved <
              required
            ) {
              rejectOffer(
                `Add enough units to apply "${offer.name}" ${applicationCount} time(s).`
              );
            }

            reservedQuantities.set(
              productId,
              alreadyReserved + required
            );

            applicationDiscount = roundMoney(
              (regularBundlePrice - bundlePrice) * applicationCount
            );
            break;
          }

          default:
            rejectOffer(`Unsupported offer type: ${offer.type}.`);
        }
      }

      applicationDiscount = roundMoney(applicationDiscount);

      if (
        !Number.isFinite(applicationDiscount) ||
        applicationDiscount < 0
      ) {
        rejectOffer(
          `Offer "${offer.name}" produces an invalid discount.`
        );
      }

      if (
        roundMoney(discountAmount + applicationDiscount) >
        roundMoney(subtotal)
      ) {
        rejectOffer(
          `Offer "${offer.name}" would make the total discount exceed the bill value.`
        );
      }

      discountAmount = roundMoney(
        discountAmount + applicationDiscount
      );

      appliedOffers.push({
        offerId: offer._id,
        name: offer.name,
        discountAmount: applicationDiscount,
      });
    }

   const totalAmount = roundMoney(subtotal - discountAmount);
const firstOffer = appliedOffers[0];

// Atomically generate the next bill number.
const counter = await Counter.findOneAndUpdate(
  { _id: "billNumber" },
  { $inc: { sequence: 1 } },
  {
    new: true,
    upsert: true,
    setDefaultsOnInsert: true,
  }
);

const sale = await Sale.create({
  billNumber: counter.sequence,
  items: saleItems,
  subtotal,
  discountAmount,
  appliedOffers,
  appliedOffer: firstOffer
    ? {
        offerId: firstOffer.offerId,
        name: firstOffer.name,
      }
    : { offerId: null, name: null },
  totalAmount,
  paymentMethod,
  soldBy: req.user._id,
});

    return res.status(201).json({
      status: "success",
      message: "Sale completed successfully.",
      data: { sale },
    });
  } catch (error) {
    console.error("Create sale error:", error);

    return res.status(error.statusCode || 500).json({
      status: "fail",
      message: error.message || "Unable to create sale.",
    });
  }
};

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const getSales = async (req, res) => {
  try {
    // Read pagination parameters from the URL.
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(
      100,
      Math.max(1, parseInt(req.query.limit, 10) || 10)
    );

   // Optional date filters: YYYY-MM-DD (India calendar dates)
const { from, to, search } = req.query;
const filter = {};


if (from || to) {
  const createdAt = {};

  if (from) {
    const fromDate = getIndiaDateStart(from);

    if (!fromDate) {
      return res.status(400).json({
        status: "fail",
        message: "Invalid 'from' date. Use a valid YYYY-MM-DD date.",
      });
    }

    createdAt.$gte = fromDate;
  }

  if (to) {
    const toDate = getIndiaDateStart(to);

    if (!toDate) {
      return res.status(400).json({
        status: "fail",
        message: "Invalid 'to' date. Use a valid YYYY-MM-DD date.",
      });
    }

    // Add 24 hours so the entire selected end date is included.
    createdAt.$lt = new Date(
      toDate.getTime() + 24 * 60 * 60 * 1000
    );
  }

  if (from && to && createdAt.$gte >= createdAt.$lt) {
    return res.status(400).json({
      status: "fail",
      message: "'from' date must be on or before 'to' date.",
    });
  }

  filter.createdAt = createdAt;
}

// Search product names across all sales.
const productSearch = String(search || "").trim();

if (productSearch) {
  filter.items = {
    $elemMatch: {
      name: {
        $regex: escapeRegex(productSearch),
        $options: "i",
      },
    },
  };                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            
}

    // Count matching sales, then fetch only the requested page.
    const totalSales = await Sale.countDocuments(filter);

    const sales = await Sale.find(filter)
      .populate("soldBy", "name username")
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit);

    return res.status(200).json({
      status: "success",
      results: sales.length,
      pagination: {
        page,
        limit,
        totalSales,
        totalPages: Math.ceil(totalSales / limit),
      },
      data: { sales },
    });
  } catch (error) {
    console.error("Get sales error:", error.message);

    return res.status(500).json({
      status: "error",
      message: "Unable to load sales history.",
    });
  }
};


export const cancelSale = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        status: "fail",
        message: "Invalid sale ID.",
      });
    }

    const CANCEL_WINDOW_MS = 30 * 60 * 1000;
    const now = new Date();
    const cutoffTime = new Date(now.getTime() - CANCEL_WINDOW_MS);

    // Atomically cancel only a completed sale within the 30-minute window.
    const sale = await Sale.findOneAndUpdate(
      {
        _id: id,
        status: "completed",
        createdAt: { $gte: cutoffTime },
      },
      {
        $set: {
          status: "cancelled",
          cancelledAt: now,
          cancelledBy: req.user._id,
        },
      },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!sale) {
      // Find the sale to return the correct error message.
      const existingSale = await Sale.findById(id);

      if (!existingSale) {
        return res.status(404).json({
          status: "fail",
          message: "Sale not found.",
        });
      }

      if (existingSale.status === "cancelled") {
        return res.status(400).json({
          status: "fail",
          message: "This sale has already been cancelled.",
        });
      }

      return res.status(400).json({
        status: "fail",
        message:
          "This bill can only be cancelled within 30 minutes of billing.",
      });
    }

    return res.status(200).json({
      status: "success",
      message: "Sale cancelled successfully.",
      data: { sale },
    });
  } catch (error) {
    console.error("Cancel sale error:", error.message);

    return res.status(500).json({
      status: "error",
      message: "Unable to cancel the sale.",
    });
  }
};

export const getDashboardSummary = async (req, res) => {
  try {
    const {
      startOfDay,
      startOfTomorrow,
      startOfMonth,
      startOfNextMonth,
    } = getIndiaDateRange();

    const dailyFilter = {
      createdAt: {
        $gte: startOfDay,
        $lt: startOfTomorrow,
      },
      status: { $ne: "cancelled" },
    };

    // Staff see their own daily figures; admin sees all shop sales.
    if (req.user.role !== "admin") {
      dailyFilter.soldBy = req.user._id;
    }

    const sales = await Sale.find(dailyFilter).select(
      "totalAmount paymentMethod"
    );

    const summary = {
      totalSales: 0,
      billsToday: sales.length,
      cashSales: 0,
      cardSales: 0,
      upiSales: 0,
    };

    for (const sale of sales) {
      const amount = Number(sale.totalAmount) || 0;

      if (sale.paymentMethod === "cash") {
        summary.cashSales += amount;
      } else if (sale.paymentMethod === "card") {
        summary.cardSales += amount;
      } else if (sale.paymentMethod === "upi") {
        summary.upiSales += amount;
      }
    }

    summary.totalSales = summary.cashSales +
      summary.cardSales +
      summary.upiSales;

    // Monthly figures are fetched only for admins.
    if (req.user.role === "admin") {
      const monthlyFilter = {
        createdAt: {
          $gte: startOfMonth,
          $lt: startOfNextMonth,
        },
        status: { $ne: "cancelled" },
      };

      const monthlySalesRecords = await Sale.find(
        monthlyFilter
      ).select("totalAmount paymentMethod");

      summary.monthlySales = 0;
      summary.monthlyCashSales = 0;
      summary.monthlyCardSales = 0;
      summary.monthlyUpiSales = 0;

      for (const sale of monthlySalesRecords) {
        const amount = Number(sale.totalAmount) || 0;

        if (sale.paymentMethod === "cash") {
          summary.monthlyCashSales += amount;
        } else if (sale.paymentMethod === "card") {
          summary.monthlyCardSales += amount;
        } else if (sale.paymentMethod === "upi") {
          summary.monthlyUpiSales += amount;
        }
      }

      summary.monthlySales =
        summary.monthlyCashSales +
        summary.monthlyCardSales +
        summary.monthlyUpiSales;
    }

    // Keep monetary totals rounded to two decimal places.
    for (const key of [
      "totalSales",
      "cashSales",
      "cardSales",
      "upiSales",
      "monthlySales",
      "monthlyCashSales",
      "monthlyCardSales",
      "monthlyUpiSales",
    ]) {
      if (summary[key] !== undefined) {
        summary[key] = Math.round(
          (summary[key] + Number.EPSILON) * 100
        ) / 100;
      }
    }

    return res.status(200).json({
      status: "success",
      data: { summary },
    });
  } catch (error) {
    console.error("Dashboard summary error:", error);

    return res.status(500).json({
      status: "error",
      message: "Unable to load dashboard summary.",
    });
  }
};