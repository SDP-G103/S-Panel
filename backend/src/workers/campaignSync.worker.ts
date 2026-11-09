import cron, { ScheduledTask } from 'node-cron';
import prisma from '../db/prisma.js';
import { getTikTokCampaignMetrics } from '../services/marketing/tiktok.service.js';

let isSyncRunning = false;

/**
 * Worker logic to poll Marketing API Gateways (TikTok / Facebook)
 * for all RUNNING campaigns and update deliveredReach / completion status in DB.
 */
export async function runCampaignSync(): Promise<{
  checked: number;
  updated: number;
  completed: number;
}> {
  if (isSyncRunning) {
    console.log('[Campaign Sync Worker] Previous sync cycle is still running. Skipping.');
    return { checked: 0, updated: 0, completed: 0 };
  }

  isSyncRunning = true;
  let checked = 0;
  let updated = 0;
  let completed = 0;

  try {
    const runningCampaigns = await prisma.campaign.findMany({
      where: { status: 'RUNNING' },
    });

    checked = runningCampaigns.length;

    if (checked === 0) {
      return { checked: 0, updated: 0, completed: 0 };
    }

    console.log(`[Campaign Sync Worker] Checking ${checked} active RUNNING campaigns...`);

    for (const campaign of runningCampaigns) {
      try {
        let deliveredReach = campaign.deliveredReach;
        let isCompleted = false;

        if (campaign.platform === 'TIKTOK') {
          const metrics = await getTikTokCampaignMetrics(
            campaign.providerCampaignId || `sim_tt_${campaign.id}`,
            campaign.targetReach,
            campaign.deliveredReach
          );
          deliveredReach = metrics.deliveredReach;
          isCompleted = metrics.isCompleted || deliveredReach >= campaign.targetReach;
        } else {
          // Facebook adapter simulation progress
          const increment = Math.max(
            50,
            Math.floor(campaign.targetReach * (0.10 + Math.random() * 0.15))
          );
          deliveredReach = Math.min(campaign.targetReach, campaign.deliveredReach + increment);
          isCompleted = deliveredReach >= campaign.targetReach;
        }

        const newStatus = isCompleted ? 'COMPLETED' : 'RUNNING';
        const hasChanged =
          deliveredReach !== campaign.deliveredReach || newStatus !== campaign.status;

        if (hasChanged) {
          await prisma.campaign.update({
            where: { id: campaign.id },
            data: {
              deliveredReach,
              status: newStatus,
            },
          });

          updated++;
          if (newStatus === 'COMPLETED') {
            completed++;
            console.log(
              `[Campaign Sync Worker] Campaign ${campaign.id} reached target reach (${deliveredReach}/${campaign.targetReach}). Marked as COMPLETED.`
            );
          }
        }
      } catch (itemErr: any) {
        console.error(
          `[Campaign Sync Worker] Error syncing campaign ${campaign.id}:`,
          itemErr.message
        );
      }
    }

    if (updated > 0) {
      console.log(
        `[Campaign Sync Worker] Cycle completed: ${checked} checked, ${updated} updated, ${completed} completed.`
      );
    }

    return { checked, updated, completed };
  } catch (err: any) {
    console.error('[Campaign Sync Worker] Critical sync cycle failure:', err.message);
    return { checked, updated, completed };
  } finally {
    isSyncRunning = false;
  }
}

/**
 * Initialize Campaign Progress Sync Worker
 * Runs every 5 minutes (schedule: every 5 minutes) with a startup check
 */
export function initCampaignSyncWorker(): ScheduledTask {
  console.log('[Campaign Sync Worker] Initializing Campaign Progress Sync Worker (schedule: every 5 minutes)...');

  // Perform an initial sync check shortly after server startup
  setTimeout(() => {
    runCampaignSync().catch((err) => {
      console.error('[Campaign Sync Worker] Startup sync error:', err.message);
    });
  }, 5000);

  // Schedule task to repeat every 5 minutes
  const task = cron.schedule('*/5 * * * *', async () => {
    await runCampaignSync();
  });

  return task;
}

export default initCampaignSyncWorker;
