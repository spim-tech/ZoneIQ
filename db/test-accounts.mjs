// Prints SQL for three TEST logins. Password comes from the TEST_PASSWORD env var and is never printed.
import { randomBytes, pbkdf2Sync } from "node:crypto";
const pw = process.env.TEST_PASSWORD;
if (!pw) throw new Error("TEST_PASSWORD is not set");
for (const [email, name, role, city] of [
  ["admin@zoneiq.test", "Test SPIM", "admin", null],
  ["builder@zoneiq.test", "Test Builder", "builder", null],
  ["pilot@zoneiq.test", "Test Pilot", "pilot", "Hyderabad"]
]) {
  const salt = randomBytes(32).toString("hex"), hash = pbkdf2Sync(pw, salt, 100000, 32, "sha256").toString("hex");
  console.log(`INSERT INTO users (email,name,role,city,salt,hash) VALUES ('${email}','${name}','${role}',${city ? `'${city}'` : "NULL"},'${salt}','${hash}') ON CONFLICT(email) DO UPDATE SET salt=excluded.salt, hash=excluded.hash, fails=0, locked_until=0;`);
}
console.log("INSERT OR REPLACE INTO compliance (user_id,cert_no,cert_expiry,uin,insurance_expiry) SELECT id,'TEST-ONLY','2027-12-31','TEST-ONLY','2027-12-31' FROM users WHERE email='pilot@zoneiq.test';");
