import dns from 'dns';

/**
 * Strict RFC Email Validation, Typo Detection, Disposable Domain Blocklist, and DNS MX Verification
 */

export const RFC_EMAIL_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

// Common misspelled TLDs
export const COMMON_TLD_TYPOS: Record<string, string> = {
  con: 'com',
  cor: 'com',
  cmo: 'com',
  cpm: 'com',
  ocm: 'com',
  comm: 'com',
  coom: 'com',
  cm: 'com',
  om: 'com',
  ne: 'net',
  net1: 'net',
  or: 'org',
  orgg: 'org',
  gox: 'gov',
};

// Common misspelled email domains
export const COMMON_DOMAIN_TYPOS: Record<string, string> = {
  'gmaill.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'gamil.com': 'gmail.com',
  'gmial.com': 'gmail.com',
  'gmaill.con': 'gmail.com',
  'gmail.con': 'gmail.com',
  'gmail.cor': 'gmail.com',
  'gmai.co': 'gmail.com',
  'gmaill.co': 'gmail.com',
  'hotmial.com': 'hotmail.com',
  'hotmai.com': 'hotmail.com',
  'hotamail.com': 'hotmail.com',
  'hotmaill.com': 'hotmail.com',
  'hotmail.con': 'hotmail.com',
  'yaho.com': 'yahoo.com',
  'yahooo.com': 'yahoo.com',
  'yaho.con': 'yahoo.com',
  'yahoo.con': 'yahoo.com',
  'yahou.com': 'yahoo.com',
  'outlok.com': 'outlook.com',
  'outloo.com': 'outlook.com',
  'outllok.com': 'outlook.com',
  'outlook.con': 'outlook.com',
  'iclud.com': 'icloud.com',
  'iclou.com': 'icloud.com',
  'icloud.con': 'icloud.com',
  'protonmial.com': 'proton.me',
  'protonmai.com': 'proton.me',
};

// Curated list of throwaway / disposable domains
export const DISPOSABLE_EMAIL_DOMAINS = new Set([
  'tempmail.com',
  'temp-mail.org',
  'temp-mail.io',
  '10minutemail.com',
  '10minutemail.net',
  'mailinator.com',
  'mailinator2.com',
  'guerrillamail.com',
  'guerrillamail.net',
  'guerrillamail.org',
  'guerrillamail.biz',
  'guerrillamail.de',
  'guerrillamailblock.com',
  'sharklasers.com',
  'grr.la',
  'pokemail.net',
  'throwawaymail.com',
  'trashmail.com',
  'trashmail.net',
  'trashmail.de',
  'trashmail.me',
  'yopmail.com',
  'yopmail.fr',
  'yopmail.net',
  'cool.fr.nf',
  'jetable.fr.nf',
  'getnada.com',
  'mohmal.com',
  'dispostable.com',
  'fakeinbox.com',
  'emailondeck.com',
  'crazymailing.com',
  'generator.email',
  'tempail.com',
  'dropmail.me',
  'tempm.com',
  'mytemp.email',
  'inboxbear.com',
  'mailcatch.com',
  'maildrop.cc',
  'mailforspam.com',
  'mintemail.com',
  'spambog.com',
  'spamgourmet.com',
  'tempmailaddress.com',
  'burnermail.io',
  'mytempemail.com',
  'zillamail.com',
  'tmpmail.org',
  'tmpmail.net',
  'nada.ltd',
  'inboxkitten.com',
  'chacuo.net',
  '0-mail.com',
  'armyspy.com',
  'cuvox.de',
  'dayrep.com',
  'fleckens.hu',
  'gustr.com',
  'jourrapide.com',
  'rhyta.com',
  'superrito.com',
  'teleworm.us',
  'tinymesh.com',
  'mailnesia.com',
  'disposablemail.com',
  'tempinbox.com',
]);

export const DISPOSABLE_KEYWORDS = [
  'tempmail',
  '10minutemail',
  'guerrillamail',
  'mailinator',
  'dispostable',
  'throwaway',
  'fakeinbox',
  'trashmail',
  'disposable',
  'yopmail',
  'burnermail',
  'mytemp',
  'fakeemail',
];

export interface EmailValidationResult {
  valid: boolean;
  error?: string;
  normalizedEmail?: string;
  domain?: string;
}

/**
 * Synchronous syntax, typo, and disposable check
 */
