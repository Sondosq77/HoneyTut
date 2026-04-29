const mongoose = require("mongoose");

const finishedProductSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    type: { type: String, required: true, trim: true },
    size: { type: String, required: true, trim: true },
    salePrice: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 0, default: 0 }
  },
  { timestamps: true }
);

module.exports = mongoose.model("FinishedProduct", finishedProductSchema);