const express = require("express");
const path = require("path");
const session = require("express-session");
const bcrypt = require("bcryptjs");
require("dotenv").config();

const connectDB = require("./config/db");
const Employee = require("./models/Employee");
const Supplier = require("./models/Supplier");
const RawMaterial = require("./models/RawMaterial");
const FinishedProduct = require("./models/FinishedProduct");
const ProductionOrder = require("./models/ProductionOrder");
const PurchaseOrder = require("./models/PurchaseOrder");
const Sale = require("./models/Sale");
const BOM = require("./models/BOM");

const app = express();
const PORT = process.env.PORT || 3000;

connectDB();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(
  session({
    secret: "honeytut-secret-key",
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: false,
      httpOnly: true,
      maxAge: 1000 * 60 * 60 * 24
    }
  })
);

app.use("/images", express.static(path.join(__dirname, "images")));
app.use("/Pages/loginpage.css", express.static(path.join(__dirname, "Pages", "loginpage.css")));

function isAuthenticated(req, res, next) {
  if (req.session.user) return next();
  return res.redirect("/login");
}

function hasPermission(permission) {
  return async (req, res, next) => {
    try {
      if (!req.session.user) {
        return res.redirect("/login");
      }

      const employee = await Employee.findById(req.session.user.id);

      if (!employee) {
        return res.redirect("/login");
      }

      const permissions = employee.permissions || [];

      if (!permissions.includes(permission)) {
        return res.status(403).send("Access Denied");
      }

      return next();
    } catch (error) {
      console.error("Permission middleware error:", error);
      return res.status(500).send("Server error");
    }
  };
}

function sendPage(pageName) {
  return (req, res) => {
    res.sendFile(path.join(__dirname, "Pages", pageName));
  };
}

app.get("/", (req, res) => {
  if (req.session.user) return res.redirect("/dashboard");
  return res.redirect("/login");
});

app.get("/login", (req, res) => {
  if (req.session.user) return res.redirect("/dashboard");
  return res.sendFile(path.join(__dirname, "Pages", "LoginPage.html"));
});

app.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    const employee = await Employee.findOne({
      email: email.toLowerCase().trim()
    });

    if (!employee || !employee.hasSystemAccess || !employee.password) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password"
      });
    }

    if (employee.status !== "Active") {
      return res.status(403).json({
        success: false,
        message: "This account is not active"
      });
    }

    const isMatch = await bcrypt.compare(password, employee.password);

    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password"
      });
    }

    req.session.user = {
      id: employee._id,
      name: employee.name,
      email: employee.email,
      role: employee.role,
      department: employee.department
    };

    req.session.save((err) => {
      if (err) {
        console.error("Session save error:", err);
        return res.status(500).json({
          success: false,
          message: "Server error"
        });
      }

      return res.status(200).json({
        success: true,
        redirect: "/dashboard"
      });
    });
  } catch (error) {
    console.error("Login error:", error);
    return res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
});

app.get("/dashboard", isAuthenticated, sendPage("Dashboard.html"));

app.get("/Dashboard.html", isAuthenticated, sendPage("Dashboard.html"));
app.get("/HR-Employees.html", isAuthenticated, sendPage("HR-Employees.html"));
app.get("/HR-Authentication.html", isAuthenticated, sendPage("HR-Authentication.html"));
app.get("/Procurement-Suppliers.html", isAuthenticated, sendPage("Procurement-Suppliers.html"));
app.get("/Procurement-PurchaseOrders.html", isAuthenticated, sendPage("Procurement-PurchaseOrders.html"));
app.get("/Inventory-RawMaterials.html", isAuthenticated, sendPage("Inventory-RawMaterials.html"));
app.get("/Inventory-FinishedProducts.html", isAuthenticated, sendPage("Inventory-FinishedProducts.html"));
app.get("/Inventory-LowStock.html", isAuthenticated, sendPage("Inventory-LowStock.html"));
app.get("/Production-Orders.html", isAuthenticated, sendPage("Production-Orders.html"));
app.get("/Production-BOM.html", isAuthenticated, sendPage("Production-BOM.html"));
app.get("/Production-Execute.html", isAuthenticated, sendPage("Production-Execute.html"));
app.get("/Sales-Transactions.html", isAuthenticated, sendPage("Sales-Transactions.html"));
app.get("/Sales-AddSale.html", isAuthenticated, sendPage("Sales-AddSale.html"));
app.get("/Accounting-Transactions.html", isAuthenticated, sendPage("Accounting-Transactions.html"));
app.get("/Accounting-Payments.html", isAuthenticated, sendPage("Accounting-Payments.html"));
app.get("/Accounting-Revenue.html", isAuthenticated, sendPage("Accounting-Revenue.html"));

