'use client';

import { useState } from 'react';
import { chatRequest } from './chatApi';
import { ChatConversation, ChatUser } from './chatTypes';

export default function useChatGroupComposer(onCreated: (conversation: ChatConversation) => Promise<void>) {
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [members, setMembers] = useState<ChatUser[]>([]);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const toggleMember = (user: ChatUser) => {
    setMembers((current) => current.some((item) => item.user_id === user.user_id)
      ? current.filter((item) => item.user_id !== user.user_id)
      : [...current, user]);
  };

  const reset = () => {
    setCreating(false);
    setTitle('');
    setMembers([]);
    setErrorMessage('');
  };

  const create = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (members.length < 2) {
      setErrorMessage('Өөрөөсөө гадна дор хаяж 2 хүн сонгоно уу.');
      return;
    }
    setSaving(true);
    setErrorMessage('');
    try {
      const result = await chatRequest<{ conversation: ChatConversation }>('/api/teachers/chat/groups', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          participant_ids: members.map((member) => member.user_id),
        }),
      });
      await onCreated(result.conversation);
      reset();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Групп чат үүссэнгүй.');
    } finally {
      setSaving(false);
    }
  };

  return {
    creating,
    title,
    members,
    saving,
    errorMessage,
    start: () => { setCreating(true); setErrorMessage(''); },
    cancel: reset,
    setTitle,
    toggleMember,
    removeMember: (userId: string) => setMembers((current) => current.filter((item) => item.user_id !== userId)),
    create,
  };
}
