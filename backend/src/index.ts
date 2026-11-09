import 'dotenv/config';
import app from './app.js';
import { initBackgroundWorkers } from './workers/dispatcher.js';
import initOrderSyncJob from './jobs/orderSyncJob.js';

const PORT = process.env.PORT || 5001;

app.listen(PORT, () => {
  console.log(`[Project S-Panel v0.3] Targeted Growth Engine listening at http://localhost:${PORT}`);
  // Legacy reseller sync workers retired in S-Panel v0.3
});

export default app;