app.get("/me", async (req, res) => {
  try {
    if (!req.session.user) {
      return res.status(401).json({
        success: false,
        message: "Not logged in"
      });
    }

    const user = await Employee.findById(req.session.user.id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    return res.json({
      success: true,
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
        assignedRole: user.assignedRole || "",
        permissions: user.permissions || []
      }
    });
  } catch (error) {
    console.error("Get current user error:", error);
    return res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
});

/* Dashboard APIs */

app.get("/api/dashboard/summary", isAuthenticated, async (req, res) => {
  try {
    const [
      totalEmployees,
      activeSuppliers,
      rawMaterials,
      finishedProducts,
      lowStockAlerts
    ] = await Promise.all([
      Employee.countDocuments(),
      Supplier.countDocuments(),
      RawMaterial.countDocuments(),
      FinishedProduct.countDocuments(),
      RawMaterial.countDocuments({
        $expr: { $lte: ["$quantity", "$reorderLevel"] }
      })
    ]);

    return res.json({
      totalEmployees,
      activeSuppliers,
      rawMaterials,
      finishedProducts,
      lowStockAlerts
    });
  } catch (error) {
    console.error("Dashboard summary error:", error);
    return res.status(500).json({ message: "Failed to load dashboard summary" });
  }
});

app.get("/api/dashboard/production-status", isAuthenticated, async (req, res) => {
  try {
    const [completed, inProgress, pending] = await Promise.all([
      ProductionOrder.countDocuments({ status: "Completed" }),
      ProductionOrder.countDocuments({ status: "In Progress" }),
      ProductionOrder.countDocuments({ status: "Pending" })
    ]);

    return res.json({
      activeOrders: (inProgress || 0) + (pending || 0),
      completed: completed || 0,
      inProgress: inProgress || 0,
      pending: pending || 0
    });
  } catch (error) {
    console.error("Production status error:", error);
    return res.status(500).json({ message: "Failed to load production status" });
  }
});

app.get("/api/dashboard/recent-activities", isAuthenticated, async (req, res) => {
  try {
    const [purchaseOrders, productionOrders, sales] = await Promise.all([
      PurchaseOrder.find()
        .populate("supplier")
        .populate("material")
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),

      ProductionOrder.find()
        .populate("product")
        .populate("employee")
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),

      Sale.find()
        .populate("product")
        .sort({ createdAt: -1 })
        .limit(5)
        .lean()
    ]);

    const purchaseActivities = purchaseOrders.map((po) => ({
      type: "Purchase Order",
      icon: "🛒",
      details: `${po.quantity || 0} ${(po.material && po.material.unit) || ""} of ${po.material?.name || "Material"}`,
      reference: `PO-${po._id.toString().slice(-6).toUpperCase()}`,
      department: "Procurement",
      date: new Date(po.createdAt).toLocaleDateString(),
      status: po.status || "Unpaid",
      statusClass: po.status === "Paid" || po.status === "Received" ? "completed" : "pending"
    }));

    const productionActivities = productionOrders.map((order) => ({
      type: "Production",
      icon: "🏭",
      details: `${order.quantity || 0} units of ${order.product?.name || "Product"}`,
      reference: `PR-${order._id.toString().slice(-6).toUpperCase()}`,
      department: "Production",
      date: new Date(order.createdAt).toLocaleDateString(),
      status: order.status || "Pending",
      statusClass:
        order.status === "Completed"
          ? "completed"
          : order.status === "In Progress"
          ? "progress"
          : "pending"
    }));

    const salesActivities = sales.map((sale) => ({
      type: "Sale",
      icon: "💰",
      details: `${sale.quantity || 0} units sold to ${sale.customer || "Customer"}`,
      reference: `SA-${sale._id.toString().slice(-6).toUpperCase()}`,
      department: "Sales",
      date: new Date(sale.createdAt).toLocaleDateString(),
      status: "Completed",
      statusClass: "completed"
    }));

    const activities = [
      ...purchaseActivities,
      ...productionActivities,
      ...salesActivities
    ]
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 10);

    return res.json(activities);
  } catch (error) {
    console.error("Recent activities error:", error);
    return res.status(500).json({ message: "Failed to load recent activities" });
  }
});

app.get("/api/dashboard/inventory-activity", isAuthenticated, async (req, res) => {
  try {
    function getLocalDateKey(date) {
      const d = new Date(date);
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    }

    const today = new Date();
    today.setHours(23, 59, 59, 999);

    const startDate = new Date();
    startDate.setDate(today.getDate() - 6);
    startDate.setHours(0, 0, 0, 0);

    const [purchaseOrders, productionOrders, sales] = await Promise.all([
      PurchaseOrder.find({ createdAt: { $gte: startDate, $lte: today } }).lean(),
      ProductionOrder.find({ createdAt: { $gte: startDate, $lte: today } }).lean(),
      Sale.find({ createdAt: { $gte: startDate, $lte: today } }).lean()
    ]);

    const dayMap = {};

    for (let i = 0; i < 7; i++) {
      const d = new Date(startDate);
      d.setDate(startDate.getDate() + i);

      const key = getLocalDateKey(d);
      const label = d.toLocaleDateString("en-US", { weekday: "short" });

      dayMap[key] = {
        label,
        materialsAdded: 0,
        materialsUsed: 0,
        productsSold: 0
      };
    }

    purchaseOrders.forEach((po) => {
      const key = getLocalDateKey(po.createdAt);
      if (dayMap[key]) {
        dayMap[key].materialsAdded += Number(po.quantity || 0);
      }
    });

    productionOrders.forEach((order) => {
      const key = getLocalDateKey(order.createdAt);
      if (dayMap[key]) {
        dayMap[key].materialsUsed += Number(order.quantity || 0);
      }
    });

    sales.forEach((sale) => {
      const key = getLocalDateKey(sale.createdAt);
      if (dayMap[key]) {
        dayMap[key].productsSold += Number(sale.quantity || 0);
      }
    });

    return res.json(Object.values(dayMap));
  } catch (error) {
    console.error("Inventory activity error:", error);
    return res.status(500).json({ message: "Failed to load inventory activity" });
  }
});

/* Employee APIs */

// GET all employees
app.get("/api/employees", isAuthenticated, async (req, res) => {
  try {
    const employees = await Employee.find().sort({ createdAt: -1 });

    const formattedEmployees = employees.map((employee) => ({
      id: employee._id.toString(),
      name: employee.name,
      email: employee.email,
      department: employee.department,
      salary: employee.salary,
      status: employee.status
    }));

    return res.json(formattedEmployees);
  } catch (error) {
    console.error("Get employees error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load employees"
    });
  }
});