export function validateEmailAddress(email: string): EmailValidationResult {
  if (!email || typeof email !== 'string') {
    return { valid: false, error: 'Email address is required.' };
  }

  const trimmed = email.trim().toLowerCase();

  if (trimmed.length > 254) {
    return { valid: false, error: 'Email address exceeds maximum length of 254 characters.' };
  }

  if (!RFC_EMAIL_REGEX.test(trimmed)) {
    return { valid: false, error: 'Please enter a valid, RFC-compliant email address (e.g. user@domain.com).' };
  }

  const parts = trimmed.split('@');
  if (parts.length !== 2) {
    return { valid: false, error: 'Invalid email structure.' };
  }

  const [localPart, domain] = parts;

  if (localPart.length > 64) {
    return { valid: false, error: 'Email local part exceeds 64 characters.' };
  }

  if (domain.length < 3 || !domain.includes('.')) {
    return { valid: false, error: 'Email domain is incomplete or invalid.' };
  }

  // 1. Check for common domain typos (e.g. gmaill.com, hotmial.com)
  if (COMMON_DOMAIN_TYPOS[domain]) {
    const suggestion = COMMON_DOMAIN_TYPOS[domain];
    return {
      valid: false,
      error: `អក្ខរាវិរុទ្ធអ៊ីមែលមិនត្រឹមត្រូវ (Email domain typo detected: Did you mean @${suggestion}?)`,
    };
  }

  // 2. Check for common TLD typos (e.g. .con, .cor, .cmo)
  const domainParts = domain.split('.');
  const tld = domainParts[domainParts.length - 1];
  if (COMMON_TLD_TYPOS[tld]) {
    const suggestedTld = COMMON_TLD_TYPOS[tld];
    return {
      valid: false,
      error: `អក្ខរាវិរុទ្ធអ៊ីមែលមិនត្រឹមត្រូវ (Email domain typo detected: .${tld} is invalid, did you mean .${suggestedTld}?)`,
    };
  }

  // 3. Check against static disposable domain list
  if (DISPOSABLE_EMAIL_DOMAINS.has(domain)) {
    return {
      valid: false,
      error: `Disposable or temporary email service (@${domain}) is not permitted. Please use a permanent email provider (e.g. Gmail, Outlook, Yahoo, or custom corporate domain).`,
    };
  }

  // 4. Check for disposable pattern keywords in domain
  const domainLower = domain.toLowerCase();
  for (const keyword of DISPOSABLE_KEYWORDS) {
    if (domainLower.includes(keyword)) {
      return {
        valid: false,
        error: `Temporary email domain detected (@${domain}). Disposable email addresses are strictly blocked to prevent bot spam.`,
      };
    }
  }

  return { valid: true, normalizedEmail: trimmed, domain };
}

/**
 * Asynchronously verifies if domain has active MX servers using Node.js built-in dns.promises.resolveMx
 */
export async function verifyEmailDomainMx(domain: string): Promise<{ valid: boolean; error?: string }> {
  try {
    const records = await dns.promises.resolveMx(domain);
    if (!records || records.length === 0) {
      return {
        valid: false,
        error: 'អ៊ីមែលមិនត្រឹមត្រូវ ឬមិនមាន Server ទទួលសំបុត្រពិតប្រាកដឡើយ',
      };
    }

    // Check for null MX (RFC 7505: priority 0 and exchange ".")
    const hasValidExchange = records.some(
      (record) => record.exchange && record.exchange.trim().length > 0 && record.exchange.trim() !== '.'
    );

    if (!hasValidExchange) {
      return {
        valid: false,
        error: 'អ៊ីមែលមិនត្រឹមត្រូវ ឬមិនមាន Server ទទួលសំបុត្រពិតប្រាកដឡើយ',
      };
    }

    return { valid: true };
  } catch (err: any) {
    return {
      valid: false,
      error: 'អ៊ីមែលមិនត្រឹមត្រូវ ឬមិនមាន Server ទទួលសំបុត្រពិតប្រាកដឡើយ',
    };
  }
}

/**
 * Full email validation combining RFC syntax, typo detection, disposable blocker, and DNS MX resolution
 */
export async function validateEmailWithMx(email: string): Promise<EmailValidationResult> {
  const syncCheck = validateEmailAddress(email);
  if (!syncCheck.valid || !syncCheck.domain) {
    return syncCheck;
  }

  const mxCheck = await verifyEmailDomainMx(syncCheck.domain);
  if (!mxCheck.valid) {
    return {
      valid: false,
      error: mxCheck.error || 'អ៊ីមែលមិនត្រឹមត្រូវ ឬមិនមាន Server ទទួលសំបុត្រពិតប្រាកដឡើយ',
    };
  }

  return syncCheck;
}
