import { useRef, useState } from 'react';
import { useToast } from '@/components/ui/use-toast';
import {
  approveAdminEnterpriseRequest,
  declineAdminEnterpriseRequest,
  getAdminEnterpriseRequest,
  getAdminEnterpriseVerificationHistory,
  recordAdminEnterpriseVerification,
} from '@/services/enterpriseOnboardingService';

/** The open request: its details, its verification, and approving or declining it. Reloads the queue after a change. */
const useEnterpriseReview = (loadDashboard) => {
  const { toast } = useToast();
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [approvalNotes, setApprovalNotes] = useState('');
  const [declineReason, setDeclineReason] = useState('');
  const [declineMode, setDeclineMode] = useState(false);
  const [action, setAction] = useState('');
  const [verification, setVerification] = useState(null);
  const [verificationOutcome, setVerificationOutcome] = useState('PASSED');
  const [verificationReason, setVerificationReason] = useState('MANUAL_REVIEW_COMPLETED');
  const detailVersion = useRef(0);

  const openRequest = async (request) => {
    const version = ++detailVersion.current;
    setSelectedRequest(request);
    setVerification(null);
    setDetailLoading(true);
    setDetailError('');
    setApprovalNotes('');
    setDeclineReason('');
    setDeclineMode(false);
    try {
      const [detail, history] = await Promise.all([
        getAdminEnterpriseRequest(request.id), getAdminEnterpriseVerificationHistory(request.id),
      ]);
      if (version !== detailVersion.current) return;
      setSelectedRequest(detail);
      setVerification(history);
    } catch (loadError) {
      if (version !== detailVersion.current) return;
      setDetailError(loadError.message || 'Unable to load request details.');
    } finally {
      if (version === detailVersion.current) setDetailLoading(false);
    }
  };

  const closeRequest = (open) => {
    if (action) return;
    if (!open) {
      detailVersion.current += 1;
      setSelectedRequest(null);
      setDetailError('');
      setDeclineMode(false);
    }
  };

  const verifyRequest = async () => {
    if (!selectedRequest) return;
    setAction('verify');
    setDetailError('');
    try {
      await recordAdminEnterpriseVerification(selectedRequest.id, verificationOutcome, verificationReason);
      // A saved outcome invalidates the previous approval gate until fresh history loads.
      setVerification(null);
      const [detail, history] = await Promise.all([
        getAdminEnterpriseRequest(selectedRequest.id), getAdminEnterpriseVerificationHistory(selectedRequest.id),
      ]);
      setSelectedRequest(detail);
      setVerification(history);
      toast({ title: 'Business verification recorded', description: 'The review result has been saved.' });
      await loadDashboard();
    } catch (actionError) {
      setDetailError(actionError.message || 'Unable to record verification.');
    } finally {
      setAction('');
    }
  };

  const approve = async () => {
    if (!selectedRequest) return;
    setAction('approve');
    setDetailError('');
    try {
      await approveAdminEnterpriseRequest(selectedRequest.id, approvalNotes);
      toast({
        title: 'Enterprise request approved',
        description: `${selectedRequest.proposedAccountName} is now an active workspace.`,
        variant: 'appSuccess',
      });
      setSelectedRequest(null);
      await loadDashboard();
    } catch (actionError) {
      setDetailError(actionError.message || 'Approval failed. Please try again.');
    } finally {
      setAction('');
    }
  };

  const decline = async () => {
    if (!selectedRequest || declineReason.trim().length < 3) return;
    setAction('decline');
    setDetailError('');
    try {
      await declineAdminEnterpriseRequest(selectedRequest.id, declineReason);
      toast({
        title: 'Enterprise request declined',
        description: 'The requester can see the decision in their workspace hub.',
      });
      setSelectedRequest(null);
      await loadDashboard();
    } catch (actionError) {
      setDetailError(actionError.message || 'Decline failed. Please try again.');
    } finally {
      setAction('');
    }
  };

  const changeVerificationOutcome = (outcome) => {
    setVerificationOutcome(outcome);
    setVerificationReason(outcome === 'PASSED' ? 'MANUAL_REVIEW_COMPLETED' : 'INSUFFICIENT_INFORMATION');
  };

  return {
    request: selectedRequest, loading: detailLoading, error: detailError, action, openRequest, onOpenChange: closeRequest,
    reload: () => openRequest(selectedRequest),
    verification, verificationOutcome, changeVerificationOutcome, verificationReason, setVerificationReason, verifyRequest,
    approvalNotes, setApprovalNotes, approve,
    declineMode, setDeclineMode, declineReason, setDeclineReason, decline,
  };
};

export default useEnterpriseReview;
