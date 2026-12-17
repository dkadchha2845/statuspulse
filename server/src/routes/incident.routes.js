import { Router } from 'express';
import * as incidents from '../controllers/incident.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { listIncidentsQuerySchema } from '../validators/incident.schemas.js';

const router = Router();

router.use(requireAuth);
router.get('/', validate({ query: listIncidentsQuerySchema }), incidents.list);

export default router;
