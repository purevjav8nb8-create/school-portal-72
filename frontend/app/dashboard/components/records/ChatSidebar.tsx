'use client';

import { formatTeacherName } from '../../utils/teacherName';
import { ChatConversation, ChatUser } from './chatTypes';
import ChatGroupComposer from './ChatGroupComposer';
import type useChatGroupComposer from './useChatGroupComposer';

interface Props {
  conversations: ChatConversation[];
  selectedId: string;
  showUnreadCount: boolean;
  userQuery: string;
  searchResults: ChatUser[];
  searching: boolean;
  groupComposer: ReturnType<typeof useChatGroupComposer>;
  onSearch: (query: string) => void;
  onUserSelect: (user: ChatUser) => void;
  onConversationSelect: (id: string) => void;
}

export default function ChatSidebar({
  conversations,
  selectedId,
  showUnreadCount,
  userQuery,
  searchResults,
  searching,
  groupComposer,
  onSearch,
  onUserSelect,
  onConversationSelect,
}: Props) {
  return (
    <nav aria-label="Чатын жагсаалт" className="xstyle-a0803a9711">
      <div className="xstyle-5e3c3327b0">
        <label htmlFor="chat-user-search" className="xstyle-c024d054cf">Хэрэглэгч хайх</label>
        <input
          id="chat-user-search"
          type="search"
          value={userQuery}
          onChange={(event) => onSearch(event.target.value)}
          placeholder="Нэр, имэйл эсвэл нэгж..."
          className="xstyle-987d49562e"
        />
        {searching && <small role="status" className="xstyle-9115531ad0">Хайж байна...</small>}
        {!searching && userQuery.trim().length >= 2 && searchResults.length === 0 && <small className="xstyle-9115531ad0">Хэрэглэгч олдсонгүй.</small>}
        <ChatGroupComposer composer={groupComposer} searchResults={searchResults} />
        {searchResults.map((item) => (
          <button
            type="button"
            key={item.user_id}
            onClick={() => onUserSelect(item)}
            className="xstyle-6e163d49f5"
          >
            <strong className="xstyle-2c1edf96ec">{formatTeacherName(item.name)}</strong>
            <small className="xstyle-9115531ad0">{[item.role, item.unit, item.email].filter(Boolean).join(' · ')}</small>
          </button>
        ))}
      </div>
      {conversations.map((conversation) => (
        <button
          type="button"
          key={conversation.conversation_id}
          onClick={() => onConversationSelect(conversation.conversation_id)}
          className="xstyle-324378c539" style={{ "background": (selectedId === conversation.conversation_id ? 'var(--school-primary-light)' : 'transparent') }}
        >
          <span className="xstyle-560daaad9a" style={{ "fontWeight": (showUnreadCount && conversation.unread_count > 0 ? 700 : 400) }}>
            <span>{conversation.kind === 'private' ? formatTeacherName(conversation.title) : conversation.title}</span>
            {showUnreadCount && !!conversation.unread_count && <span className="xstyle-90514cb3aa">{conversation.unread_count}</span>}
          </span>
          {conversation.unit && <small className="xstyle-9115531ad0">{conversation.unit}</small>}
          <small className="xstyle-d22d29957a">{conversation.last_message || 'Шинэ чат эхлүүлэх'}</small>
        </button>
      ))}
      {conversations.length === 0 && <p className="xstyle-fa2ecbaaeb">Чат алга.</p>}
    </nav>
  );
}
