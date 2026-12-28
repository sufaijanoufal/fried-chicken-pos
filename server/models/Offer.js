
import mongoose from "mongoose";

const comboItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },

    quantity: {
      type: Number,
      required: true,
      min: 1,
      default: 1,
    },
  },
  { _id: false }
);

const offerSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    type: {
      type: String,
      required: true,
      enum: [
        "product_discount",
        "percentage_discount",
        "quantity_price",
        "combo_offer",
      ],
    },

    // Used for product-based offers.
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      default: null,
    },

    // Products and quantities included in a combo offer.
    comboItems: {
      type: [comboItemSchema],
      default: [],
    },

    // Fixed discount in rupees or percentage, depending on type.
    discountValue: {
      type: Number,
      min: 0,
      default: 0,
    },

    // Required for quantity-based offers.
    minimumQuantity: {
      type: Number,
      min: 1,
      default: null,
    },

    // Special total price, e.g. 3 shawarmas for ₹200.
    // Also used as the total price of a combo offer.
    bundlePrice: {
      type: Number,
      min: 0,
      default: null,
    },

    // Required for bill-level offers.
    minimumBill: {
      type: Number,
      min: 0,
      default: 0,
    },

    startDate: {
      type: Date,
      default: null,
    },

    endDate: {
      type: Date,
      default: null,
    },

    isActive: {
      type: Boolean,
      default: true,
  },
  },
  { timestamps: true }
);                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       

const Offer = mongoose.model("Offer", offerSchema);

export default Offer;
