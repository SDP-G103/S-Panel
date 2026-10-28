import { Resend } from 'resend';

// បញ្ចូល API Key របស់ Resend
const resend = new Resend(process.env.RESEND_API_KEY || 're_MFCT6ajd_634ZgwPJ6MWibhzGicPezPzE');

export const sendOtpEmail = async (toEmail: string, otpCode: string): Promise<boolean> => {
  try {
    const { data, error } = await resend.emails.send({
      from: 'S-Panel Security <onboarding@resend.dev>',
      to: [toEmail],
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

    if (error) {
      console.error('[Resend Error Detail]:', error);
      if (process.env.NODE_ENV !== 'production') {
        console.warn(`[mailer.ts] Non-production test fallback for ${toEmail}: ${otpCode}`);
        return true;
      }
      return false;
    }

    console.log(`[Email OTP] Successfully delivered via Resend HTTP API to ${toEmail} (ID: ${data?.id})`);
    return true;
  } catch (err) {
    console.error('[Resend Fatal Exception]:', err);
    if (process.env.NODE_ENV !== 'production') {
      console.warn(`[mailer.ts] Non-production test exception fallback for ${toEmail}: ${otpCode}`);
      return true;
    }
    return false;
  }
};
