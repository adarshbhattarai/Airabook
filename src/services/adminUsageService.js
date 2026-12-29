import { apiService } from '@/services/ApiService';
import { SERVICE_ENDPOINTS } from '@/config/serviceEndpoints';

/** AI and storage cost of every account, or of one. The backend enforces SYSTEM_ADMIN access. */
export const getUsageReport = async ({ from, to, accountId }) => {
  const query = new URLSearchParams({ from, to });
  if (accountId) query.set('accountId', accountId);
  const report = await apiService.get(`${SERVICE_ENDPOINTS.spring.paths.adminUsage}?${query}`);
  if (!report?.totals || !Array.isArray(report.accounts) || !Array.isArray(report.days)) {
    throw new Error('Invalid usage report');
  }
  return report;
};
