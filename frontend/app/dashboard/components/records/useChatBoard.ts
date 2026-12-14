'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { ChatConversation, ChatMessage, ChatUser } from './chatTypes';
import { chatRequest } from './chatApi';
import useChatGroupComposer from './useChatGroupComposer';
import { DASHBOARD_DATA_CHANGED_EVENT } from '../../../../lib/dashboardDataCache';
import type { AnnouncementAttachment } from './attachmentTypes';

interface Options {
  onConversationViewed?: (ids: string[]) => void;
}

export default function useChatBoard({ onConversationViewed }: Options) {
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [userQuery, setUserQuery] = useState('');
  const [searchResults, setSearchResults] = useState<ChatUser[]>([]);
  const [selectedUser, setSelectedUser] = useState<ChatUser | null>(null);
  const [searching, setSearching] = useState(false);
  const [draft, setDraft] = useState('');
  const [attachments, setAttachments] = useState<AnnouncementAttachment[]>([]);
  const [attachmentUploadResetKey, setAttachmentUploadResetKey] = useState(0);
  const [targetUnits, setTargetUnits] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [deletingConversation, setDeletingConversation] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const clearAttachments = useCallback(() => {
    setAttachments([]);
    setAttachmentUploadResetKey((current) => current + 1);
  }, []);

  useEffect(() => {
    clearAttachments();
  }, [clearAttachments, selectedId]);

  const loadConversations = useCallback(async () => {
    const result = await chatRequest<ChatConversation[]>('/api/teachers/chat/conversations');
    setConversations((current) => JSON.stringify(current) === JSON.stringify(result) ? current : result);
    return result;
  }, []);
  const groupComposer = useChatGroupComposer(async (conversation) => {
    await loadConversations();
    setSelectedId(conversation.conversation_id);
    setSelectedUser(null);
    setMessages([]);
  });

  useEffect(() => {
    const query = userQuery.trim();
    if (query.length < 2) {
      setSearchResults([]);
      setSearching(false);
      return;
    }

    let active = true;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const result = await chatRequest<ChatUser[]>(`/api/teachers/chat/users?q=${encodeURIComponent(query)}`);
        if (active) {
          setSearchResults(result);
          setErrorMessage('');
        }
      } catch (error) {
        if (active) setErrorMessage(error instanceof Error ? error.message : 'Хэрэглэгч хайх боломжгүй байна.');
      } finally {
        if (active) setSearching(false);
      }
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [userQuery]);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        await loadConversations();
        if (active) setErrorMessage('');
      } catch (error) {
        if (active) setErrorMessage(error instanceof Error ? error.message : 'Чатын жагсаалт уншигдсангүй.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void refresh();
    window.addEventListener(DASHBOARD_DATA_CHANGED_EVENT, refresh);
    return () => {
      active = false;
      window.removeEventListener(DASHBOARD_DATA_CHANGED_EVENT, refresh);
    };
  }, [loadConversations]);

  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    let loadingMessages = false;
    const refreshMessages = async () => {
      if (loadingMessages) return;
      loadingMessages = true;
      try {
        const result = await chatRequest<ChatMessage[]>(`/api/teachers/chat/messages?conversation_id=${encodeURIComponent(selectedId)}`);
        if (!active) return;
        setMessages((current) => JSON.stringify(current) === JSON.stringify(result) ? current : result);
        setErrorMessage('');
        await chatRequest<{ read: number }>('/api/teachers/chat/read', {
          method: 'POST',
          body: JSON.stringify({ conversation_id: selectedId }),
        });
        const selectedConversation = conversations.find((conversation) => conversation.conversation_id === selectedId);
        if (selectedConversation && selectedConversation.unread_count > 0) {
          onConversationViewed?.(selectedConversation.unread_message_ids ?? []);
          setConversations((current) => current.map((conversation) =>
            conversation.conversation_id === selectedId
              ? { ...conversation, unread_count: 0, unread_message_ids: [] }
              : conversation,
          ));
        }
      } catch (error) {
        if (active) setErrorMessage(error instanceof Error ? error.message : 'Чатын мессеж уншигдсангүй.');
      } finally {
        loadingMessages = false;
      }
    };
    void refreshMessages();
    window.addEventListener(DASHBOARD_DATA_CHANGED_EVENT, refreshMessages);
    return () => {
      active = false;
      window.removeEventListener(DASHBOARD_DATA_CHANGED_EVENT, refreshMessages);
    };
  }, [conversations, loadConversations, onConversationViewed, selectedId]);

  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedId) return;
    if (!draft.trim()) {
      setErrorMessage('Мессеж бичнэ үү.');
      return;
    }
    if (selectedId === 'broadcast' && targetUnits.length === 0) {
      setErrorMessage('“Бүгд” эсвэл дор хаяж нэг нэгж сонгоно уу.');
      return;
    }
    setSending(true);
    setErrorMessage('');
    try {
      await chatRequest<{ message: ChatMessage }>('/api/teachers/chat/messages', {
        method: 'POST',
        body: JSON.stringify({
          conversation_id: selectedId,
          body: draft,
          target_units: selectedId === 'broadcast' ? targetUnits : [],
          attachments,
        }),
      });
      setDraft('');
      clearAttachments();
      setSelectedUser(null);
      if (selectedId === 'broadcast') setTargetUnits([]);
      await loadConversations();
      setMessages(await chatRequest<ChatMessage[]>(
        `/api/teachers/chat/messages?conversation_id=${encodeURIComponent(selectedId)}`,
      ));
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Мессеж илгээгдсэнгүй.');
    } finally {
      setSending(false);
    }
  };

  const selectedConversation = conversations.find((item) => item.conversation_id === selectedId)
    ?? (selectedUser?.conversation_id === selectedId ? {
      conversation_id: selectedUser.conversation_id,
      kind: 'private' as const,
      title: selectedUser.name,
      teacher_id: selectedUser.user_id,
      unit: selectedUser.unit,
      last_message: '',
      latest_at: '',
      unread_count: 0,
    } : undefined);

  const deleteConversation = async () => {
    if (selectedConversation?.kind !== 'private' || !selectedId) return;
    if (!window.confirm('Энэ хувийн чатын бүх мессежийг хоёр талын түүхээс бүрмөсөн устгах уу?')) return;
    setDeletingConversation(true);
    setErrorMessage('');
    try {
      await chatRequest<{ deleted: boolean }>(
        `/api/teachers/chat/conversations?conversation_id=${encodeURIComponent(selectedId)}`,
        { method: 'DELETE' },
      );
      setConversations((current) => current.filter((conversation) => conversation.conversation_id !== selectedId));
      setSelectedId('');
      setSelectedUser(null);
      setMessages([]);
      await loadConversations();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Хувийн чатыг устгаж чадсангүй.');
    } finally {
      setDeletingConversation(false);
    }
  };

  return {
    conversations, selectedId, messages, userQuery, searchResults, searching, draft, attachments, attachmentUploadResetKey, targetUnits,
    loading, sending, deletingConversation, errorMessage, setUserQuery, setDraft, setTargetUnits,
    setAttachments, setSelectedUser, setSelectedId, setMessages, selectedConversation, send, deleteConversation,
    groupComposer,
  };
}
