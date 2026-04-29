const mongoose = require("mongoose");

const employeeSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },

    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true
    },

    department: {
      type: String,
      required: true,
      trim: true
    },

    salary: {
      type: Number,
      required: true,
      min: 0
    },

    status: {
      type: String,
      enum: ["Active", "Inactive", "On Leave"],
      default: "Active"
    },

    password: {
      type: String,
      default: null
    },

role: {
  type: String,
  enum: ["admin", "user"],
  default: "user"
},
 
hasSystemAccess: {
  type: Boolean,
  default: false
},

assignedRole: {
  type: String,
  default: ""
},

permissions: {
  type: [String],
  default: []
}
  },
  { timestamps: true }
);

module.exports = mongoose.model("Employee", employeeSchema);
