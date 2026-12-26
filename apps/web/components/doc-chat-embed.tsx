'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSession } from '@acongm-peng/auth-client';
import { DocsChatShell, usePageBoundChat, type DocChatContext } from '@acongm-peng/chat-ui/react';
import {
  createArticleRef,
  resolveChatV1Context,
  searchKnowledgeCatalog,
  type KnowledgeRef,
  type ArticleIndexEntry,
  type KnowledgeSearchHit,
} from '@acongm-peng/kb-catalog';
import { extractDocPageContent, moduleKeyFromLegacyPath } from '@/lib/doc-chat-path';
import { getDocModulesRegistry } from '@/lib/modules.registry';
import { DEFAULT_SUMMARIES_URL } from '@acongm-peng/chat-sdk/summary';
import { useDocumentSummary } from './use-document-summary';
import type { ChatUiMessage } from '@acongm-peng/chat-sdk';

function pointerKey(userId: string, pagePath: string): string {
  return `acongm.portal.chat.v2:${userId}:${pagePath}`;
}

/**
 * Portal Drawer intentionally keeps only a per-user/page chatId pointer in
 * localStorage. Transcript/history always comes from `/api/chats/:id` via the
 * shared chat module integration hook.
 */
export function DocChatEmbed({
  apiBase = '/api',
  summariesUrl = process.env.NEXT_PUBLIC_SUMMARIES_URL || DEFAULT_SUMMARIES_URL,
  portalContainer,
  active,
  pagePath,
  summaryPath,
  initialMessages,
  requestPath,
  pathname,
  title,
}: {
  apiBase?: string;
  summariesUrl?: string;
  portalContainer?: HTMLElement;
  active?: boolean;
  pagePath: string;
  summaryPath: string;
  initialMessages: ChatUiMessage[];
  requestPath?: string;
  pathname: string;
  title: string;
}) {
  const moduleKey = moduleKeyFromLegacyPath(summaryPath);
  const { status, error, retry, accessToken, userId, clientId, isAnonymous, ensureGuestAuth } =
    useSession();

  const [content, setContent] = useState('');
  const [chips, setChips] = useState<KnowledgeRef[]>(() => [
    createArticleRef({ moduleKey, pagePath: summaryPath, title }),
  ]);
  const registry = useMemo(() => getDocModulesRegistry(), []);
  const pagePointerKey = useCallback((uid: string) => pointerKey(uid, pagePath), [pagePath]);
  const prepareAuth = useCallback(async () => {
    if (userId && accessToken) {
      return { userId, accessToken };
    }
    const next = await ensureGuestAuth();
    if (!next?.user?.id || !next.access_token) return null;
    return { userId: next.user.id, accessToken: next.access_token };
  }, [accessToken, ensureGuestAuth, userId]);

  const {
    chatId,
    seedMessages,
    ready: chatReady,
    restoreError,
    retryRestore,
    hasOlderMessages,
    loadingOlder,
    loadOlderMessages,
    binding,
  } = usePageBoundChat({
    userId,
    accessToken,
    pagePath,
    moduleKey,
    pointerKey: pagePointerKey,
    chatsBaseUrl: apiBase + '/chats',
    title,
    chips,
    metadata: {
      surface: 'portal',
      routePath: pathname,
    },
    prepareAuth,
  });

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setContent(extractDocPageContent(portalContainer));
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname, portalContainer]);

  const context = useMemo<DocChatContext>(() => {
    const primary = resolveChatV1Context(chips);
    return {
      ...primary,
      defaultScope: primary.scope,
      content: primary.scope === 'article' && primary.pagePath === summaryPath ? content || undefined : undefined,
      summariesUrl,
      historyMode: 'long',
      callSourcePrefix: 'portal',
      defaultModel: 'deepseek-flash',
      ...binding,
      runtimeKey: resolvePortalRuntimeKey({
        pagePath,
        userId,
        clientId,
        isAnonymous,
      }),
    };
  }, [
    chips,
    pagePath,
    summaryPath,
    summariesUrl,
    content,
    binding,
    userId,
    clientId,
    isAnonymous,
  ]);

  const resolveMentionHits = useCallback(
    (query: string, articles?: ArticleIndexEntry[]): KnowledgeSearchHit[] =>
      searchKnowledgeCatalog({
        registry,
        isolation: { allowedDomains: [], allowedModules: [] },
        articles,
        query,
        limit: 16,
      }),
    [registry],
  );

  const blockedByRestore = Boolean(restoreError);
  const composerDisabled =
    status === 'restoring' || status === 'error' || !chatReady || blockedByRestore;
  const placeholder = resolveComposerPlaceholder({
    status,
    chatReady,
    restoreError,
  });
  // Provide just this page's card. The client downloads the full index on @/+ only.
  const [open, setOpen] = useState(false);
  const canLoad = open && !composerDisabled && !chatId && seedMessages === null;
  const summary = useDocumentSummary(requestPath, canLoad, apiBase);
  const effectiveSeedMessages = blockedByRestore || !chatReady
    ? []
    : seedMessages ?? summary.messages ?? initialMessages;

  return (
    <DocsChatShell
      portalContainer={portalContainer}
      active={active}
      onOpenChange={setOpen}
      notice={
        <>
          {summary.pending && <progress aria-label="内容提炼" />}
          {canLoad && summary.failed && <p role="status">暂无摘要</p>}
          {status === 'error' ? (
            <div className="portal-chat-auth-error" role="alert">
              <p>{error || '无法准备访客会话'}</p>
              <button type="button" onClick={retry}>
                重试
              </button>
            </div>
          ) : null}
          {restoreError ? (
            <div className="portal-chat-restore-error" role="alert">
              <p>{restoreError}</p>
              <button type="button" onClick={retryRestore}>
                重试
              </button>
            </div>
          ) : null}
        </>
      }
      context={context}
      seedMessages={effectiveSeedMessages}
      chips={chips}
      onChipsChange={setChips}
      resolveMentionHits={resolveMentionHits}
      composerDisabled={composerDisabled}
      placeholder={placeholder}
      hasOlderMessages={hasOlderMessages}
      loadingOlder={loadingOlder}
      onLoadOlderMessages={loadOlderMessages}
    />
  );
}

function resolvePortalRuntimeKey(input: {
  pagePath: string;
  userId?: string | null;
  clientId?: string;
  isAnonymous: boolean;
}): string {
  if (input.userId && !input.isAnonymous) {
    return `portal:${input.userId}:${input.pagePath}`;
  }
  return `portal:${input.clientId || 'guest'}:${input.pagePath}`;
}

function resolveComposerPlaceholder(input: {
  status: string;
  chatReady: boolean;
  restoreError: string | null;
}): string {
  if (input.status === 'restoring') return '正在准备安全会话…';
  if (input.status === 'error') return '访客会话准备失败，请重试或先登录。';
  if (input.restoreError && !input.chatReady) return '正在重新加载会话历史…';
  if (input.restoreError) return input.restoreError;
  if (!input.chatReady) return '正在加载会话历史…';
  return '有什么可以帮忙的？输入 @ 引用知识…';
}
