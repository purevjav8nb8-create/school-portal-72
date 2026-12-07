'use client';

import type useChatGroupComposer from './useChatGroupComposer';
import type { ChatUser } from './chatTypes';
import { formatTeacherName } from '../../utils/teacherName';

type Composer = ReturnType<typeof useChatGroupComposer>;

export default function ChatGroupComposer({
  composer,
  searchResults,
}: {
  composer: Composer;
  searchResults: ChatUser[];
}) {
  if (!composer.creating) {
    return <button type="button" onClick={composer.start} className="xstyle-6e163d49f5">
      + Групп чат үүсгэх
    </button>;
  }

  const memberIds = new Set(composer.members.map((member) => member.user_id));
  return <form onSubmit={composer.create} className="xstyle-5e3c3327b0">
    <label htmlFor="chat-group-title" className="xstyle-c024d054cf">Групп чатын нэр</label>
    <input
      id="chat-group-title"
      required
      maxLength={80}
      value={composer.title}
      onChange={(event) => composer.setTitle(event.target.value)}
      placeholder="Баг/ажлын групп"
      className="xstyle-987d49562e"
    />
    <p className="xstyle-9115531ad0">Хайсан хэрэглэгч дээр дарж группт нэмнэ. Өөрөөсөө гадна 2-оос доошгүй хүн сонгоно.</p>
    {searchResults.filter((item) => !memberIds.has(item.user_id)).map((item) => (
      <button key={item.user_id} type="button" onClick={() => composer.toggleMember(item)} className="xstyle-6e163d49f5">
        + {formatTeacherName(item.name)} · {item.unit}
      </button>
    ))}
    {composer.members.map((member) => (
      <button key={member.user_id} type="button" onClick={() => composer.removeMember(member.user_id)} className="xstyle-324378c539">
        ✓ {formatTeacherName(member.name)} · Хасах
      </button>
    ))}
    {composer.errorMessage && <p role="alert" className="xstyle-e1799de988">{composer.errorMessage}</p>}
    <div className="xstyle-033ca93939">
      <button type="submit" disabled={composer.saving} className="xstyle-2c0929abc3">
        {composer.saving ? 'Үүсгэж байна...' : 'Групп үүсгэх'}
      </button>
      <button type="button" disabled={composer.saving} onClick={composer.cancel} className="xstyle-189bbcede8">Болих</button>
    </div>
  </form>;
}
