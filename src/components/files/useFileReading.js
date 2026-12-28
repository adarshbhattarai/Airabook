import { useEffect, useRef, useState } from 'react';
import { useToast } from '@/components/ui/use-toast';
import { vectorizeAccountFile } from '@/services/accountFilesService';

/** Starts AI reading of a file and keeps each file's progress and error. */
export default function useFileReading({ accountId, setFiles }) {
  const { toast } = useToast();
  const [vectorizingIds, setVectorizingIds] = useState([]);
  const [vectorErrors, setVectorErrors] = useState({});
  const vectorRequests = useRef(new Map());
  useEffect(() => {
    setVectorizingIds([]);
    setVectorErrors({});
    return () => {
      vectorRequests.current.forEach((controller) => controller.abort());
      vectorRequests.current.clear();
    };
  }, [accountId]);

  const startVectorize = async (file) => {
    if (vectorRequests.current.has(file.id)) return;
    const controller = new AbortController();
    vectorRequests.current.set(file.id, controller);
    setVectorizingIds((ids) => [...ids, file.id]);
    setVectorErrors((errors) => ({ ...errors, [file.id]: '' }));
    try {
      const result = await vectorizeAccountFile({ accountId, fileId: file.id, signal: controller.signal });
      if (controller.signal.aborted) return;
      const data = result?.data || result;
      const vectorization = { ...(data?.vectorization || { status: data?.status || 'QUEUED' }), enabled: true };
      setFiles((items) => items.map((item) => item.id === file.id ? { ...item, vectorization } : item));
      toast({ title: 'AI reading requested', description: 'Check the processing status with Refresh. Book content is created separately.' });
    } catch (err) {
      if (controller.signal.aborted) return;
      setVectorErrors((errors) => ({ ...errors, [file.id]: [404, 405, 501].includes(err?.status)
        ? 'AI reading is not available on the backend yet.' : err?.message || 'Could not enable AI reading. Try again.' }));
    } finally {
      if (!controller.signal.aborted) {
        vectorRequests.current.delete(file.id);
        setVectorizingIds((ids) => ids.filter((id) => id !== file.id));
      }
    }
  };

  return { startVectorize, vectorizingIds, vectorErrors };
}
