import * as dashboardService from '../services/dashboard.service.js';

export async function summary(req, res) {
  const result = await dashboardService.getDashboardSummary(req.user._id);
  res.json({ data: result });
}
