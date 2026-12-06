const path = require("path");
const dotenv = require("dotenv");

const envPath = path.resolve(__dirname, "../../.env");
console.log("Loading env from:", envPath);
const result = dotenv.config({ path: envPath });

console.log("Dotenv parsed:", Object.keys(result.parsed || {}));
console.log(
  "BETTER_AUTH_SECRET:",
  process.env.BETTER_AUTH_SECRET ? "PRESENT" : "MISSING",
);
console.log("BETTER_AUTH_URL:", process.env.BETTER_AUTH_URL ? "PRESENT" : "MISSING");
console.log("DATABASE_URL:", process.env.DATABASE_URL ? "PRESENT" : "MISSING");
