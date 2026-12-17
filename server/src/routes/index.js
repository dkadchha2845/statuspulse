import { Router } from 'express';
import healthRoutes from './health.routes.js';
import authRoutes from './auth.routes.js';
import monitorRoutes from './monitor.routes.js';

/** Mounts every feature router under /api. New routers are added here. */
const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/monitors', monitorRoutes);

export default router;
