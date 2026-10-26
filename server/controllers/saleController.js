
import mongoose from "mongoose";
import Sale from "../models/Sale.js";
import Product from "../models/Product.js";
import Offer from "../models/Offer.js";
import Counter from "../models/Counter.js";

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

      if (offer.type === "bill_discount") {
        const value = Number(offer.discountValue);
        const minimumBill = Number(offer.minimumBill || 0);

        if (
          !Number.isFinite(value) ||
          value <= 0 ||
          !Number.isFinite(minimumBill) ||
          minimumBill < 0
        ) {
          rejectOffer(`Offer "${offer.name}" has invalid settings.`);
        }

        if (subtotal < minimumBill) {
          rejectOffer(
            `Offer "${offer.name}" requires a minimum bill of ₹${minimumBill.toFixed(2)}.`
          );
        }

        if (applicationCount !== 1) {
          rejectOffer(
            `Offer "${offer.name}" can only be applied once per bill.`
          );
        }

        applicationDiscount = value;
      } else if (offer.type === "combo_offer") {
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


export const getSales = async (req, res) => {
  try {
    // Read pagination parameters from the URL.
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(
      100,
      Math.max(1, parseInt(req.query.limit, 10) || 10)
    );

    // Optional date filters: YYYY-MM-DD
    const { from, to } = req.query;
    const filter = {};

    if (from || to) {
      const createdAt = {};

      if (from) {
        const fromDate = new Date(`${from}T00:00:00.000`);
        if (
          !/^\d{4}-\d{2}-\d{2}$/.test(from) ||
          Number.isNaN(fromDate.getTime())
        ) {
          return res.status(400).json({
            status: "fail",
            message: "Invalid 'from' date. Use YYYY-MM-DD.",
          });
        }
        createdAt.$gte = fromDate;
      }

      if (to) {
        const toDate = new Date(`${to}T00:00:00.000`);
        if (
          !/^\d{4}-\d{2}-\d{2}$/.test(to) ||
          Number.isNaN(toDate.getTime())
        ) {
          return res.status(400).json({
            status: "fail",
            message: "Invalid 'to' date. Use YYYY-MM-DD.",
          });
        }

        // Include the entire selected end date.
        toDate.setDate(toDate.getDate() + 1);
        createdAt.$lt = toDate;
      }

      if (from && to && createdAt.$gte >= createdAt.$lt) {
        return res.status(400).json({
          status: "fail",
          message: "'from' date must be on or before 'to' date.",
        });
      }

      filter.createdAt = createdAt;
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

    const sale = await Sale.findById(id);

    if (!sale) {
      return res.status(404).json({
        status: "fail",
        message: "Sale not found.",
      });
    }

    // Cancellation is allowed only within 30 minutes.
    const CANCEL_WINDOW_MS = 30 * 60 * 1000;
    const saleTime = new Date(sale.createdAt).getTime();
    const currentTime = Date.now();

    if (currentTime - saleTime > CANCEL_WINDOW_MS) {
      return res.status(400).json({
        status: "fail",
        message:
          "This bill can only be cancelled within 30 minutes of billing.",
      });
    }

    if (sale.status === "cancelled") {
      return res.status(400).json({
        status: "fail",
        message: "This sale has already been cancelled.",
      });
    }

    sale.status = "cancelled";
    sale.cancelledAt = new Date();
    sale.cancelledBy = req.user._id;

    await sale.save();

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
    const now = new Date();

    const startOfDay = new Date(now);
    startOfDay.setHours(0, 0, 0, 0);

    const startOfTomorrow = new Date(startOfDay);
    startOfTomorrow.setDate(startOfTomorrow.getDate() + 1);

    const startOfMonth = new Date(
      now.getFullYear(),
      now.getMonth(),
      1
    );

    const startOfNextMonth = new Date(
      now.getFullYear(),
      now.getMonth() + 1,
      1
    );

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

    // Monthly figures are fetched only for admins.
    const summary = {
      totalSales: 0,
      billsToday: sales.length,
      cashSales: 0,
      cardSales: 0,
      upiSales: 0,
    };

    for (const sale of sales) {
      const amount = Number(sale.totalAmount) || 0;
      summary.totalSales += amount;

      if (sale.paymentMethod === "cash") {
        summary.cashSales += amount;
      } else if (sale.paymentMethod === "card") {
        summary.cardSales += amount;
      } else if (sale.paymentMethod === "upi") {
        summary.upiSales += amount;
      }
    }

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
        summary.monthlySales += amount;

        if (sale.paymentMethod === "cash") {
          summary.monthlyCashSales += amount;
        } else if (sale.paymentMethod === "card") {
          summary.monthlyCardSales += amount;
        } else if (sale.paymentMethod === "upi") {
          summary.monthlyUpiSales += amount;
        }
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

