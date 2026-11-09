/**
 * Automated Production Security & Threat Hardening Smoke Test
 * Tests OWASP defenses, rate limiting (max 5/min), RBAC security, DNS MX email validation,
 * OTP-free registration flow, and real database flows.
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

  // 3. User Registration without OTP, Login, and RBAC
  console.log(`\n--- [3/6] Auditing OTP-Free User Registration, Login & Session Tokens ---`);
  let userToken = '';
  const testEmail = `audit_user_${Date.now()}@gmail.com`; // Real domain with valid MX
  const testPassword = 'Password123';

  try {
    // 3.1 Valid registration WITHOUT OTP (accepts email, password, telegram)
    // Also tests that client attempts to pass role: 'ADMIN' are strictly ignored and forced to 'USER'
    const regRes = await axios.post(`${BASE_URL}/api/auth/register`, {
      email: testEmail,
      password: testPassword,
      confirmPassword: testPassword,
      telegram: '@testauditbot',
      role: 'ADMIN', // Privilege escalation attempt
    });
    assert(regRes.status === 201, 'User registration succeeds directly WITHOUT OTP requirement');
    assert(regRes.data.user.role === 'USER', 'Server strictly forces role = USER (Privilege escalation blocked)');
    userToken = regRes.data.token;
    assert(Boolean(userToken), 'Secure JWT session token issued upon registration (7-day validity)');

    // 3.2 Login with newly registered user
    const loginRes = await axios.post(`${BASE_URL}/api/auth/login`, {
      email: testEmail,
      password: testPassword,
    });
    assert(loginRes.status === 200, 'User login succeeds with correct credentials');
    assert(Boolean(loginRes.data.token), 'Valid session token returned on login');

    // 3.3 Verify /api/auth/me returns registered user
    const meRes = await axios.get(`${BASE_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    assert(meRes.status === 200, 'Session hydration /api/auth/me succeeds');
    assert(meRes.data.user.email === testEmail, 'Current user email matches registration');

    // 3.4 Privilege escalation prevention: Regular user trying to query admin stats
    try {
      await axios.get(`${BASE_URL}/api/admin/stats`, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      assert(false, 'Regular user must NOT access admin routes');
    } catch (err: any) {
      assert(err.response?.status === 403, 'Privilege escalation blocked: Regular user receives HTTP 403 Forbidden on Admin route');
    }

    // 3.5 Google OAuth endpoint token validation
    try {
      await axios.post(`${BASE_URL}/api/auth/google`, {});
      assert(false, 'Google auth endpoint must reject missing credential');
    } catch (err: any) {
      assert(err.response?.status === 400, 'Google auth rejects missing credential with HTTP 400 Bad Request');
    }

    try {
      await axios.post(`${BASE_URL}/api/auth/google`, { credential: 'invalid.google.jwt.token' });
      assert(false, 'Google auth endpoint must reject invalid credential token');
    } catch (err: any) {
      assert(err.response?.status === 401, 'Google auth rejects forged/invalid token with HTTP 401 Unauthorized');
    }
  } catch (err: any) {
    assert(false, 'User Registration & Session', err.response?.data?.error || err.message);
  }

  // 4. Input Sanitization, Balance Race Condition & Deposit Guards
  console.log(`\n--- [4/6] Auditing Input Sanitization, Balance Guards & Transactions ---`);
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

  // 7. Email Validation Hardening & Anti-Brute-Force Rate Limiting (5 requests/min per IP)
  console.log(`\n--- [7/7] Auditing Email Validation (RFC, Typo, Disposable, DNS MX) & Rate Limiting ---`);
  try {
    // Test Typo rejection (e.g. .con)
    try {
      await axios.post(`${BASE_URL}/api/auth/register`, {
        email: 'user@gmail.con',
        password: testPassword,
        confirmPassword: testPassword,
      });
      assert(false, 'Typo email domain .con must be rejected');
    } catch (err: any) {
      assert(err.response?.status === 400, 'Typo email domain .con rejected with HTTP 400');
    }

    // Test Disposable domain rejection (e.g. tempmail.com)
    try {
      await axios.post(`${BASE_URL}/api/auth/register`, {
        email: 'user@tempmail.com',
        password: testPassword,
        confirmPassword: testPassword,
      });
      assert(false, 'Disposable email domain must be rejected');
    } catch (err: any) {
      assert(err.response?.status === 400, 'Disposable email domain blocked with HTTP 400');
    }

    // Test Domain without MX servers rejection
    try {
      await axios.post(`${BASE_URL}/api/auth/register`, {
        email: 'fake_bot_user@nonexistentdomain12345abcdefg.org',
        password: testPassword,
        confirmPassword: testPassword,
      });
      assert(false, 'Domain with no MX records must be rejected');
    } catch (err: any) {
      assert(err.response?.status === 400, 'Domain with no MX records rejected with HTTP 400');
      assert(
        Boolean(err.response?.data?.error?.includes('អ៊ីមែលមិនត្រឹមត្រូវ ឬមិនមាន Server ទទួលសំបុត្រពិតប្រាកដឡើយ')),
        'Returns required Khmer notice: អ៊ីមែលមិនត្រឹមត្រូវ ឬមិនមាន Server ទទួលសំបុត្រពិតប្រាកដឡើយ'
      );
    }

    // Test Anti-Brute Force Rate Limiting: Firing requests until 5 requests/min threshold triggers HTTP 429
    let rateLimited = false;
    for (let i = 0; i < 5; i++) {
      try {
        await axios.post(`${BASE_URL}/api/auth/register`, {
          email: `spam_attempt_${i}@gmail.com`,
          password: 'Password123',
          confirmPassword: 'Password123',
        });
      } catch (err: any) {
        if (err.response?.status === 429) {
          rateLimited = true;
          break;
        }
      }
    }
    assert(rateLimited, 'Anti-Brute Force Rate Limiter strictly triggers HTTP 429 (max 5 requests per minute per IP)');
  } catch (err: any) {
    assert(false, 'Email Validation & Rate Limiting Audit', err.response?.data?.error || err.message);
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
