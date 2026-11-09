import 'dotenv/config';
import app from './app.js';
import { initCampaignSyncWorker } from './workers/campaignSync.worker.js';

const PORT = process.env.PORT || 5001;

app.listen(PORT, () => {
  console.log(`[Project S-Panel v0.3] Targeted Growth Engine listening at http://localhost:${PORT}`);
  // Initialize automated marketing campaign progress sync worker
  initCampaignSyncWorker();
});

export default app;
