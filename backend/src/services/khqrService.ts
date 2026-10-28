import fs from 'fs';
import path from 'path';
import QRCode from 'qrcode';

export interface GenerateKhqrParams {
  amount: number | string;
  billNumber: string;
  currency?: string;
}

export interface GenerateKhqrResult {
  raw_qr: string;
  qr_string: string;
  qr_image: string;
  standee_image?: string;
  md5: string;
  bill_number: string;
  amount: number;
  currency: string;
  merchant_name: string;
  account_id: string;
  expires_at: string;
}

/**
 * Official ACLEDA KHQR Standee Payload for POV PANHA
 * Decoded directly from the official ACLEDA Bank merchant standee:
 * Name: POV PANHA
 * Bank: ACLEDA Bank (khqr@aclb / 85515451353)
 * Mobile: 087236766
 */
export const OFFICIAL_PANHA_KHQR_STRING =
  '00020101021129380009khqr@aclb0111855154513530206ACLEDA391300042CCY01014520459995802KH53031165909POV PANHA6010Phnom Penh6213020908723676663040EB4';

export const OFFICIAL_PANHA_MD5 = '7192a50655e58569688491e56e8da9ae';

// Pre-load base64 of the exact square QR image with the authentic Bakong center emblem
let cachedSquareBase64 = '';
const loadOfficialSquareImage = (): string => {
  if (cachedSquareBase64) return cachedSquareBase64;
  try {
    const candidates = [
      path.resolve(process.cwd(), 'uploads/acleda_khqr_square.jpg'),
      path.resolve(process.cwd(), '../frontend/public/images/acleda_khqr_square.jpg'),
      path.resolve(process.cwd(), 'dist/uploads/acleda_khqr_square.jpg'),
    ];

    for (const p of candidates) {
      if (fs.existsSync(p)) {
        const buf = fs.readFileSync(p);
        cachedSquareBase64 = `data:image/jpeg;base64,${buf.toString('base64')}`;
        return cachedSquareBase64;
      }
    }
  } catch (err) {
    console.warn('[KHQR Service] Could not read square image buffer:', err);
  }
  return '';
};

/**
 * Generate ACLEDA KHQR for user deposits.
 * Locks strictly to POV PANHA's official ACLEDA KHQR standee QR code for all payments.
 */
export const generateAcledaDynamicQR = async ({
  amount,
  billNumber,
  currency = 'USD',
}: GenerateKhqrParams): Promise<GenerateKhqrResult> => {
  const isKHR = String(currency).toUpperCase() === 'KHR';
  const parsedAmount = parseFloat(String(amount));
  const expiresAtDate = new Date(Date.now() + 3 * 60 * 1000); // 3 minutes expiration

  const merchantName = (process.env.BAKONG_MERCHANT_NAME || 'POV PANHA').trim().replace(/^"|"$/g, '');
  const accountId = (process.env.BAKONG_ACCOUNT_ID || '087236766 (ACLEDA Bank)').trim().replace(/^"|"$/g, '');

  // Exact raw KHQR payload from POV PANHA's official standee
  const rawQrString = OFFICIAL_PANHA_KHQR_STRING;
  const md5Hash = OFFICIAL_PANHA_MD5;

  // Use the exact cropped QR image containing the red Bakong central logo
  let qrImageBase64 = loadOfficialSquareImage();

  // If file not yet available, generate fallback QR with matching payload
  if (!qrImageBase64) {
    qrImageBase64 = await QRCode.toDataURL(rawQrString, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 320,
      color: {
        dark: '#000000',
        light: '#ffffff',
      },
    });
  }

  return {
    raw_qr: rawQrString,
    qr_string: rawQrString,
    qr_image: qrImageBase64,
    standee_image: '/images/acleda_khqr_panha.jpg',
    md5: md5Hash,
    bill_number: billNumber,
    amount: parsedAmount,
    currency: isKHR ? 'KHR' : 'USD',
    merchant_name: merchantName,
    account_id: accountId,
    expires_at: expiresAtDate.toISOString(),
  };
};

// Alias for backwards compatibility
export const generateDynamicKHQR = generateAcledaDynamicQR;