// CREATE employee
app.post("/api/employees", isAuthenticated, async (req, res) => {
  try {
    const { name, email, department, salary, status } = req.body;

    if (!name || !email || !department || salary === undefined || !status) {
      return res.status(400).json({
        success: false,
        message: "All fields are required"
      });
    }

    const existingEmployee = await Employee.findOne({
      email: email.toLowerCase().trim()
    });

    if (existingEmployee) {
      return res.status(409).json({
        success: false,
        message: "Employee with this email already exists"
      });
    }

    const newEmployee = await Employee.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      department: department.trim(),
      salary: Number(salary),
      status,
      password: null,
      role: "user",
      hasSystemAccess: false
    });

    return res.status(201).json({
      id: newEmployee._id.toString(),
      name: newEmployee.name,
      email: newEmployee.email,
      department: newEmployee.department,
      salary: newEmployee.salary,
      status: newEmployee.status
    });
  } catch (error) {
    console.error("Create employee error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to create employee"
    });
  }
});

// DELETE employee
app.delete("/api/employees/:id", isAuthenticated, async (req, res) => {
  try {
    const deletedEmployee = await Employee.findByIdAndDelete(req.params.id);

    if (!deletedEmployee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found"
      });
    }

    return res.json({
      success: true,
      message: "Employee deleted successfully"
    });
  } catch (error) {
    console.error("Delete employee error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to delete employee"
    });
  }
});

// UPDATE employee
app.put("/api/employees/:id", isAuthenticated, async (req, res) => {
  try {
    const { name, email, department, salary, status } = req.body;

    if (!name || !email || !department || salary === undefined || !status) {
      return res.status(400).json({
        success: false,
        message: "All fields are required"
      });
    }

    const existingEmployee = await Employee.findOne({
      email: email.toLowerCase().trim(),
      _id: { $ne: req.params.id }
    });

    if (existingEmployee) {
      return res.status(409).json({
        success: false,
        message: "Employee with this email already exists"
      });
    }

    const updatedEmployee = await Employee.findByIdAndUpdate(
      req.params.id,
      {
        name: name.trim(),
        email: email.toLowerCase().trim(),
        department: department.trim(),
        salary: Number(salary),
        status
      },
      { new: true, runValidators: true }
    );

    if (!updatedEmployee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found"
      });
    }

    return res.json({
      success: true,
      message: "Employee updated successfully",
      employee: {
        id: updatedEmployee._id.toString(),
        name: updatedEmployee.name,
        email: updatedEmployee.email,
        department: updatedEmployee.department,
        salary: updatedEmployee.salary,
        status: updatedEmployee.status
      }
    });
  } catch (error) {
    console.error("Update employee error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update employee"
    });
  }
});

/* Authentication / Access Management APIs */

// Get all employees with access info
app.get("/api/auth/employees", isAuthenticated, async (req, res) => {
  try {
    const employees = await Employee.find().sort({ createdAt: -1 });

    const formatted = employees.map((employee) => ({
      id: employee._id.toString(),
      name: employee.name,
      email: employee.email,
      department: employee.department,
      status: employee.status,
      role: employee.role || "user",
      assignedRole: employee.assignedRole || "",
      permissions: employee.permissions || [],
      hasSystemAccess: employee.hasSystemAccess || false
    }));

    return res.json(formatted);
  } catch (error) {
    console.error("Load auth employees error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load authentication records"
    });
  }
});

app.put("/api/auth/permissions/:id", isAuthenticated, async (req, res) => {
  try {
    const { id } = req.params;
    const { role, permissions } = req.body;

    const employee = await Employee.findByIdAndUpdate(
      id,
      {
        assignedRole: role,
        permissions: permissions || [],
        hasSystemAccess: true
      },
      { new: true }
    );

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found"
      });
    }

    return res.json({
      success: true,
      message: "Permissions updated successfully",
      employee: {
        id: employee._id.toString(),
        name: employee.name,
        email: employee.email,
        department: employee.department,
        status: employee.status,
        role: employee.role,
        assignedRole: employee.assignedRole || "",
        permissions: employee.permissions || [],
        hasSystemAccess: employee.hasSystemAccess
      }
    });
  } catch (error) {
    console.error("Update permissions error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update permissions"
    });
  }
});

// Grant or create system access for an employee
app.post("/api/auth/employees/:id/access", isAuthenticated, async (req, res) => {
  try {
    const { password, role } = req.body;

    if (!password || !role) {
      return res.status(400).json({
        success: false,
        message: "Password and role are required"
      });
    }

    if (!["admin", "user"].includes(role)) {
      return res.status(400).json({
        success: false,
        message: "Invalid role"
      });
    }

    const employee = await Employee.findById(req.params.id);

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found"
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    employee.password = hashedPassword;
    employee.role = role;
    employee.hasSystemAccess = true;

    await employee.save();

    return res.json({
      success: true,
      message: "System access granted successfully",
      employee: {
        id: employee._id.toString(),
        name: employee.name,
        email: employee.email,
        department: employee.department,
        status: employee.status,
        role: employee.role,
        hasSystemAccess: employee.hasSystemAccess
      }
    });
  } catch (error) {
    console.error("Grant access error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to grant access"
    });
  }
});

