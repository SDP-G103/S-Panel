import nodemailer from 'nodemailer';

export const transporter = nodemailer.createTransport({
  host: 'smtp.gmail.com',
  port: 465,
  secure: true, // ប្រើ SSL លើ Port 465 ដាច់ខាត (Render មិន block port នេះទេ)
  auth: {
    user: process.env.EMAIL_USER || 'panhaaa117745@gmail.com',
    pass: process.env.EMAIL_PASS || 'cgkpxradnrekhcsj',
  },
  connectionTimeout: 10000, // 10s timeout
});

export const sendOtpEmail = async (toEmail: string, otpCode: string): Promise<boolean> => {
  try {
    const sender = process.env.EMAIL_USER || 'panhaaa117745@gmail.com';
    const info = await transporter.sendMail({
      from: `"S-Panel Security" <${sender}>`,
      to: toEmail,
      subject: `Your S-Panel Verification Code: ${otpCode}`,
      html: `
        <div style="font-family: Arial, sans-serif; padding: 20px; background-color: #0b0f19; color: #ffffff;">
          <div style="max-width: 480px; margin: auto; background: #111827; padding: 30px; border-radius: 8px;">
            <h2 style="color: #38bdf8; text-align: center;">S-PANEL SECURITY</h2>
            <p style="color: #cbd5e1; font-size: 15px;">លេខកូដផ្ទៀងផ្ទាត់គណនីរបស់អ្នកគឺ៖</p>
            <div style="text-align: center; margin: 25px 0;">
              <span style="font-size: 32px; font-weight: bold; letter-spacing: 6px; color: #38bdf8; background: #0f172a; padding: 10px 20px; border-radius: 6px; border: 1px dashed #38bdf8;">
                ${otpCode}
              </span>
            </div>
            <p style="color: #94a3b8; font-size: 13px; text-align: center;">លេខកូដនេះមានសុពលភាព ៥ នាទី។</p>
          </div>
        </div>
      `,
    });
    console.log(`[Email OTP] Successfully delivered to ${toEmail} (ID: ${info.messageId})`);
    return true;
  } catch (error) {
    console.error('Nodemailer Delivery Error:', error);
    if (process.env.NODE_ENV !== 'production') {
      console.warn(`[mailer.ts] Simulated dispatch fallback in non-production mode for ${toEmail}: ${otpCode}`);
      return true;
    }
    return false;
  }
};
