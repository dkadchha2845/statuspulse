import { Router } from 'express';
import * as monitors from '../controllers/monitor.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { validateObjectId } from '../middleware/validateObjectId.js';
import { createMonitorSchema, updateMonitorSchema } from '../validators/monitor.schemas.js';

const router = Router();

router.use(requireAuth); // every monitor route needs a logged-in user
router.param('id', validateObjectId);

router.get('/', monitors.list);
router.post('/', validate({ body: createMonitorSchema }), monitors.create);
router.get('/:id', monitors.getOne);
router.patch('/:id', validate({ body: updateMonitorSchema }), monitors.update);
router.delete('/:id', monitors.remove);
router.post('/:id/pause', monitors.pause);
router.post('/:id/resume', monitors.resume);
router.post('/:id/check', monitors.checkNow);

export default router;
