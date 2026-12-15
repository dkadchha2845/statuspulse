import { Router } from 'express';
import healthRoutes from './health.routes.js';

/** Mounts every feature router under /api. New routers are added here. */
const router = Router();

router.use('/health', healthRoutes);

export default router;
