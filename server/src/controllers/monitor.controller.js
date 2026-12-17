import * as monitorService from '../services/monitor.service.js';
import * as checkService from '../services/check.service.js';
import * as statsService from '../services/stats.service.js';

export async function list(req, res) {
  const monitors = await monitorService.listMonitors(req.user._id);
  res.json({ data: monitors });
}

export async function create(req, res) {
  const monitor = await monitorService.createMonitor(req.user._id, req.validated.body);
  res.status(201).json({ data: monitor });
}

export async function getOne(req, res) {
  const monitor = await monitorService.findOwnedMonitor(req.user._id, req.params.id);
  res.json({ data: monitor });
}

export async function update(req, res) {
  const monitor = await monitorService.updateMonitor(
    req.user._id,
    req.params.id,
    req.validated.body,
  );
  res.json({ data: monitor });
}

export async function remove(req, res) {
  await monitorService.deleteMonitor(req.user._id, req.params.id);
  res.status(204).end();
}

export async function pause(req, res) {
  const monitor = await monitorService.pauseMonitor(req.user._id, req.params.id);
  res.json({ data: monitor });
}

export async function resume(req, res) {
  const monitor = await monitorService.resumeMonitor(req.user._id, req.params.id);
  res.json({ data: monitor });
}

export async function checkNow(req, res) {
  const { check, monitor } = await checkService.runCheckNow(req.user._id, req.params.id);
  res.json({ data: { check, monitor } });
}

export async function listChecks(req, res) {
  const monitor = await monitorService.findOwnedMonitor(req.user._id, req.params.id);
  const { items, nextCursor } = await statsService.listChecks(monitor._id, req.validated.query);
  res.json({ data: items, meta: { nextCursor } });
}

export async function stats(req, res) {
  const monitor = await monitorService.findOwnedMonitor(req.user._id, req.params.id);
  const result = await statsService.getMonitorStats(monitor._id, req.validated.query.range);
  res.json({ data: result });
}
