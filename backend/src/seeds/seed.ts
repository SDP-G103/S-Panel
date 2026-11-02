import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import prisma from '../db/prisma.js';

async function main() {
  console.log('[Seed] Seeding Project S-Panel database...');

  // 1. Seed Admin User
  const adminEmail = process.env.ADMIN_EMAIL || 'admin@spanel.com';
  const adminPassword = process.env.ADMIN_PASSWORD || 'admin_secure_pass123@';
  const adminHash = await bcrypt.hash(adminPassword, 10);

  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      role: 'admin',
      balance: 1000.0,
    },
    create: {
      email: adminEmail,
      passwordHash: adminHash,
      balance: 1000.0,
      role: 'admin',
      apiKey: 'adm_' + uuidv4().replace(/-/g, ''),
    },
  });
  console.log(`[Seed] Admin created: ${admin.email}`);

  // 2. Seed Demo Client User
  const clientEmail = 'client@spanel.com';
  const clientHash = await bcrypt.hash('client123@', 10);

  const client = await prisma.user.upsert({
    where: { email: clientEmail },
    update: {
      balance: 50.0,
    },
    create: {
      email: clientEmail,
      passwordHash: clientHash,
      balance: 50.0,
      role: 'user',
      apiKey: 'usr_' + uuidv4().replace(/-/g, ''),
    },
  });
  console.log(`[Seed] Demo Client created: ${client.email} with $50.00 balance`);

  // 3. Seed Primary Provider
  const provider = await prisma.provider.create({
    data: {
      name: 'Khmer-SMM Primary Provider',
      apiUrl: process.env.PROVIDER_API_URL || 'https://khmer-smm.com/api/v2',
      apiKey: process.env.PROVIDER_API_KEY || '6c7f62cd3c7f82a5d97916ad72fb6eb0',
      balance: 0.0,
      status: 'active',
    },
  });
  console.log(`[Seed] Provider created: ${provider.name}`);

  // 4. Seed Services
  const defaultServices = [
    {
      category: 'Telegram',
      name: 'Telegram Channel Members [Real & High Quality] [Instant]',
      providerServiceId: '101',
      costPer1k: 0.45,
      ratePer1k: 0.65,
      minQuantity: 100,
      maxQuantity: 50000,
    },
    {
      category: 'Telegram',
      name: 'Telegram Post Views [100% Real & Fast Speed]',
      providerServiceId: '102',
      costPer1k: 0.04,
      ratePer1k: 0.08,
      minQuantity: 500,
      maxQuantity: 100000,
    },
    {
      category: 'Instagram',
      name: 'Instagram Followers [Guaranteed 30 Days Refill]',
      providerServiceId: '103',
      costPer1k: 0.8,
      ratePer1k: 1.25,
      minQuantity: 100,
      maxQuantity: 30000,
    },
    {
      category: 'Instagram',
      name: 'Instagram Post Likes [Instant Start, Real]',
      providerServiceId: '104',
      costPer1k: 0.18,
      ratePer1k: 0.35,
      minQuantity: 100,
      maxQuantity: 50000,
    },
    {
      category: 'TikTok',
      name: 'TikTok Video Views [Speed: 1M/Day] [Non Drop]',
      providerServiceId: '105',
      costPer1k: 0.02,
      ratePer1k: 0.05,
      minQuantity: 500,
      maxQuantity: 1000000,
    },
    {
      category: 'TikTok',
      name: 'TikTok Organic Followers [Active Accounts]',
      providerServiceId: '106',
      costPer1k: 1.2,
      ratePer1k: 1.9,
      minQuantity: 100,
      maxQuantity: 25000,
    },
    {
      category: 'Facebook',
      name: 'Facebook Page Likes + Followers [Worldwide]',
      providerServiceId: '107',
      costPer1k: 1.2,
      ratePer1k: 1.8,
      minQuantity: 100,
      maxQuantity: 20000,
    },
    {
      category: 'YouTube',
      name: 'YouTube High Retention Views [Suggested Videos]',
      providerServiceId: '108',
      costPer1k: 1.6,
      ratePer1k: 2.4,
      minQuantity: 500,
      maxQuantity: 100000,
    },
    {
      category: 'YouTube',
      name: 'YouTube Video Likes [Worldwide, Non-Drop]',
      providerServiceId: '109',
      costPer1k: 0.7,
      ratePer1k: 1.1,
      minQuantity: 100,
      maxQuantity: 10000,
    },
  ];

  for (const s of defaultServices) {
    await prisma.service.create({
      data: {
        ...s,
        providerId: provider.id,
        isActive: true,
      },
    });
  }
  console.log(`[Seed] Seeded ${defaultServices.length} default services.`);
  console.log('[Seed] Database initialization completed cleanly. 0 dummy transactions seeded.');
}

main()
  .catch((e) => {
    console.error('[Seed Error]:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
