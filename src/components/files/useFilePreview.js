import { useEffect, useState } from 'react';
import { getAccountFileContent } from '@/services/accountFilesService';

/** Loads the content of the file being previewed. */
export default function useFilePreview({ accountId }) {
  const [previewFile, setPreviewFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [previewText, setPreviewText] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const [previewAttempt, setPreviewAttempt] = useState(0);

  useEffect(() => {
    if (!previewFile) return undefined;
    const controller = new AbortController();
    let objectUrl = '';
    setPreviewUrl('');
    setPreviewText('');
    setPreviewError('');
    setPreviewLoading(true);
    getAccountFileContent({ accountId, fileId: previewFile.id, signal: controller.signal })
      .then(async (blob) => {
        if (previewFile.documentType === 'PDF') {
          if (blob.type && !blob.type.toLowerCase().includes('application/pdf')) {
            throw new Error('The server returned a file type that does not match this PDF.');
          }
          objectUrl = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
          setPreviewUrl(objectUrl);
        } else {
          const text = await blob.text();
          if (controller.signal.aborted) return;
          setPreviewText(text);
        }
      })
      .catch((err) => {
        if (err?.name !== 'AbortError') setPreviewError(err?.message || 'Could not open this document.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setPreviewLoading(false);
      });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [accountId, previewFile?.id, previewFile?.documentType, previewAttempt]);

  const closePreview = () => {
    setPreviewFile(null);
    setPreviewText('');
    setPreviewError('');
  };

  return { previewFile, setPreviewFile, previewUrl, previewText, previewLoading, previewError, setPreviewAttempt, closePreview };
}
