const mongoose = require("mongoose");

const rawMaterialSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, unique: true },
    quantity: { type: Number, required: true, default: 0 },
    unit: { type: String, required: true, default: "pcs" },
    reorderLevel: { type: Number, required: true, default: 0 }
  },
  { timestamps: true }
);

module.exports = mongoose.model("RawMaterial", rawMaterialSchema);