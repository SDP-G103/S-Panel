import 'dotenv/config';
import app from './app.js';
import { initBackgroundWorkers } from './workers/dispatcher.js';
import initOrderSyncJob from './jobs/orderSyncJob.js';

const PORT = process.env.PORT || 5001;

app.listen(PORT, () => {
  console.log(`[Project S-Panel] Backend server listening at http://localhost:${PORT}`);
  initBackgroundWorkers();
  initOrderSyncJob();
});

export default app;
