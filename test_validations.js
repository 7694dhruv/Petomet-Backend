import { registerUser } from './controllers/userController.js';

// Mock express response
class MockResponse {
  constructor() {
    this.statusCode = 200;
    this.jsonData = null;
  }
  status(code) {
    this.statusCode = code;
    return this;
  }
  json(data) {
    this.jsonData = data;
    return this;
  }
}

// Helper to run registration with request body
async function runTest(body) {
  const req = { body };
  const res = new MockResponse();
  const next = (err) => {
    throw err;
  };
  await registerUser(req, res, next);
  return res;
}

async function main() {
  console.log("=== RUNNING USER REGISTRATION VALIDATION TESTS ===");

  try {
    // 1. Missing fields test
    console.log("\n1. Testing missing fields...");
    const res1 = await runTest({ full_name: "John Doe" });
    console.log(`Status: ${res1.statusCode}, Message: ${res1.jsonData.message}`);
    if (res1.statusCode !== 400 || !res1.jsonData.message.includes("required")) {
      throw new Error("Test 1 failed");
    }

    // 2. Mismatched passwords test
    console.log("\n2. Testing mismatched passwords...");
    const res2 = await runTest({
      full_name: "John Doe",
      company_name: "ACME Corp",
      email: "john@example.com",
      mobile_number: "9876543210",
      registered_address: "123 Street",
      gst: "09AAAAA1111A1Z1",
      password: "Password123!",
      confirmPassword: "DifferentPassword"
    });
    console.log(`Status: ${res2.statusCode}, Message: ${res2.jsonData.message}`);
    if (res2.statusCode !== 400 || !res2.jsonData.message.includes("do not match")) {
      throw new Error("Test 2 failed");
    }

    // 3. Weak password test
    console.log("\n3. Testing weak password...");
    const res3 = await runTest({
      full_name: "John Doe",
      company_name: "ACME Corp",
      email: "john@example.com",
      mobile_number: "9876543210",
      registered_address: "123 Street",
      gst: "09AAAAA1111A1Z1",
      password: "weak",
      confirmPassword: "weak"
    });
    console.log(`Status: ${res3.statusCode}, Message: ${res3.jsonData.message}`);
    if (res3.statusCode !== 400 || !res3.jsonData.message.includes("Password must be at least 8")) {
      throw new Error("Test 3 failed");
    }

    // 4. Invalid email format test
    console.log("\n4. Testing invalid email format...");
    const res4 = await runTest({
      full_name: "John Doe",
      company_name: "ACME Corp",
      email: "john-invalid-email",
      mobile_number: "9876543210",
      registered_address: "123 Street",
      gst: "09AAAAA1111A1Z1",
      password: "Password123!",
      confirmPassword: "Password123!"
    });
    console.log(`Status: ${res4.statusCode}, Message: ${res4.jsonData.message}`);
    if (res4.statusCode !== 400 || !res4.jsonData.message.includes("Invalid email address format")) {
      throw new Error("Test 4 failed");
    }

    // 5. Fake email domain MX test
    console.log("\n5. Testing fake email domain...");
    const res5 = await runTest({
      full_name: "John Doe",
      company_name: "ACME Corp",
      email: "john@notarealdomain12345.com",
      mobile_number: "9876543210",
      registered_address: "123 Street",
      gst: "09AAAAA1111A1Z1",
      password: "Password123!",
      confirmPassword: "Password123!"
    });
    console.log(`Status: ${res5.statusCode}, Message: ${res5.jsonData.message}`);
    if (res5.statusCode !== 400 || !res5.jsonData.message.includes("domain does not exist")) {
      throw new Error("Test 5 failed");
    }

    // 6. Invalid mobile number test
    console.log("\n6. Testing invalid mobile number (too short)...");
    const res6 = await runTest({
      full_name: "John Doe",
      company_name: "ACME Corp",
      email: "john@example.com", // allowed test domain in dev
      mobile_number: "12345",
      registered_address: "123 Street",
      gst: "09AAAAA1111A1Z1",
      password: "Password123!",
      confirmPassword: "Password123!"
    });
    console.log(`Status: ${res6.statusCode}, Message: ${res6.jsonData.message}`);
    if (res6.statusCode !== 400 || !res6.jsonData.message.includes("Mobile number must be")) {
      throw new Error("Test 6 failed");
    }

    // 7. Invalid GST format test
    console.log("\n7. Testing invalid GST format...");
    const res7 = await runTest({
      full_name: "John Doe",
      company_name: "ACME Corp",
      email: "john@example.com",
      mobile_number: "9876543210",
      registered_address: "123 Street",
      gst: "invalidgst",
      password: "Password123!",
      confirmPassword: "Password123!"
    });
    console.log(`Status: ${res7.statusCode}, Message: ${res7.jsonData.message}`);
    if (res7.statusCode !== 400 || !res7.jsonData.message.includes("GST identification number")) {
      throw new Error("Test 7 failed");
    }

    console.log("\nALL VALIDATION CHECKS PASSED SUCCESSFULLY!");
  } catch (error) {
    console.error("Test execution failed:", error);
    process.exit(1);
  }
}

main();