// Update role
app.patch("/api/auth/employees/:id/role", isAuthenticated, async (req, res) => {
  try {
    const { role } = req.body;

    if (!["admin", "user"].includes(role)) {
      return res.status(400).json({
        success: false,
        message: "Invalid role"
      });
    }

    const employee = await Employee.findByIdAndUpdate(
      req.params.id,
      { role, hasSystemAccess: true },
      { new: true }
    );

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found"
      });
    }

    return res.json({
      success: true,
      message: "Role updated successfully",
      employee: {
        id: employee._id.toString(),
        name: employee.name,
        email: employee.email,
        department: employee.department,
        status: employee.status,
        role: employee.role,
        hasSystemAccess: employee.hasSystemAccess
      }
    });
  } catch (error) {
    console.error("Update role error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update role"
    });
  }
});

// Reset password
app.patch("/api/auth/employees/:id/password", isAuthenticated, async (req, res) => {
  try {
    const { password } = req.body;

    if (!password) {
      return res.status(400).json({
        success: false,
        message: "Password is required"
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const employee = await Employee.findByIdAndUpdate(
      req.params.id,
      {
        password: hashedPassword,
        hasSystemAccess: true
      },
      { new: true }
    );

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found"
      });
    }

    return res.json({
      success: true,
      message: "Password updated successfully"
    });
  } catch (error) {
    console.error("Reset password error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to reset password"
    });
  }
});

// Remove system access
app.patch("/api/auth/employees/:id/revoke", isAuthenticated, async (req, res) => {
  try {
    const employee = await Employee.findByIdAndUpdate(
      req.params.id,
      {
        hasSystemAccess: false,
        password: null
      },
      { new: true }
    );

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found"
      });
    }

    return res.json({
      success: true,
      message: "System access revoked successfully",
      employee: {
        id: employee._id.toString(),
        name: employee.name,
        email: employee.email,
        department: employee.department,
        status: employee.status,
        role: employee.role,
        hasSystemAccess: employee.hasSystemAccess
      }
    });
  } catch (error) {
    console.error("Revoke access error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to revoke access"
    });
  }
});

/* Suppliers APIs */

// Get all suppliers
app.get("/api/suppliers", isAuthenticated, async (req, res) => {
  try {
    const suppliers = await Supplier.find().sort({ createdAt: -1 });
    return res.json(suppliers);
  } catch (error) {
    console.error("Get suppliers error:", error);
    return res.status(500).json({ message: "Failed to load suppliers" });
  }
});

// Get one supplier by ID
app.get("/api/suppliers/:id", isAuthenticated, async (req, res) => {
  try {
    const supplier = await Supplier.findById(req.params.id);

    if (!supplier) {
      return res.status(404).json({ message: "Supplier not found" });
    }

    return res.json(supplier);
  } catch (error) {
    console.error("Get supplier by ID error:", error);
    return res.status(500).json({ message: "Failed to load supplier" });
  }
});

// Create supplier
app.post("/api/suppliers", isAuthenticated, async (req, res) => {
  try {
    const { name, phone, email } = req.body;

    if (!name || !phone || !email) {
      return res.status(400).json({
        success: false,
        message: "Name, phone, and email are required"
      });
    }

    const existingSupplier = await Supplier.findOne({
      email: email.toLowerCase().trim()
    });

    if (existingSupplier) {
      return res.status(400).json({
        success: false,
        message: "A supplier with this email already exists"
      });
    }

    const supplier = await Supplier.create({
      name: name.trim(),
      phone: phone.trim(),
      email: email.toLowerCase().trim()
    });

    return res.status(201).json({
      success: true,
      message: "Supplier created successfully",
      supplier
    });
  } catch (error) {
    console.error("Create supplier error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to create supplier"
    });
  }
});

// Update supplier
app.put("/api/suppliers/:id", isAuthenticated, async (req, res) => {
  try {
    const { name, phone, email } = req.body;

    if (!name || !phone || !email) {
      return res.status(400).json({
        success: false,
        message: "Name, phone, and email are required"
      });
    }

    const existingSupplier = await Supplier.findOne({
      email: email.toLowerCase().trim(),
      _id: { $ne: req.params.id }
    });

    if (existingSupplier) {
      return res.status(400).json({
        success: false,
        message: "Another supplier already uses this email"
      });
    }

    const updatedSupplier = await Supplier.findByIdAndUpdate(
      req.params.id,
      {
        name: name.trim(),
        phone: phone.trim(),
        email: email.toLowerCase().trim()
      },
      { new: true, runValidators: true }
    );

    if (!updatedSupplier) {
      return res.status(404).json({
        success: false,
        message: "Supplier not found"
      });
    }

    return res.json({
      success: true,
      message: "Supplier updated successfully",
      supplier: updatedSupplier
    });
  } catch (error) {
    console.error("Update supplier error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update supplier"
    });
  }
});

// Delete supplier
app.delete("/api/suppliers/:id", isAuthenticated, async (req, res) => {
  try {
    const deletedSupplier = await Supplier.findByIdAndDelete(req.params.id);

    if (!deletedSupplier) {
      return res.status(404).json({
        success: false,
        message: "Supplier not found"
      });
    }

    return res.json({
      success: true,
      message: "Supplier deleted successfully"
    });
  } catch (error) {
    console.error("Delete supplier error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to delete supplier"
    });
  }
});

/* Purchase Orders APIs */

function formatPurchaseOrder(po) {
  return {
    id: po._id.toString(),
    supplier: po.supplier?.name || "-",
    supplierId: po.supplier?._id?.toString() || null,
    material: po.material?.name || "-",
    materialId: po.material?._id?.toString() || null,
    materialUnit: po.material?.unit || "",
    quantity: po.quantity,
    unitPrice: po.unitPrice,
    status: po.status,
    dueDate: po.dueDate ? new Date(po.dueDate).toISOString().split("T")[0] : "-",
    paymentDate: po.paymentDate ? new Date(po.paymentDate).toISOString().split("T")[0] : "-",
    createdAt: po.createdAt
  };
}

