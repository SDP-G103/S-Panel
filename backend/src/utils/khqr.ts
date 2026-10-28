import crypto from 'crypto';
import { KhqrPayload } from '../types/index.js';

/**
 * Computes CRC-16/CCITT-FALSE according to EMVCo / Bakong KHQR specifications
 */
function computeCrc16(data: string): string {
  let crc = 0xffff;
  for (let i = 0; i < data.length; i++) {
    const code = data.charCodeAt(i);
    crc ^= code << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function formatTag(id: string, value: string): string {
  const len = value.length.toString().padStart(2, '0');
  return `${id}${len}${value}`;
}

export class KhqrService {
  /**
   * Generates a dynamic EMVCo compliant KHQR string
   */
  static generateDynamicKhqr(payload: KhqrPayload): {
    qrString: string;
    md5Hash: string;
    billNumber: string;
    deepLink: string;
  } {
    const {
      bakongAccountId = 'khqr@aclb',
      merchantName = 'POV PANHA',
      merchantCity = 'Phnom Penh',
      amount,
      currency = 'USD',
      billNumber,
      mobileNumber = '85515451353',
    } = payload;

    const currencyCode = currency === 'KHR' ? '116' : '840';
    const formattedAmount = currency === 'KHR' ? Math.round(amount).toString() : amount.toFixed(2);

    // Merchant Account Info (Tag 29 for Bakong Account)
    const subTagBakong = formatTag('00', bakongAccountId);
    const subTagMobile = mobileNumber ? formatTag('01', mobileNumber) : '';
    const tag29Value = `${subTagBakong}${subTagMobile}`;
    const tag29 = formatTag('29', tag29Value);

    // Tag 62: Additional Data Field Template (Bill Number & Store Label)
    const subTagBill = formatTag('01', billNumber);
    const subTagStore = formatTag('03', 'S-PANEL');
    const tag62Value = `${subTagBill}${subTagStore}`;
    const tag62 = formatTag('62', tag62Value);

    let rawData = '';
    rawData += formatTag('00', '01'); // Payload Format Indicator
    rawData += formatTag('01', '12'); // Point of Initiation: 12 (Dynamic)
    rawData += tag29;
    rawData += formatTag('52', '5999'); // Merchant Category Code
    rawData += formatTag('53', currencyCode); // Currency
    rawData += formatTag('54', formattedAmount); // Amount
    rawData += formatTag('58', 'KH'); // Country Code
    rawData += formatTag('59', merchantName.substring(0, 25)); // Merchant Name
    rawData += formatTag('60', merchantCity.substring(0, 15)); // Merchant City
    rawData += tag62;

    // Tag 63: CRC checksum
    const rawForCrc = rawData + '6304';
    const crc = computeCrc16(rawForCrc);
    const qrString = rawForCrc + crc;

    // MD5 Hash for tracking & verification
    const md5Hash = crypto.createHash('md5').update(qrString).digest('hex');
    const deepLink = `bakong://qr?qr=${encodeURIComponent(qrString)}`;

    return {
      qrString,
      md5Hash,
      billNumber,
      deepLink,
    };
  }

  /**
   * Verifies Bakong Webhook / API confirmation
   */
  static verifyPayment(webhookData: {
    hash: string;
    amount: number;
    currency: string;
    billNumber: string;
  }, expectedTxn: {
    txnHash: string;
    amount: number;
    currency: string;
  }): boolean {
    if (webhookData.currency !== expectedTxn.currency) {
      return false;
    }
    // Strict precision check
    if (Math.abs(webhookData.amount - expectedTxn.amount) > 0.001) {
      return false;
    }
    return true;
  }
}
