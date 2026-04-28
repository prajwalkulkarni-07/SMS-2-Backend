import bcrypt from "bcrypt";
import pool from "./src/config/db.js";
import dotenv from "dotenv";

dotenv.config();

async function createAdmin() {
  try {
    console.log("🔐 Creating admin user...");

    const adminPassword = process.env.ADMIN_DEFAULT_PASSWORD || "Password@123";

    // Hash the password
    const hashedPassword = await bcrypt.hash(adminPassword, 10);

    // Check if admin already exists
    const existingAdmin = await pool.query(
      "SELECT id, email FROM users WHERE email = $1",
      ["admin@school.com"]
    );

    if (existingAdmin.rows.length > 0) {
      console.log("📝 Admin user already exists. Updating password...");
      
      // Update existing admin's password
      await pool.query(
        "UPDATE users SET password = $1, must_change_password = true WHERE email = $2",
        [hashedPassword, "admin@school.com"]
      );

      console.log("✅ Admin password updated successfully!");
      console.log("📧 Email: admin@school.com");
      console.log("🔑 Password:", adminPassword);
    } else {
      console.log("📝 Creating new admin user...");
      
      // Create new admin user
      const result = await pool.query(
        `INSERT INTO users (name, email, password, must_change_password, role, created_at)
         VALUES ($1, $2, $3, true, $4, NOW())
         RETURNING id, name, email, role`,
        ["Admin User", "admin@school.com", hashedPassword, "admin"]
      );

      console.log("✅ Admin user created successfully!");
      console.log("📧 Email: admin@school.com");
      console.log("🔑 Password:", adminPassword);
      console.log("👤 User ID:", result.rows[0].id);
    }

    // Verify the password works
    const verifyUser = await pool.query(
      "SELECT id, password FROM users WHERE email = $1",
      ["admin@school.com"]
    );

    const isValid = await bcrypt.compare(adminPassword, verifyUser.rows[0].password);
    console.log("\n🔍 Password verification:", isValid ? "✅ Valid" : "❌ Invalid");

    await pool.end();
    process.exit(0);
  } catch (error) {
    console.error("❌ Error:", error.message);
    console.error(error);
    await pool.end();
    process.exit(1);
  }
}

createAdmin();
