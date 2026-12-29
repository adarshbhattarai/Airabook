import { useCallback, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createTestQuestion, deleteTestQuestion, getTestRun, listTestQuestions, listTestRuns, startTestRun,
  updateTestQuestion, websiteAgentKey,
} from '@/services/websiteAgentService';

const RUN_POLL_MS = 2000;
const RUN_LIST_POLL_MS = 5000;

export const isActiveRun = (run) => run?.status === 'QUEUED' || run?.status === 'RUNNING';

/** Test questions and runs of one workspace. Loads only while the Test tab is open, and polls only during a run. */
export default function useWebsiteAgentTests({ uid, accountId, runId, enabled }) {
  const queryClient = useQueryClient();
  const key = [...websiteAgentKey(uid, accountId), 'tests'];
  const questionsKey = [...key, 'questions'];
  const runsKey = [...key, 'runs'];

  const questionsQuery = useQuery({
    queryKey: questionsKey,
    queryFn: ({ signal }) => listTestQuestions({ accountId, signal }),
    enabled,
  });
  const runsQuery = useQuery({
    queryKey: runsKey,
    queryFn: ({ signal }) => listTestRuns({ accountId, signal }),
    enabled,
    refetchInterval: (query) => (query.state.data?.runs?.some(isActiveRun) ? RUN_LIST_POLL_MS : false),
  });
  const runs = runsQuery.data?.runs || [];
  const selectedRunId = runs.some((run) => run.id === runId) ? runId : runs[0]?.id || null;
  const runQuery = useQuery({
    queryKey: [...key, 'run', selectedRunId],
    queryFn: ({ signal }) => getTestRun({ accountId, id: selectedRunId, signal }),
    enabled: enabled && Boolean(selectedRunId),
    refetchInterval: (query) => (isActiveRun(query.state.data) ? RUN_POLL_MS : false),
  });

  // The opened run is polled more often than the list, so it is the first to know that it finished.
  const run = runQuery.data;
  useEffect(() => {
    if (!run) return;
    queryClient.setQueryData(runsKey, (current) => (current ? {
      ...current,
      runs: current.runs.map((item) => {
        if (item.id !== run.id) return item;
        const { results: _results, ...summary } = run;
        return summary;
      }),
    } : current));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runsKey is rebuilt on every render from the same values
  }, [run, queryClient, uid, accountId]);

  const refreshQuestions = () => queryClient.invalidateQueries({ queryKey: questionsKey });
  const refreshRuns = () => queryClient.invalidateQueries({ queryKey: runsKey });

  const saveQuestion = async (id, question) => {
    try {
      return id ? await updateTestQuestion({ accountId, id, question })
        : await createTestQuestion({ accountId, question });
    } finally {
      void refreshQuestions();
    }
  };

  const removeQuestion = async (id) => {
    try {
      await deleteTestQuestion({ accountId, id });
    } catch (error) {
      // Someone else already deleted it, which is the result this person wanted.
      if (error?.status !== 404) throw error;
    }
    await refreshQuestions();
  };

  const start = useCallback(async (configuration) => {
    try {
      const started = await startTestRun({ accountId, configuration });
      queryClient.setQueryData(runsKey, (current) => ({ runs: [started, ...(current?.runs || [])] }));
      queryClient.setQueryData([...key, 'run', started.id], { ...started, results: [] });
      return started;
    } finally {
      void refreshRuns();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the keys are rebuilt on every render from the same values
  }, [accountId, uid, queryClient]);

  return {
    questionsQuery,
    questions: questionsQuery.data?.questions || [],
    questionLimit: questionsQuery.data?.limit,
    runsQuery,
    runs,
    runQuery,
    selectedRunId,
    activeRun: runs.find(isActiveRun) || null,
    saveQuestion,
    removeQuestion,
    start,
  };
}
