'use client';

import ChatMessagesPane from './ChatMessagesPane';
import ChatSidebar from './ChatSidebar';
import useChatBoard from './useChatBoard';

interface Props {
  canSendBroadcast?: boolean;
  allowedUnits?: string[];
  showUnreadCount?: boolean;
  onConversationViewed?: (ids: string[]) => void;
}

export default function ChatBoard({ canSendBroadcast = false, allowedUnits, showUnreadCount = false, onConversationViewed }: Props) {
  const {
    conversations, selectedId, messages, userQuery, searchResults, searching, draft, attachments, attachmentUploadResetKey, targetUnits, groupComposer,
    loading, sending, deletingConversation, errorMessage, setUserQuery, setDraft, setTargetUnits,
    setAttachments, setSelectedUser, setSelectedId, setMessages, selectedConversation, send, deleteConversation,
  } = useChatBoard({ onConversationViewed });

  return (
    <section className="xstyle-b7edeff99d">
      <header>
        <h2 className="xstyle-7c9528ae61">Чат</h2>
        <p className="xstyle-2f74daf88b">Хэрэглэгч хайж хувийн чат эхлүүлэх боломжтой.</p>
      </header>
      {errorMessage && <p role="alert" className="xstyle-c38bf8b3de">{errorMessage}</p>}
      {loading ? <p>Чат ачаалж байна...</p> : (
        <div className={["chat-layout", "xstyle-ac703c8be4"].filter(Boolean).join(' ')} >
          <ChatSidebar
            conversations={conversations}
            selectedId={selectedId}
            showUnreadCount={showUnreadCount}
            userQuery={userQuery}
            searchResults={searchResults}
            searching={searching}
            groupComposer={groupComposer}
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
            canSendBroadcast={canSendBroadcast}
            draft={draft}
            attachments={attachments}
            attachmentUploadResetKey={attachmentUploadResetKey}
            targetUnits={targetUnits}
            allowedUnits={allowedUnits}
            sending={sending}
            canDeleteConversation={selectedConversation?.kind === 'private' && conversations.some((conversation) => conversation.conversation_id === selectedId)}
            deletingConversation={deletingConversation}
            onDraftChange={setDraft}
            onAttachmentsChange={setAttachments}
            onTargetUnitsChange={setTargetUnits}
            onSend={(event) => void send(event)}
            onDeleteConversation={() => void deleteConversation()}
          />
        </div>
      )}
    </section>
  );
}
