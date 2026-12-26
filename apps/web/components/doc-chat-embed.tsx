'use client';

import { useCallback, useMemo, useState } from 'react';
import { getUserSettings, useSession } from '@acongm-peng/auth-client';
import {
  DocsChatShell,
  useChatModelPreference,
  usePageBoundChat,
  type DocChatContext,
} from '@acongm-peng/chat-ui/docs';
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

const resolveMentionHits = (query: string, articles?: ArticleIndexEntry[]): KnowledgeSearchHit[] =>
  searchKnowledgeCatalog({
    registry: getDocModulesRegistry(),
    isolation: { allowedDomains: [], allowedModules: [] },
    articles,
    query,
    limit: 16,
  });

/**
 * __CUSTOM__TAG__
 * @purpose 将 Fumadocs 的当前文档和用户身份交给共享阅读助手。
 * @reason 文档路径决定历史归属，抽屉打开时才需要正文和登录账号的模型偏好。
 * 浏览器仅按用户及文档保存 chatId，历史消息由共享包从 /api/chats/:id 恢复。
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

  const [open, setOpen] = useState(false);
  // 同一路由下保留已打开的历史和草稿；空正文也属于已激活的文档。
  const [content, setContent] = useState<string>();
  const activated = content !== undefined;
  const onOpenChange = useCallback((next: boolean) => {
    setOpen(next);
    if (next) setContent(extractDocPageContent(portalContainer));
  }, [portalContainer]);
  const modelPreference = useChatModelPreference({
    userId,
    accessToken,
    enabled: open && status === 'authenticated',
    active,
    baseUrl: apiBase + '/user',
    getUserSettings,
  });
  const [chips, setChips] = useState<KnowledgeRef[]>(() => [
    createArticleRef({ moduleKey, pagePath: summaryPath, title }),
  ]);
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
    enabled: activated,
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

  const context = useMemo<DocChatContext>(() => {
    const primary = resolveChatV1Context(chips);
    return {
      ...primary,
      defaultScope: primary.scope,
      content: primary.scope === 'article' && primary.pagePath === summaryPath ? content || undefined : undefined,
      summariesUrl,
      historyMode: 'long',
      callSourcePrefix: 'portal',
      ...modelPreference,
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
    modelPreference,
    binding,
    userId,
    clientId,
    isAnonymous,
  ]);

  const blockedByRestore = Boolean(restoreError);
  const composerDisabled =
    status === 'restoring' || status === 'error' || !chatReady || blockedByRestore;
  const placeholder = resolveComposerPlaceholder({
    status,
    chatReady,
    restoreError,
  });
  // Provide just this page's card. The client downloads the full index on @/+ only.
  const canLoad = open && !composerDisabled && !chatId && seedMessages === null;
  const summary = useDocumentSummary(requestPath, canLoad, apiBase);
  const effectiveSeedMessages = blockedByRestore || !chatReady
    ? []
    : seedMessages ?? summary.messages ?? initialMessages;

  return (
    <DocsChatShell
      portalContainer={portalContainer}
      active={active}
      onOpenChange={onOpenChange}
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
