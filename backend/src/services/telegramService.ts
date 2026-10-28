import fs from 'fs';

export interface SendDepositAlertParams {
  billNumber: string;
  amount: number | string;
  currency: string;
  userEmail: string;
  slipPath?: string | null;
}

/**
 * Dispatch Telegram Alert to Admin for Deposit Slip Review
 */
export const sendDepositAlert = async ({
  billNumber,
  amount,
  currency,
  userEmail,
  slipPath,
}: SendDepositAlertParams): Promise<void> => {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim().replace(/^"|"$/g, '');
  const adminChatId = process.env.TELEGRAM_ADMIN_CHAT_ID?.trim().replace(/^"|"$/g, '');

  if (
    !token ||
    !adminChatId ||
    token === 'your_telegram_bot_token_from_botfather' ||
    adminChatId === 'your_telegram_personal_or_group_chat_id'
  ) {
    console.warn('[Telegram Service] Bot token or admin chat ID not configured or contains placeholder.');
    return;
  }

  const cambodiaTime = new Date().toLocaleString('en-US', {
    timeZone: 'Asia/Phnom_Penh',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const caption = `🔔 *ការជូនដំណឹង៖ មានសំណើបញ្ចូលប្រាក់ថ្មី!*
━━━━━━━━━━━━━━━━━━
👤 *User:* \`${userEmail}\`
💵 *ចំនួនទឹកប្រាក់:* *${amount} ${currency}*
🧾 *លេខវិក្កយបត្រ:* \`${billNumber}\`
🕒 *កាលបរិច្ឆេទ:* ${cambodiaTime}
━━━━━━━━━━━━━━━━━━
👉 សូមពិនិត្យ Notification លើ ACLEDA App និងចុច Approve លើ Dashboard`;

  try {
    if (slipPath && fs.existsSync(slipPath)) {
      const formData = new FormData();
      formData.append('chat_id', adminChatId);
      formData.append('caption', caption);
      formData.append('parse_mode', 'Markdown');
      const fileBuffer = fs.readFileSync(slipPath);
      const blob = new Blob([fileBuffer], { type: 'image/jpeg' });
      formData.append('photo', blob, 'slip.jpg');

      const res = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
        method: 'POST',
        body: formData,
      });
      const data = (await res.json()) as any;
      if (!data.ok) {
        console.error('[Telegram Service] Error from Telegram API (sendPhoto):', data.description);
      } else {
        console.log(`[Telegram Service] Photo alert dispatched successfully for bill ${billNumber}`);
      }
    } else {
      const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: adminChatId,
          text: caption,
          parse_mode: 'Markdown',
        }),
      });
      const data = (await res.json()) as any;
      if (!data.ok) {
        console.error('[Telegram Service] Error from Telegram API (sendMessage):', data.description);
      } else {
        console.log(`[Telegram Service] Message alert dispatched successfully for bill ${billNumber}`);
      }
    }
  } catch (error: any) {
    console.error('[Telegram Service] Failed to dispatch Telegram alert:', error.message);
  }
};
