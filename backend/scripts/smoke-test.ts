/**
 * Automated Production Security & Threat Hardening Smoke Test
 * Tests OWASP defenses, rate limiting headers, RBAC security, and real database flows.
 */

import process from 'node:process';
import axios from 'axios';
import prisma from '../src/db/prisma.js';

const BASE_URL = process.env.TEST_API_URL || 'http://localhost:5001';

let passed = 0;
let failed = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  if (condition) {
    console.log(`  [PASS] ${testName}`);
    passed++;
  } else {
    console.error(`  [FAIL] ${testName}${detail ? ` -> ${detail}` : ''}`);
    failed++;
  }
}

async function runTests() {
  console.log(`\n======================================================`);
  console.log(` STARTING S-PANEL PRODUCTION SECURITY & HEALTH AUDIT `);
  console.log(` Target Server: ${BASE_URL}`);
  console.log(`======================================================\n`);

  // 1. Health & HTTP Security Headers
  console.log(`--- [1/6] Auditing Health & HTTP Security Headers (Helmet, CSP, nosniff) ---`);
  try {
    const healthRes = await axios.get(`${BASE_URL}/api/health`);
    assert(healthRes.status === 200, 'Health check returns HTTP 200');
    assert(healthRes.data.status === 'online', 'Health status is online');

    const headers = healthRes.headers;
    assert(headers['x-frame-options'] === 'DENY', 'Anti-Clickjacking header (X-Frame-Options: DENY) present');
    assert(headers['x-content-type-options'] === 'nosniff', 'MIME Sniffing Defense (X-Content-Type-Options: nosniff) present');
    assert(Boolean(headers['content-security-policy']), 'Strict Content Security Policy (CSP) active');
    assert(Boolean(headers['ratelimit-limit']), 'Rate limiting headers active');
  } catch (err: any) {
    assert(false, 'Health & Security Headers', err.message);
  }

  // 2. Authentication Bypass & Unauthorized Role Access Defenses
  console.log(`\n--- [2/6] Auditing Authentication & Role-Based Access Control (RBAC) ---`);
  try {
    // Unauthenticated access to admin stats must return 401
    try {
      await axios.get(`${BASE_URL}/api/admin/stats`);
      assert(false, 'Protected /api/admin/stats must reject unauthenticated requests');
    } catch (err: any) {
      assert(err.response?.status === 401, 'Unauthenticated /api/admin/stats returns HTTP 401 Unauthorized');
    }

    // Forged token access to admin approval must return 401
    try {
      await axios.post(
        `${BASE_URL}/api/admin/payments/approve`,
        { bill_number: 'BILL-FAKE' },
        { headers: { Authorization: 'Bearer forged.fake.jwt.token' } }
      );
      assert(false, 'Forged JWT token rejected');
    } catch (err: any) {
      assert(err.response?.status === 401, 'Forged JWT token returns HTTP 401 Unauthorized');
    }
  } catch (err: any) {
    assert(false, 'RBAC check', err.message);
  }

  // 3. User Authentication & 6-Digit Email OTP Verification Defenses
  console.log(`\n--- [3/6] Auditing 6-Digit Email OTP Verification & Rate Limiting ---`);
  let userToken = '';
  const testEmail = `sec_audit_${Date.now()}@spanel-test.com`;
  const testPassword = 'Password123@!';

  try {
    // 3.1 Invalid email format rejection
    try {
      await axios.post(`${BASE_URL}/api/auth/send-otp`, { email: 'invalid-email-format' });
      assert(false, 'Malformed email must be rejected by send-otp');
    } catch (err: any) {
      assert(err.response?.status === 400, 'Malformed email rejected with HTTP 400');
    }

    // 3.2 Disposable email domain rejection
    try {
      await axios.post(`${BASE_URL}/api/auth/send-otp`, { email: 'test@tempmail.com' });
      assert(false, 'Disposable email domain must be rejected');
    } catch (err: any) {
      assert(err.response?.status === 400, 'Disposable email domain blocked with HTTP 400');
    }

    // 3.3 Valid 6-digit OTP dispatch
    const otpRes = await axios.post(`${BASE_URL}/api/auth/send-otp`, {
      email: testEmail,
    });
    assert(otpRes.status === 200, 'POST /api/auth/send-otp dispatches successfully');
    assert(otpRes.data.devCode === undefined, 'Raw OTP code is strictly not leaked in API response');

    // Retrieve OTP directly from PostgreSQL database via Prisma
    const dbVerification = await prisma.emailVerification.findFirst({
      where: { email: testEmail },
      orderBy: { createdAt: 'desc' },
    });
    const validOtp = dbVerification?.otp || '';
    assert(Boolean(validOtp && /^\d{6}$/.test(validOtp)), '6-digit OTP securely recorded in PostgreSQL database');

    // 3.4 Rate limiting: Immediate second OTP request within 60s cooldown must be throttled
    try {
      await axios.post(`${BASE_URL}/api/auth/send-otp`, { email: testEmail });
      assert(false, 'Immediate second OTP request must be rate-limited within 60s');
    } catch (err: any) {
      assert(err.response?.status === 429, 'Rate limiter blocks second OTP request within 60 seconds with HTTP 429');
    }

    // 3.5 Registration with WRONG OTP must return 400 with Khmer error notice
    try {
      await axios.post(`${BASE_URL}/api/auth/register`, {
        email: testEmail,
        password: testPassword,
        confirmPassword: testPassword,
        otp: '999999',
      });
      assert(false, 'Registration with incorrect OTP must be rejected');
    } catch (err: any) {
      assert(err.response?.status === 400, 'Incorrect OTP rejected with HTTP 400');
      assert(
        err.response?.data?.error?.includes('លេខកូដមិនត្រឹមត្រូវ'),
        'Returns required Khmer error: លេខកូដមិនត្រឹមត្រូវ ឬផុតកំណត់ហើយ'
      );
    }

    // 3.6 Registration with VALID 6-digit OTP
    const regRes = await axios.post(`${BASE_URL}/api/auth/register`, {
      email: testEmail,
      password: testPassword,
      confirmPassword: testPassword,
      otp: validOtp,
    });
    assert(regRes.status === 201, 'User registration succeeds with valid 6-digit OTP');
    userToken = regRes.data.token;
    assert(Boolean(userToken), 'JWT session token issued upon registration');

    // 3.7 Replay attack: Re-using the same OTP must fail because it was deleted
    try {
      await axios.post(`${BASE_URL}/api/auth/register`, {
        email: testEmail,
        password: testPassword,
        confirmPassword: testPassword,
        otp: validOtp,
      });
      assert(false, 'Reusing consumed OTP must fail');
    } catch (err: any) {
      assert(err.response?.status === 400, 'Replay attempt blocked (OTP consumed & deleted from DB)');
    }

    // 3.8 Requesting OTP for already-registered user must fail
    try {
      await axios.post(`${BASE_URL}/api/auth/send-otp`, { email: testEmail });
      assert(false, 'Requesting OTP for registered user must fail');
    } catch (err: any) {
      assert(err.response?.status === 400, 'Existing registered email rejected with "Email already exists"');
    }

    // 3.9 Attempting privilege escalation: Regular user trying to query admin stats
    try {
      await axios.get(`${BASE_URL}/api/admin/stats`, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      assert(false, 'Regular user must NOT access admin routes');
    } catch (err: any) {
      assert(err.response?.status === 403, 'Privilege escalation blocked: Regular user receives HTTP 403 Forbidden on Admin route');
    }
  } catch (err: any) {
    assert(false, 'User Session & Privilege Escalation', err.response?.data?.error || err.message);
  }

  // 4. Input Sanitization & SQL Injection / Invalid Payload Rejection
  console.log(`\n--- [4/6] Auditing Input Sanitization & Payload Validation ---`);
  let createdBillNumber = '';
  try {
    // Negative deposit amount rejection
    try {
      await axios.post(
        `${BASE_URL}/api/payments/khqr/generate`,
        { amount: -50, currency: 'USD' },
        { headers: { Authorization: `Bearer ${userToken}` } }
      );
      assert(false, 'Negative deposit amounts must be rejected');
    } catch (err: any) {
      assert(err.response?.status === 400, 'Negative deposit amount rejected with HTTP 400 Bad Request');
    }

    // Zero deposit amount rejection
    try {
      await axios.post(
        `${BASE_URL}/api/payments/khqr/generate`,
        { amount: 0, currency: 'USD' },
        { headers: { Authorization: `Bearer ${userToken}` } }
      );
      assert(false, 'Zero deposit amounts must be rejected');
    } catch (err: any) {
      assert(err.response?.status === 400, 'Zero deposit amount rejected with HTTP 400 Bad Request');
    }

    // Exceedingly large deposit limit rejection
    try {
      await axios.post(
        `${BASE_URL}/api/payments/khqr/generate`,
        { amount: 99999999, currency: 'USD' },
        { headers: { Authorization: `Bearer ${userToken}` } }
      );
      assert(false, 'Exceeding $10k single deposit must be rejected');
    } catch (err: any) {
      assert(err.response?.status === 400, 'Excessive deposit amount rejected with HTTP 400 Bad Request');
    }

    // Valid deposit QR generation
    const validDepositRes = await axios.post(
      `${BASE_URL}/api/payments/khqr/generate`,
      { amount: 10, currency: 'USD' },
      { headers: { Authorization: `Bearer ${userToken}` } }
    );
    assert(validDepositRes.status === 200, 'Valid deposit generates dynamic KHQR invoice');
    assert(Boolean(validDepositRes.data.bill_number), 'Unique bill number generated');
    assert(Boolean(validDepositRes.data.qr_string), 'ACLEDA KHQR string constructed');
    createdBillNumber = validDepositRes.data.bill_number;

    // SMM Order Wallet Balance Protection: User with $0.00 balance attempting to order must be rejected BEFORE third-party API
    try {
      await axios.post(
        `${BASE_URL}/api/smm/order`,
        { serviceId: '5215', link: 'https://facebook.com/testpage', quantity: 1000 },
        { headers: { Authorization: `Bearer ${userToken}` } }
      );
      assert(false, 'Order with insufficient funds must be rejected');
    } catch (err: any) {
      assert(err.response?.status === 400, 'SMM order rejected with HTTP 400 due to insufficient funds (Wallet Protection)');
      assert(
        Boolean(err.response?.data?.error?.includes('Insufficient')),
        'Error explicitly indicates Insufficient funds/balance'
      );
    }
  } catch (err: any) {
    assert(false, 'Deposit & Order input validation', err.response?.data?.error || err.message);
  }

  // 5. Transaction Status & Real DB Integration Check
  console.log(`\n--- [5/6] Auditing Transaction Status Check & Expiry Logic ---`);
  try {
    // Status check on non-existent bill number returns 404
    try {
      await axios.get(`${BASE_URL}/api/payments/khqr/check-status/BILL-DOESNOTEXIST-999`, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      assert(false, 'Non-existent bill number must return 404');
    } catch (err: any) {
      assert(err.response?.status === 404, 'Non-existent bill number returns HTTP 404');
    }

    // Status check on valid bill returns pending status
    if (createdBillNumber) {
      const statusRes = await axios.get(
        `${BASE_URL}/api/payments/khqr/check-status/${createdBillNumber}`,
        { headers: { Authorization: `Bearer ${userToken}` } }
      );
      assert(statusRes.status === 200, 'Status check query succeeds');
      assert(statusRes.data.status === 'pending', 'Newly created transaction status is pending');
      assert(statusRes.data.remainingSeconds > 0, 'Remaining countdown time is computed from database expiresAt');
    }
  } catch (err: any) {
    assert(false, 'Transaction status audit', err.response?.data?.error || err.message);
  }

  // 6. Public SMM Gateway v2 Security
  console.log(`\n--- [6/6] Auditing Public SMM API Gateway v2 Security (/api/v2) ---`);
  try {
    // Call without key
    try {
      await axios.post(`${BASE_URL}/api/v2`, { action: 'balance' });
      assert(false, 'SMM v2 without API key must be rejected');
    } catch (err: any) {
      assert(err.response?.status === 400, 'SMM v2 without key returns HTTP 400');
    }

    // Call with invalid key
    try {
      await axios.post(`${BASE_URL}/api/v2`, { key: 'invalid-attacker-key', action: 'balance' });
      assert(false, 'SMM v2 with invalid API key must be rejected');
    } catch (err: any) {
      assert(err.response?.status === 401, 'SMM v2 with invalid key returns HTTP 401');
    }
  } catch (err: any) {
    assert(false, 'SMM Gateway v2 security', err.message);
  }

  console.log(`\n======================================================`);
  console.log(` AUDIT SUMMARY: ${passed} PASSED, ${failed} FAILED `);
  console.log(`======================================================\n`);

  await prisma.$disconnect();

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch(async (err) => {
  console.error('[Smoke Test Fatal Error]:', err);
  await prisma.$disconnect();
  process.exit(1);
});