// GET all purchase orders
app.get("/api/purchase-orders", isAuthenticated, async (req, res) => {
  try {
    const purchaseOrders = await PurchaseOrder.find()
      .populate("supplier")
      .populate("material")
      .sort({ createdAt: -1 });

    return res.json(purchaseOrders.map(formatPurchaseOrder));
  } catch (error) {
    console.error("Get purchase orders error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load purchase orders"
    });
  }
});

// CREATE purchase order
app.post("/api/purchase-orders", isAuthenticated, async (req, res) => {
  try {
    const { supplier, material, quantity, unitPrice, status, dueDate } = req.body;

    if (!supplier || !material || !quantity || unitPrice === undefined) {
      return res.status(400).json({
        success: false,
        message: "Supplier, material, quantity, and unit price are required"
      });
    }

    const supplierDoc = await Supplier.findById(supplier);
    if (!supplierDoc) {
      return res.status(404).json({
        success: false,
        message: "Supplier not found"
      });
    }

    const materialDoc = await RawMaterial.findById(material);
    if (!materialDoc) {
      return res.status(404).json({
        success: false,
        message: "Raw material not found"
      });
    }

    const purchaseOrder = await PurchaseOrder.create({
      supplier: supplierDoc._id,
      material: materialDoc._id,
      quantity: Number(quantity),
      unitPrice: Number(unitPrice),
      status: status || "Unpaid",
      dueDate: dueDate ? new Date(dueDate) : null,
      paymentDate: null
    });

    const populatedPO = await PurchaseOrder.findById(purchaseOrder._id)
      .populate("supplier")
      .populate("material");

    return res.status(201).json(formatPurchaseOrder(populatedPO));
  } catch (error) {
    console.error("Create purchase order error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to create purchase order"
    });
  }
});

// UPDATE purchase order status
app.patch("/api/purchase-orders/:id/status", isAuthenticated, async (req, res) => {
  try {
    const { status } = req.body;

    if (!["Unpaid", "Paid", "Received"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid purchase order status"
      });
    }

    const purchaseOrder = await PurchaseOrder.findById(req.params.id).populate("material");

    if (!purchaseOrder) {
      return res.status(404).json({
        success: false,
        message: "Purchase order not found"
      });
    }

    const previousStatus = purchaseOrder.status;

    if (status === "Paid" && previousStatus !== "Paid" && previousStatus !== "Received") {
      await RawMaterial.findByIdAndUpdate(
        purchaseOrder.material._id,
        { $inc: { quantity: Number(purchaseOrder.quantity) } }
      );

      purchaseOrder.paymentDate = new Date();
    }

    if (status === "Unpaid") {
      purchaseOrder.paymentDate = null;
    }

    purchaseOrder.status = status;
    await purchaseOrder.save();

    const updatedPO = await PurchaseOrder.findById(req.params.id)
      .populate("supplier")
      .populate("material");

    return res.json({
      success: true,
      message: `Purchase order marked as ${status}`,
      purchaseOrder: formatPurchaseOrder(updatedPO)
    });
  } catch (error) {
    console.error("Update purchase order status error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update purchase order status"
    });
  }
});

// DELETE purchase order
app.delete("/api/purchase-orders/:id", isAuthenticated, async (req, res) => {
  try {
    const deletedPO = await PurchaseOrder.findByIdAndDelete(req.params.id);

    if (!deletedPO) {
      return res.status(404).json({
        success: false,
        message: "Purchase order not found"
      });
    }

    return res.json({
      success: true,
      message: "Purchase order deleted successfully"
    });
  } catch (error) {
    console.error("Delete purchase order error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to delete purchase order"
    });
  }
});

/* Raw Materials APIs */

function formatRawMaterial(material) {
  return {
    id: material._id.toString(),
    name: material.name,
    quantity: material.quantity,
    unit: material.unit,
    reorderLevel: material.reorderLevel
  };
}

// GET all raw materials
app.get("/api/raw-materials", isAuthenticated, async (req, res) => {
  try {
    const materials = await RawMaterial.find().sort({ createdAt: -1 });
    return res.json(materials.map(formatRawMaterial));
  } catch (error) {
    console.error("Get raw materials error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load raw materials"
    });
  }
});

// CREATE raw material
app.post("/api/raw-materials", isAuthenticated, async (req, res) => {
  try {
    const { name, quantity, unit, reorderLevel } = req.body;

    if (!name || quantity === undefined || !unit || reorderLevel === undefined) {
      return res.status(400).json({
        success: false,
        message: "Name, quantity, unit, and reorder level are required"
      });
    }

    const existingMaterial = await RawMaterial.findOne({
      name: name.trim()
    });

    if (existingMaterial) {
      return res.status(409).json({
        success: false,
        message: "Raw material with this name already exists"
      });
    }

    const newMaterial = await RawMaterial.create({
      name: name.trim(),
      quantity: Number(quantity),
      unit,
      reorderLevel: Number(reorderLevel)
    });

    return res.status(201).json(formatRawMaterial(newMaterial));
  } catch (error) {
    console.error("Create raw material error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to create raw material"
    });
  }
});

// DELETE raw material
app.delete("/api/raw-materials/:id", isAuthenticated, async (req, res) => {
  try {
    const deletedMaterial = await RawMaterial.findByIdAndDelete(req.params.id);

    if (!deletedMaterial) {
      return res.status(404).json({
        success: false,
        message: "Raw material not found"
      });
    }

    return res.json({
      success: true,
      message: "Raw material deleted successfully"
    });
  } catch (error) {
    console.error("Delete raw material error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to delete raw material"
    });
  }
});

