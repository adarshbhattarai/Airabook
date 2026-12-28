import { useCallback, useEffect, useMemo, useState } from 'react';
import { STATUS_FILTERS } from '@/lib/enterpriseRequests';
import { getAdminEnterpriseRequests } from '@/services/enterpriseOnboardingService';

const PAGE_SIZE = 20;

/** The list of company requests for one status and page, with the three waiting counts. */
const useEnterpriseQueue = () => {
  const [status, setStatus] = useState('SUBMITTED');
  const [page, setPage] = useState(0);
  const [result, setResult] = useState({ items: [], page: { number: 0, size: PAGE_SIZE, totalItems: 0, totalPages: 0 } });
  const [counts, setCounts] = useState({ submitted: 0, underReview: 0, verified: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [queue, submitted, underReview, verified] = await Promise.all([
        getAdminEnterpriseRequests({ status: status || undefined, page, size: PAGE_SIZE, sort: 'submittedAt,desc' }),
        getAdminEnterpriseRequests({ status: 'SUBMITTED', page: 0, size: 1 }),
        getAdminEnterpriseRequests({ status: 'UNDER_REVIEW', page: 0, size: 1 }),
        getAdminEnterpriseRequests({ status: 'VERIFIED', page: 0, size: 1 }),
      ]);
      setResult(queue);
      setCounts({
        submitted: submitted?.page?.totalItems || 0,
        underReview: underReview?.page?.totalItems || 0,
        verified: verified?.page?.totalItems || 0,
      });
    } catch (loadError) {
      setError(loadError.message || 'Unable to load enterprise onboarding requests.');
    } finally {
      setLoading(false);
    }
  }, [page, status]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const reviewableCount = counts.submitted + counts.underReview + counts.verified;
  const pageInfo = result?.page || { number: page, size: PAGE_SIZE, totalItems: 0, totalPages: 0 };
  const requests = result?.items || [];
  const selectedStatusLabel = useMemo(
    () => STATUS_FILTERS.find((filter) => filter.value === status)?.label || 'All requests',
    [status]
  );

  const changeStatus = (nextStatus) => {
    setPage(0);
    setStatus(nextStatus);
  };

  return {
    status, changeStatus, statusLabel: selectedStatusLabel, counts, reviewableCount, requests, page, setPage, pageInfo, loading, error, load: loadDashboard,
  };
};

export default useEnterpriseQueue;
