import { Router } from 'express';
import { isDBConnected } from '../config/db.js';

const router = Router();

// Used by the hosting platform (and by us) to check the API and DB are alive.
router.get('/', (req, res) => {
  const dbConnected = isDBConnected();
  res.status(dbConnected ? 200 : 503).json({
    data: {
      status: dbConnected ? 'ok' : 'degraded',
      db: dbConnected ? 'connected' : 'disconnected',
      uptimeSeconds: Math.round(process.uptime()),
    },
  });
});

export default router;
