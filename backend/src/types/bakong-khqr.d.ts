declare module 'bakong-khqr' {
  export class BakongKHQR {
    generateIndividual(individualInfo: any): {
      status: {
        code: number;
        errorCode: number | null;
        message: string | null;
      };
      data: {
        qr: string;
        md5: string;
      } | null;
    };
    generateMerchant(merchantInfo: any): any;
  }

  export class IndividualInfo {
    constructor(
      bakongAccountId: string,
      merchantName: string,
      merchantCity: string,
      optional?: {
        currency?: number | string;
        amount?: number;
        billNumber?: string;
        storeLabel?: string;
        terminalLabel?: string;
        mobileNumber?: string;
        expirationTimestamp?: number;
      }
    );
  }

  export class MerchantInfo {
    constructor(...args: any[]);
  }

  export const khqrData: {
    currency: {
      usd: number;
      khr: number;
    };
    merchantType: {
      merchant: string;
      individual: string;
    };
  };

  const defaultExport: any;
  export default defaultExport;
}