/* Finished Products APIs */

function formatFinishedProduct(product) {
  return {
    id: product._id.toString(),
    name: product.name,
    type: product.type,
    size: product.size,
    salePrice: product.salePrice,
    quantity: product.quantity,
    createdAt: product.createdAt
  };
}

// GET all finished products
app.get("/api/finished-products", isAuthenticated, async (req, res) => {
  try {
    const products = await FinishedProduct.find().sort({ createdAt: -1 });

    return res.json(products.map(formatFinishedProduct));
  } catch (error) {
    console.error("Get finished products error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load finished products"
    });
  }
});

// CREATE finished product
app.post("/api/finished-products", isAuthenticated, async (req, res) => {
  try {
    const { name, type, size, salePrice, quantity } = req.body;

    if (!name || !type || !size || salePrice === undefined || quantity === undefined) {
      return res.status(400).json({
        success: false,
        message: "Name, type, size, sale price, and quantity are required"
      });
    }

    const existingProduct = await FinishedProduct.findOne({
      name: name.trim(),
      type: type.trim(),
      size: size.trim()
    });

    if (existingProduct) {
      return res.status(409).json({
        success: false,
        message: "This finished product already exists"
      });
    }

    const newProduct = await FinishedProduct.create({
      name: name.trim(),
      type: type.trim(),
      size: size.trim(),
      salePrice: Number(salePrice),
      quantity: Number(quantity)
    });

    return res.status(201).json(formatFinishedProduct(newProduct));
  } catch (error) {
    console.error("Create finished product error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to create finished product"
    });
  }
});

// DELETE finished product
app.delete("/api/finished-products/:id", isAuthenticated, async (req, res) => {
  try {
    const deletedProduct = await FinishedProduct.findByIdAndDelete(req.params.id);

    if (!deletedProduct) {
      return res.status(404).json({
        success: false,
        message: "Finished product not found"
      });
    }

    return res.json({
      success: true,
      message: "Finished product deleted successfully"
    });
  } catch (error) {
    console.error("Delete finished product error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to delete finished product"
    });
  }
});

/* Production Orders APIs */

function formatProductionOrder(order) {
  return {
    id: order._id.toString(),
    product: order.product?.name || "-",
    productId: order.product?._id?.toString() || null,
    employee: order.employee?.name || "-",
    employeeId: order.employee?._id?.toString() || null,
    quantity: order.quantity,
    productionDate: order.productionDate
      ? new Date(order.productionDate).toISOString().split("T")[0]
      : "",
    status: order.status,
    createdAt: order.createdAt
  };
}

// UPDATE production order status
app.patch("/api/production-orders/:id/status", isAuthenticated, async (req, res) => {
  try {
    const { status } = req.body;

    if (!["Pending", "In Progress", "Completed"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid production order status"
      });
    }

    const updatedOrder = await ProductionOrder.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true, runValidators: true }
    )
      .populate("product")
      .populate("employee");

    if (!updatedOrder) {
      return res.status(404).json({
        success: false,
        message: "Production order not found"
      });
    }

    return res.json({
      success: true,
      message: "Production order status updated successfully",
      order: formatProductionOrder(updatedOrder)
    });
  } catch (error) {
    console.error("Update production order status error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update production order status"
    });
  }
});

// GET all production orders
app.get("/api/production-orders", isAuthenticated, async (req, res) => {
  try {
    const orders = await ProductionOrder.find()
      .populate("product")
      .populate("employee")
      .sort({ createdAt: -1 });

    return res.json(orders.map(formatProductionOrder));
  } catch (error) {
    console.error("Get production orders error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load production orders"
    });
  }
});

// CREATE production order
app.post("/api/production-orders", isAuthenticated, async (req, res) => {
  try {
    const { product, employee, quantity, productionDate, status } = req.body;

    // ✅ تحقق كامل
    if (!product || !employee || !quantity || !productionDate) {
      return res.status(400).json({
        success: false,
        message: "Product, employee, quantity, and production date are required"
      });
    }

    const productDoc = await FinishedProduct.findById(product);
    if (!productDoc) {
      return res.status(404).json({
        success: false,
        message: "Finished product not found"
      });
    }

    const employeeDoc = await Employee.findById(employee);
    if (!employeeDoc) {
      return res.status(404).json({
        success: false,
        message: "Employee not found"
      });
    }

    // ✅ تصحيح التاريخ
    const parsedDate = new Date(productionDate);

    if (isNaN(parsedDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: "Invalid production date"
      });
    }

    // ✅ الحفظ
    const order = await ProductionOrder.create({
      product: productDoc._id,
      employee: employeeDoc._id,
      quantity: Number(quantity),
      productionDate: parsedDate,
      status: status || "Pending"
    });

    const populatedOrder = await ProductionOrder.findById(order._id)
      .populate("product")
      .populate("employee");

    return res.status(201).json(formatProductionOrder(populatedOrder));
  } catch (error) {
    console.error("Create production order error:", error);

    // 👈 مهم عشان نشوف الخطأ الحقيقي لو صار شي
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// DELETE production order
app.delete("/api/production-orders/:id", isAuthenticated, async (req, res) => {
  try {
    const deletedOrder = await ProductionOrder.findByIdAndDelete(req.params.id);

    if (!deletedOrder) {
      return res.status(404).json({
        success: false,
        message: "Production order not found"
      });
    }

    return res.json({
      success: true,
      message: "Production order deleted successfully"
    });
  } catch (error) {
    console.error("Delete production order error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to delete production order"
    });
  }
});

// UPDATE production order status
app.patch("/api/production-orders/:id/status", isAuthenticated, async (req, res) => {
  try {
    const { status } = req.body;

    const allowedStatuses = ["Pending", "In Progress", "Completed"];

    if (!status || !allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid production order status"
      });
    }

    const updatedOrder = await ProductionOrder.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true, runValidators: true }
    )
      .populate("product")
      .populate("employee");

    if (!updatedOrder) {
      return res.status(404).json({
        success: false,
        message: "Production order not found"
      });
    }

    return res.json({
      success: true,
      message: "Production order status updated successfully",
      order: formatProductionOrder(updatedOrder)
    });
  } catch (error) {
    console.error("Update production order status error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update production order status"
    });
  }
});

