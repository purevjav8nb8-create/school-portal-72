'use client';

import ChatMessagesPane from './ChatMessagesPane';
import ChatSidebar from './ChatSidebar';
import useChatBoard from './useChatBoard';

interface Props {
  isAdmin?: boolean;
  showUnreadCount?: boolean;
  onConversationViewed?: (ids: string[]) => void;
}

export default function ChatBoard({ isAdmin = false, showUnreadCount = false, onConversationViewed }: Props) {
  const {
    conversations, selectedId, messages, userQuery, searchResults, searching, draft, targetUnits,
    loading, sending, deletingConversation, errorMessage, setUserQuery, setDraft, setTargetUnits,
    setSelectedUser, setSelectedId, setMessages, selectedConversation, send, deleteConversation,
  } = useChatBoard({ onConversationViewed });

  return (
    <section style={{ display: 'grid', gap: 8, minHeight: 360 }}>
      <header>
        <h2 style={{ margin: 0 }}>Чат</h2>
        <p style={{ margin: '5px 0 0', color: '#64748b', fontSize: 13 }}>Хэрэглэгч хайж хувийн чат эхлүүлэх боломжтой.</p>
      </header>
      {errorMessage && <p role="alert" style={{ margin: 0, color: '#b91c1c' }}>{errorMessage}</p>}
      {loading ? <p>Чат ачаалж байна...</p> : (
        <div className="chat-layout" style={{ display: 'grid', gridTemplateColumns: 'minmax(180px, 250px) minmax(0, 1fr)', minHeight: 360, border: '1px solid #e2e8f0', borderRadius: 8, overflow: 'hidden' }}>
          <ChatSidebar
            conversations={conversations}
            selectedId={selectedId}
            showUnreadCount={showUnreadCount}
            userQuery={userQuery}
            searchResults={searchResults}
            searching={searching}
            onSearch={setUserQuery}
            onUserSelect={(user) => {
              setSelectedUser(user);
              setSelectedId(user.conversation_id);
              setMessages([]);
            }}
            onConversationSelect={(id) => {
              setSelectedUser(null);
              setSelectedId(id);
            }}
          />
          <ChatMessagesPane
            conversation={selectedConversation}
            messages={messages}
            isAdmin={isAdmin}
            draft={draft}
            targetUnits={targetUnits}
            sending={sending}
            canDeleteConversation={selectedConversation?.kind === 'private' && conversations.some((conversation) => conversation.conversation_id === selectedId)}
            deletingConversation={deletingConversation}
            onDraftChange={setDraft}
            onTargetUnitsChange={setTargetUnits}
            onSend={(event) => void send(event)}
            onDeleteConversation={() => void deleteConversation()}
          />
        </div>
      )}
    </section>
  );
}
