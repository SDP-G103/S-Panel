export type PlatformKey =
  | 'All'
  | 'Facebook'
  | 'TikTok'
  | 'Telegram'
  | 'YouTube'
  | 'Instagram'
  | 'Other';

export interface PlatformTab {
  key: PlatformKey;
  label: string;
  icon: string;
  description?: string;
}

export const PLATFORM_TABS: PlatformTab[] = [
  { key: 'All', label: 'All', icon: '🌐', description: 'All available social growth services' },
  { key: 'Facebook', label: 'Facebook', icon: '📘', description: 'Page Likes, Followers, Video Views & Shares' },
  { key: 'TikTok', label: 'TikTok', icon: '🎵', description: 'Followers, Likes, Views & Live Stream Boost' },
  { key: 'Telegram', label: 'Telegram', icon: '✈️', description: 'Channel Members, Post Views & Reactions' },
  { key: 'YouTube', label: 'YouTube', icon: '▶️', description: 'Subscribers, High Retention Views & Watch Hours' },
  { key: 'Instagram', label: 'Instagram', icon: '📸', description: 'Followers, Likes, Reels Views & Comments' },
  { key: 'Other', label: 'Other Services', icon: '⚡', description: 'Canva, Discord, Spotify, Web Traffic & More' },
];

/**
 * Checks whether a service matches a specific platform.
 * Supports keyword search in category and service name.
 */
export function serviceMatchesPlatform(
  service: { name?: string; category?: string },
  platform: PlatformKey
): boolean {
  if (platform === 'All') return true;

  const category = (service.category || '').toLowerCase();
  const name = (service.name || '').toLowerCase();
  const text = `${category} ${name}`;

  // Facebook: matches 'Facebook' or 'FB'
  const isFb =
    text.includes('facebook') ||
    /(?:^|[^a-z0-9])fb(?:$|[^a-z0-9])/i.test(text);

  // TikTok: matches 'TikTok'
  const isTikTok = text.includes('tiktok');

  // Telegram: matches 'Telegram' or 'TG'
  const isTelegram =
    text.includes('telegram') ||
    /(?:^|[^a-z0-9])tg(?:$|[^a-z0-9])/i.test(text);

  // YouTube: matches 'YouTube' or 'YT'
  const isYouTube =
    text.includes('youtube') ||
    /(?:^|[^a-z0-9])yt(?:$|[^a-z0-9])/i.test(text);

  // Instagram: matches 'Instagram' or 'IG'
  const isInstagram =
    text.includes('instagram') ||
    /(?:^|[^a-z0-9])ig(?:$|[^a-z0-9])/i.test(text);

  switch (platform) {
    case 'Facebook':
      return isFb;
    case 'TikTok':
      return isTikTok;
    case 'Telegram':
      return isTelegram;
    case 'YouTube':
      return isYouTube;
    case 'Instagram':
      return isInstagram;
    case 'Other':
      return !isFb && !isTikTok && !isTelegram && !isYouTube && !isInstagram;
    default:
      return true;
  }
}

/**
 * Resolves the primary platform key for a service.
 */
export function getServicePlatform(service: { name?: string; category?: string }): PlatformKey {
  if (serviceMatchesPlatform(service, 'Facebook')) return 'Facebook';
  if (serviceMatchesPlatform(service, 'TikTok')) return 'TikTok';
  if (serviceMatchesPlatform(service, 'Telegram')) return 'Telegram';
  if (serviceMatchesPlatform(service, 'YouTube')) return 'YouTube';
  if (serviceMatchesPlatform(service, 'Instagram')) return 'Instagram';
  return 'Other';
}

/**
 * Filters a list of services by platform key.
 */
export function filterServicesByPlatform<T extends { name?: string; category?: string }>(
  services: T[],
  platform: PlatformKey
): T[] {
  if (platform === 'All') return services;
  return services.filter((s) => serviceMatchesPlatform(s, platform));
}

/**
 * Groups services by platform for grouped dropdowns and categorizations.
 */
export function groupServicesByPlatform<T extends { name?: string; category?: string }>(
  services: T[]
): Array<{ platform: PlatformTab; services: T[] }> {
  return PLATFORM_TABS.filter((t) => t.key !== 'All')
    .map((platform) => ({
      platform,
      services: services.filter((s) => serviceMatchesPlatform(s, platform.key)),
    }))
    .filter((group) => group.services.length > 0);
}