/* Execute Production API */

app.post("/api/production-orders/:id/execute", isAuthenticated, async (req, res) => {
  try {
    const order = await ProductionOrder.findById(req.params.id).populate("product");

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Production order not found"
      });
    }

    if (order.status === "Completed") {
      return res.status(400).json({
        success: false,
        message: "Production order already completed"
      });
    }

    const bomRecords = await BOM.find({
      finishedProduct: order.product._id
    }).populate("rawMaterial");

    if (!bomRecords.length) {
      return res.status(400).json({
        success: false,
        message: "No BOM found for this product"
      });
    }

    for (const bom of bomRecords) {
      const requiredTotal = Number(bom.requiredQuantity) * Number(order.quantity);

      if (Number(bom.rawMaterial.quantity) < requiredTotal) {
        return res.status(400).json({
          success: false,
          message: `Not enough ${bom.rawMaterial.name}. Required: ${requiredTotal}, Available: ${bom.rawMaterial.quantity}`
        });
      }
    }

    for (const bom of bomRecords) {
      const requiredTotal = Number(bom.requiredQuantity) * Number(order.quantity);

      await RawMaterial.findByIdAndUpdate(bom.rawMaterial._id, {
        $inc: { quantity: -requiredTotal }
      });
    }

    await FinishedProduct.findByIdAndUpdate(order.product._id, {
      $inc: { quantity: Number(order.quantity) }
    });

    order.status = "Completed";
    await order.save();

    return res.json({
      success: true,
      message: "Production executed successfully"
    });
  } catch (error) {
    console.error("Execute production error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to execute production"
    });
  }
});

/* BOM APIs */

function formatBomRecord(record) {
  return {
    id: record._id.toString(),
    finishedProduct: record.finishedProduct?.name || "-",
    finishedProductId: record.finishedProduct?._id?.toString() || null,
    rawMaterial: record.rawMaterial?.name || "-",
    rawMaterialId: record.rawMaterial?._id?.toString() || null,
    requiredQuantity: record.requiredQuantity,
    unit: record.rawMaterial?.unit || "-",
    createdAt: record.createdAt
  };
}

// GET all BOM records
app.get("/api/bom", isAuthenticated, async (req, res) => {
  try {
    const bomRecords = await BOM.find()
      .populate("finishedProduct")
      .populate("rawMaterial")
      .sort({ createdAt: -1 });

    return res.json(bomRecords.map(formatBomRecord));
  } catch (error) {
    console.error("Get BOM error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load BOM records"
    });
  }
});

// CREATE BOM record
app.post("/api/bom", isAuthenticated, async (req, res) => {
  try {
    const { finishedProduct, rawMaterial, requiredQuantity } = req.body;

    if (!finishedProduct || !rawMaterial || requiredQuantity === undefined) {
      return res.status(400).json({
        success: false,
        message: "Finished product, raw material, and required quantity are required"
      });
    }

    const finishedProductDoc = await FinishedProduct.findById(finishedProduct);
    if (!finishedProductDoc) {
      return res.status(404).json({
        success: false,
        message: "Finished product not found"
      });
    }

    const rawMaterialDoc = await RawMaterial.findById(rawMaterial);
    if (!rawMaterialDoc) {
      return res.status(404).json({
        success: false,
        message: "Raw material not found"
      });
    }

    const existingBom = await BOM.findOne({
      finishedProduct: finishedProductDoc._id,
      rawMaterial: rawMaterialDoc._id
    });

    if (existingBom) {
      return res.status(409).json({
        success: false,
        message: "This BOM record already exists for that product and raw material"
      });
    }

    const newBom = await BOM.create({
      finishedProduct: finishedProductDoc._id,
      rawMaterial: rawMaterialDoc._id,
      requiredQuantity: Number(requiredQuantity)
    });

    const populatedBom = await BOM.findById(newBom._id)
      .populate("finishedProduct")
      .populate("rawMaterial");

    return res.status(201).json(formatBomRecord(populatedBom));
  } catch (error) {
    console.error("Create BOM error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to create BOM record"
    });
  }
});

// DELETE BOM record
app.delete("/api/bom/:id", isAuthenticated, async (req, res) => {
  try {
    const deletedBom = await BOM.findByIdAndDelete(req.params.id);

    if (!deletedBom) {
      return res.status(404).json({
        success: false,
        message: "BOM record not found"
      });
    }

    return res.json({
      success: true,
      message: "BOM record deleted successfully"
    });
  } catch (error) {
    console.error("Delete BOM error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to delete BOM record"
    });
  }
});

/* Sales APIs */

function formatSale(sale) {
  return {
    id: sale._id.toString(),
    product: sale.product?.name || "-",
    productId: sale.product?._id?.toString() || null,
    customer: sale.customer,
    quantity: sale.quantity,
    unitPrice: sale.unitPrice,
    date: sale.date ? new Date(sale.date).toISOString().split("T")[0] : "-",
    createdAt: sale.createdAt
  };
}

