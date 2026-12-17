import * as incidentService from '../services/incident.service.js';

export async function list(req, res) {
  const { items, nextCursor } = await incidentService.listIncidents(
    req.user._id,
    req.validated.query,
  );
  res.json({ data: items, meta: { nextCursor } });
}
