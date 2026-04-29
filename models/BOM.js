const mongoose = require("mongoose");

const bomSchema = new mongoose.Schema(
  {
    finishedProduct: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "FinishedProduct",
      required: true
    },
    rawMaterial: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "RawMaterial",
      required: true
    },
    requiredQuantity: {
      type: Number,
      required: true,
      min: 0.001
    }
  },
  { timestamps: true }
);

bomSchema.index({ finishedProduct: 1, rawMaterial: 1 }, { unique: true });

module.exports = mongoose.model("BOM", bomSchema);