// GET all sales
app.get("/api/sales", isAuthenticated, async (req, res) => {
  try {
    const sales = await Sale.find()
      .populate("product")
      .sort({ createdAt: -1 });

    return res.json(sales.map(formatSale));
  } catch (error) {
    console.error("Get sales error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load sales"
    });
  }
});

// CREATE sale
app.post("/api/sales", isAuthenticated, async (req, res) => {
  try {
    const { product, customer, quantity, unitPrice, date } = req.body;

    if (!product || !customer || !quantity || unitPrice === undefined || !date) {
      return res.status(400).json({
        success: false,
        message: "Product, customer, quantity, unit price, and date are required"
      });
    }

    const productDoc = await FinishedProduct.findById(product);

    if (!productDoc) {
      return res.status(404).json({
        success: false,
        message: "Finished product not found"
      });
    }

    const numericQuantity = Number(quantity);
    const numericUnitPrice = Number(unitPrice);

    if (productDoc.quantity < numericQuantity) {
      return res.status(400).json({
        success: false,
        message: `Not enough stock. Available: ${productDoc.quantity}`
      });
    }

    const newSale = await Sale.create({
      product: productDoc._id,
      customer: customer.trim(),
      quantity: numericQuantity,
      unitPrice: numericUnitPrice,
      date: new Date(date)
    });

    await FinishedProduct.findByIdAndUpdate(productDoc._id, {
      $inc: { quantity: -numericQuantity }
    });

    const populatedSale = await Sale.findById(newSale._id).populate("product");

    return res.status(201).json(formatSale(populatedSale));
  } catch (error) {
    console.error("Create sale error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to create sale"
    });
  }
});

// DELETE sale
app.delete("/api/sales/:id", isAuthenticated, async (req, res) => {
  try {
    const sale = await Sale.findById(req.params.id);

    if (!sale) {
      return res.status(404).json({
        success: false,
        message: "Sale not found"
      });
    }

    await FinishedProduct.findByIdAndUpdate(sale.product, {
      $inc: { quantity: Number(sale.quantity) }
    });

    await Sale.findByIdAndDelete(req.params.id);

    return res.json({
      success: true,
      message: "Sale deleted successfully"
    });
  } catch (error) {
    console.error("Delete sale error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to delete sale"
    });
  }
});

/* Payments APIs */

app.get("/api/payments", isAuthenticated, async (req, res) => {
  try {
    const payments = await PurchaseOrder.find({
      status: { $in: ["Unpaid", "Paid"] }
    })
      .populate("supplier")
      .populate("material")
      .sort({ createdAt: -1 });

    const formatted = payments.map((po) => ({
      id: po._id.toString(),
      purchaseOrder: `PO-${po._id.toString().slice(-6).toUpperCase()}`,
      supplier: po.supplier?.name || "-",
      amount: Number(po.quantity || 0) * Number(po.unitPrice || 0),
      dueDate: po.dueDate ? new Date(po.dueDate).toISOString().split("T")[0] : "-",
      paymentStatus: po.status,
      paymentDate: po.paymentDate ? new Date(po.paymentDate).toISOString().split("T")[0] : "-"
    }));

    return res.json(formatted);
  } catch (error) {
    console.error("Get payments error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load payments"
    });
  }
});

/* Accounting Transactions APIs */

app.get("/api/accounting-transactions", isAuthenticated, async (req, res) => {
  try {
    const [sales, purchaseOrders] = await Promise.all([
      Sale.find()
        .populate("product")
        .sort({ createdAt: -1 })
        .lean(),

      PurchaseOrder.find({
        status: { $in: ["Paid", "Received"] }
      })
        .populate("supplier")
        .populate("material")
        .sort({ createdAt: -1 })
        .lean()
    ]);

    const salesTransactions = sales.map((sale) => ({
      id: sale._id.toString(),
      reference: `SA-${sale._id.toString().slice(-6).toUpperCase()}`,
      type: "Income",
      amount: Number(sale.quantity || 0) * Number(sale.unitPrice || 0),
      date: sale.date
        ? new Date(sale.date).toISOString().split("T")[0]
        : new Date(sale.createdAt).toISOString().split("T")[0],
      department: "Sales",
      status: "Completed"
    }));

    const paymentTransactions = purchaseOrders.map((po) => ({
      id: po._id.toString(),
      reference: `PO-${po._id.toString().slice(-6).toUpperCase()}`,
      type: "Expense",
      amount: Number(po.quantity || 0) * Number(po.unitPrice || 0),
      date: po.paymentDate
        ? new Date(po.paymentDate).toISOString().split("T")[0]
        : new Date(po.createdAt).toISOString().split("T")[0],
      department: "Accounting",
      status: po.status
    }));

    const transactions = [...salesTransactions, ...paymentTransactions].sort(
      (a, b) => new Date(b.date) - new Date(a.date)
    );

    return res.json(transactions);
  } catch (error) {
    console.error("Get accounting transactions error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load accounting transactions"
    });
  }
});

app.post("/api/logout", (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      console.error("Logout error:", err);
      return res.status(500).json({
        success: false,
        message: "Failed to logout"
      });
    }

    res.clearCookie("connect.sid");

    return res.json({
      success: true,
      message: "Logged out successfully"
    });
  });
});

app.get("/logout", (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      console.error("Logout error:", err);
      return res.status(500).send("Logout failed");
    }

    res.clearCookie("connect.sid");
    return res.redirect("/login");
  });
});

app.use((req, res) => {
  res.status(404).send("404 - Page not found");
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});