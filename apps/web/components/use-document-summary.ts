'use client';

import { useEffect, useState } from 'react';
import { formatSummaryMessage, requestDocumentSummary } from '@acongm-peng/chat-sdk/summary';
import type { ChatUiMessage } from '@acongm-peng/chat-sdk';

// The parent is keyed by the canonical file, not the legacy catalog alias.
export const useDocumentSummary = (path: string | undefined, enabled: boolean, apiBase: string) => {
  const [messages, setMessages] = useState<ChatUiMessage[]>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!path || !enabled || messages) return;
    const controller = new AbortController();
    setFailed(false);
    requestDocumentSummary(path, controller.signal, apiBase + '/ai/summary').then(
      (data) => {
        if (!controller.signal.aborted) {
          setMessages([
            {
              id: 'summary-live-' + path,
              role: 'assistant',
              content: formatSummaryMessage(data),
              isSummary: true,
            },
          ]);
        }
      },
      () => {
        if (!controller.signal.aborted) setFailed(true);
      },
    );
    return () => controller.abort();
  }, [apiBase, enabled, path, messages]);
  return { messages, pending: enabled && !!path && !messages && !failed, failed };
};
