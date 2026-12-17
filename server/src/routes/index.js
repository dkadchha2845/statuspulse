import { Router } from 'express';
import healthRoutes from './health.routes.js';
import authRoutes from './auth.routes.js';
import monitorRoutes from './monitor.routes.js';
import incidentRoutes from './incident.routes.js';
import dashboardRoutes from './dashboard.routes.js';

/** Mounts every feature router under /api. New routers are added here. */
const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/monitors', monitorRoutes);
router.use('/incidents', incidentRoutes);
router.use('/dashboard', dashboardRoutes);

export default router;
