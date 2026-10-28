/**
 * Strict RFC Email Validation and Disposable Domain Blocklist
 */

export const RFC_EMAIL_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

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
  'guerrillamailblock.com',
  'sharklasers.com',
  'grr.la',
  'pokemail.net',
  'throwawaymail.com',
  'trashmail.com',
  'trashmail.net',
  'trashmail.de',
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
]);

const DISPOSABLE_KEYWORDS = [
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
];

export interface EmailValidationResult {
  valid: boolean;
  error?: string;
  normalizedEmail?: string;
}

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

  // Check against static disposable domain list
  if (DISPOSABLE_EMAIL_DOMAINS.has(domain)) {
    return {
      valid: false,
      error: `Disposable or temporary email service (@${domain}) is not permitted. Please use a permanent email provider (e.g. Gmail, Outlook, Yahoo, or custom corporate domain).`,
    };
  }

  // Check for disposable pattern keywords in domain
  const domainLower = domain.toLowerCase();
  for (const keyword of DISPOSABLE_KEYWORDS) {
    if (domainLower.includes(keyword)) {
      return {
        valid: false,
        error: `Temporary email domain detected (@${domain}). Disposable email addresses are strictly blocked to prevent bot spam.`,
      };
    }
  }

  return { valid: true, normalizedEmail: trimmed };
}
