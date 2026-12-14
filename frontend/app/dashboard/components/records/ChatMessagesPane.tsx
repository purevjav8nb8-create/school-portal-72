'use client';

import { Dispatch, FormEvent, SetStateAction } from 'react';
import { X } from 'lucide-react';
import UnitTargetSelector from './UnitTargetSelector';
import { formatTeacherName } from '../../utils/teacherName';
import { ChatConversation, ChatMessage } from './chatTypes';
import AnnouncementAttachments from './AnnouncementAttachments';
import FileAttachmentActions from './FileAttachmentActions';
import type { AnnouncementAttachment } from './attachmentTypes';

interface Props {
  conversation?: ChatConversation;
  messages: ChatMessage[];
  canSendBroadcast: boolean;
  draft: string;
  attachments: AnnouncementAttachment[];
  attachmentUploadResetKey: number;
  targetUnits: string[];
  allowedUnits?: string[];
  sending: boolean;
  canDeleteConversation: boolean;
  deletingConversation: boolean;
  onDraftChange: (draft: string) => void;
  onAttachmentsChange: Dispatch<SetStateAction<AnnouncementAttachment[]>>;
  onTargetUnitsChange: Dispatch<SetStateAction<string[]>>;
  onSend: (event: FormEvent<HTMLFormElement>) => void;
  onDeleteConversation: () => void;
}

export default function ChatMessagesPane({
  conversation,
  messages,
  canSendBroadcast,
  draft,
  attachments,
  attachmentUploadResetKey,
  targetUnits,
  allowedUnits,
  sending,
  canDeleteConversation,
  deletingConversation,
  onDraftChange,
  onAttachmentsChange,
  onTargetUnitsChange,
  onSend,
  onDeleteConversation,
}: Props) {
  return (
    <div className="xstyle-e5f6ddfb12">
      <header className="xstyle-86e2e66478">
        <div>
          <strong>{conversation ? conversation.kind === 'private' ? formatTeacherName(conversation.title) : conversation.title : 'Чат сонгоно уу'}</strong>
          {conversation?.kind === 'private' && conversation.unit && <small className="xstyle-40a5c915df">{conversation.unit}</small>}
          {conversation?.kind === 'broadcast' && <small className="xstyle-cc7f4ad0e2">Хүлээн авах нэгж сонгож нийтэд эсвэл сонгосон багш нарт илгээнэ.</small>}
        </div>
        {canDeleteConversation && <button
          type="button"
          disabled={deletingConversation}
          aria-label="Хувийн чатыг устгах"
          title="Хувийн чатыг устгах"
          onClick={onDeleteConversation}
          className="xstyle-f363c9efc5" style={{ "cursor": (deletingConversation ? 'wait' : 'pointer') }}
        >
          <X size={18} />
        </button>}
      </header>
      <div aria-live="polite" className="xstyle-9a68e4b21e">
        {messages.map((message) => (
          <article key={message.id} className="xstyle-817c3aac2f" style={{ "alignSelf": (message.is_mine ? 'flex-end' : 'flex-start'), "background": (message.is_mine ? 'var(--school-primary-light)' : '#f1f5f9') }}>
            <small className="xstyle-75d6e6cea0">{formatTeacherName(message.sender_name)} · {new Date(message.created_at).toLocaleString()}</small>
            <span className="xstyle-17f2a48e5a">{message.body}</span>
            {message.attachments?.map((attachment) => <FileAttachmentActions key={attachment.url} attachment={attachment} />)}
          </article>
        ))}
        {messages.length === 0 && <p className="xstyle-4f605294b0">Мессеж байхгүй байна.</p>}
      </div>
      {!conversation ? <p className="xstyle-9a48c592eb">Чат нээгээгүй байна. Жагсаалтаас унших чатаа сонгоно уу.</p> : conversation.kind !== 'broadcast' || canSendBroadcast ? (
        <form onSubmit={onSend} className="xstyle-2619c7ce0a">
          {conversation.kind === 'broadcast' && <UnitTargetSelector
            selectedUnits={targetUnits}
            setSelectedUnits={onTargetUnitsChange}
            label="Хүлээн авах нэгж"
            allowedUnits={allowedUnits}
            compact
          />}
          <AnnouncementAttachments
            attachments={attachments}
            onChange={onAttachmentsChange}
            resetKey={attachmentUploadResetKey}
          />
          <label className="xstyle-52939dd7b9">Мессеж
            <textarea required maxLength={5000} rows={2} value={draft} onChange={(event) => onDraftChange(event.target.value)} placeholder="Мессеж бичих..." className="xstyle-6e8431a56b" />
          </label>
          <button type="submit" disabled={sending} className="xstyle-2c0929abc3" style={{ "background": (sending ? '#94a3b8' : 'var(--school-primary)'), "cursor": (sending ? 'wait' : 'pointer') }}>
            {sending ? 'Илгээж байна...' : 'Илгээх'}
          </button>
        </form>
      ) : <p className="xstyle-9a48c592eb">Энэ нь админаас ирсэн нийтэд хүргэх мессеж. Хариулах бол хувийн чатыг сонгоно уу.</p>}
    </div>
  );
}
