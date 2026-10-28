import nodemailer from 'nodemailer';

interface SendOtpResult {
  success: boolean;
  messageId?: string;
  simulated?: boolean;
  error?: string;
}

/**
 * Configure Nodemailer Transport
 * Supports standard SMTP (Gmail SMTP, SendGrid, Resend SMTP, custom SMTP)
 */
function createEmailTransporter() {
  const host = process.env.SMTP_HOST || (process.env.GMAIL_USER ? 'smtp.gmail.com' : undefined);
  const user = process.env.SMTP_USER || process.env.GMAIL_USER;
  const pass = process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD;
  const port = process.env.SMTP_PORT ? parseInt(process.env.SMTP_PORT, 10) : 465;
  const secure = process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465;

  if (!user || !pass) {
    return null;
  }

  return nodemailer.createTransport({
    host: host || 'smtp.gmail.com',
    port,
    secure,
    auth: {
      user,
      pass,
    },
    tls: {
      rejectUnauthorized: process.env.NODE_ENV === 'production',
    },
  });
}

/**
 * Send 6-digit Email Verification OTP to User
 */
export async function sendVerificationOtpEmail(toEmail: string, otp: string): Promise<SendOtpResult> {
  const transporter = createEmailTransporter();
  const fromAddress = process.env.EMAIL_FROM || process.env.SMTP_USER || process.env.GMAIL_USER || '"S-Panel Security" <noreply@spanel.com>';

  const subject = `[S-Panel] លេខកូដផ្ទៀងផ្ទាត់គណនីរបស់អ្នកគឺ: ${otp}`;
  const khmerNotice = `កូដផ្ទៀងផ្ទាត់គណនី S-Panel របស់អ្នកគឺ: ${otp} (ផុតកំណត់ក្នុងរយៈពេល ៥ នាទី)។`;
  const englishNotice = `Your S-Panel verification code is: ${otp} (expires in 5 minutes).`;

  const htmlContent = `
<!DOCTYPE html>
<html lang="km">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>S-Panel Account Verification</title>
  <style>
    body {
      margin: 0;
      padding: 0;
      background-color: #f8fafc;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      color: #0f172a;
    }
    .email-container {
      max-width: 540px;
      margin: 40px auto;
      background: #ffffff;
      border-radius: 16px;
      border: 1px solid #e2e8f0;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05);
      overflow: hidden;
    }
    .header {
      background: #0f172a;
      padding: 24px 32px;
      text-align: center;
    }
    .logo-text {
      color: #ffffff;
      font-size: 20px;
      font-weight: 800;
      letter-spacing: -0.5px;
      margin: 0;
    }
    .logo-badge {
      display: inline-block;
      margin-top: 6px;
      font-size: 11px;
      font-weight: 600;
      color: #38bdf8;
      background: rgba(56, 189, 248, 0.15);
      padding: 2px 8px;
      border-radius: 4px;
    }
    .content {
      padding: 32px;
    }
    .title {
      font-size: 18px;
      font-weight: 700;
      color: #0f172a;
      margin-top: 0;
      margin-bottom: 12px;
      line-height: 1.4;
    }
    .desc {
      font-size: 14px;
      color: #475569;
      line-height: 1.6;
      margin-bottom: 24px;
    }
    .otp-box {
      background: #f1f5f9;
      border: 2px dashed #cbd5e1;
      border-radius: 12px;
      padding: 20px;
      text-align: center;
      margin: 24px 0;
    }
    .otp-label {
      font-size: 12px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 1px;
      color: #64748b;
      margin-bottom: 8px;
    }
    .otp-number {
      font-size: 36px;
      font-weight: 800;
      letter-spacing: 8px;
      color: #0f172a;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      margin: 0;
    }
    .otp-subtext {
      font-size: 12px;
      color: #e11d48;
      font-weight: 600;
      margin-top: 8px;
    }
    .security-note {
      background: #fff1f2;
      border-left: 4px solid #f43f5e;
      padding: 12px 16px;
      border-radius: 6px;
      font-size: 13px;
      color: #9f1239;
      margin-top: 24px;
      line-height: 1.5;
    }
    .footer {
      background: #f8fafc;
      border-top: 1px solid #e2e8f0;
      padding: 20px 32px;
      text-align: center;
      font-size: 12px;
      color: #94a3b8;
    }
  </style>
</head>
<body>
  <div class="email-container">
    <div class="header">
      <div class="logo-text">S-PANEL</div>
      <div class="logo-badge">EMAIL VERIFICATION</div>
    </div>
    <div class="content">
      <h2 class="title">ផ្ទៀងផ្ទាត់អាសយដ្ឋានអ៊ីមែលរបស់អ្នក</h2>
      <p class="desc">${khmerNotice}</p>
      
      <div class="otp-box">
        <div class="otp-label">Verification Code / លេខកូដផ្ទៀងផ្ទាត់</div>
        <div class="otp-number">${otp}</div>
        <div class="otp-subtext">ផុតកំណត់ក្នុងរយៈពេល ៥ នាទី (Expires in 5 minutes)</div>
      </div>

      <p class="desc" style="font-size: 13px;">${englishNotice}</p>

      <div class="security-note">
        <strong>⚠️ ការប្រុងប្រយ័ត្នសុវត្ថិភាព / Security Notice:</strong><br>
        សូមកុំចែករំលែកលេខកូដនេះទៅកាន់បុគ្គលណាផ្សេងឱ្យសោះ។ ក្រុមការងារ S-Panel នឹងមិនដែលស្នើសុំលេខកូដនេះពីលោកអ្នកឡើយ។<br>
        Never share this code with anyone. S-Panel staff will never ask for your verification code.
      </div>
    </div>
    <div class="footer">
      © ${new Date().getFullYear()} S-Panel Enterprise Operations. All rights reserved.<br>
      This is an automated system security notification.
    </div>
  </div>
</body>
</html>
`;

  // Always log for transparency and local dev inspection
  console.log(`[EmailService] Prepared 6-digit OTP ${otp} for ${toEmail}`);

  if (!transporter) {
    console.log(
      `[EmailService:SIMULATED] SMTP credentials not detected in env (SMTP_USER/SMTP_PASS). OTP for ${toEmail} logged to console: ${otp}`
    );
    return {
      success: true,
      simulated: true,
      messageId: `simulated-${Date.now()}`,
    };
  }

  try {
    const info = await transporter.sendMail({
      from: fromAddress,
      to: toEmail,
      subject,
      text: `${khmerNotice}\n\n${englishNotice}\n\nOTP: ${otp}`,
      html: htmlContent,
    });

    console.log(`[EmailService:SENT] Real email dispatched to ${toEmail}. MessageID: ${info.messageId}`);
    return {
      success: true,
      messageId: info.messageId,
      simulated: false,
    };
  } catch (err: any) {
    console.error(`[EmailService:ERROR] Failed to send email via SMTP to ${toEmail}:`, err.message);
    // Don't crash registration flow in development if SMTP provider throttles or fails
    return {
      success: false,
      error: err.message,
    };
  }
}
