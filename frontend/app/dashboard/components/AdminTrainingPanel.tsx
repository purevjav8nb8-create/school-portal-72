'use client';

import { useMemo, useState } from 'react';
import FileAttachmentActions from './records/FileAttachmentActions';
import type { AnnouncementAttachment } from './records/attachmentTypes';
import { cloudinaryPdfPreview } from './records/cloudinaryUrls';
import { Teacher } from '../types';
import { formatTeacherName } from '../utils/teacherName';

type Training = {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  trainingType?: string;
  certificateUrl: string;
  imageUrl?: string | null;
  attachments?: AnnouncementAttachment[];
};

interface Props {
  teachers: Teacher[];
  unreadNotificationKeys: ReadonlySet<string>;
  onTrainingViewed: (id: string) => void;
}

export default function AdminTrainingPanel({ teachers, unreadNotificationKeys, onTrainingViewed }: Props) {
  const [selected, setSelected] = useState<{ teacher: Teacher; training: Training } | null>(null);
  const [teacherId, setTeacherId] = useState('');
  const [teacherSearch, setTeacherSearch] = useState('');
  const [teacherPickerOpen, setTeacherPickerOpen] = useState(false);
  const selectedTeacher = teachers.find((teacher) => teacher.auth_id === teacherId);
  const matchingTeachers = useMemo(() => teachers.filter((teacher) =>
    `${teacher.last_name} ${teacher.first_name} ${formatTeacherName(`${teacher.last_name} ${teacher.first_name}`)}`
      .toLocaleLowerCase().includes(teacherSearch.trim().toLocaleLowerCase()),
  ), [teacherSearch, teachers]);
  const filteredTeachers = teacherId ? teachers.filter((teacher) => teacher.auth_id === teacherId) : teachers;
  const rows = filteredTeachers.flatMap((teacher) =>
    (teacher.training_records ?? []).map((training) => ({ teacher, training: training as Training })),
  ).sort((left, right) =>
    right.training.endDate.localeCompare(left.training.endDate)
    || right.training.startDate.localeCompare(left.training.startDate),
  );
  const groupedTypes = rows.reduce<Record<string, number>>((summary, row) => {
    const type = row.training.trainingType || 'Бусад';
    summary[type] = (summary[type] ?? 0) + 1;
    return summary;
  }, {});

  return (
    <section>
      <h2 className="xstyle-0a3bd04ed3">Сургалт</h2>
      <label className="xstyle-f2db712b28">
        <span className="xstyle-52ee7caae2">
          <input
            role="combobox"
            aria-label="Багшаар шүүх"
            aria-expanded={teacherPickerOpen}
            aria-controls="training-teacher-options"
            aria-autocomplete="list"
            value={teacherPickerOpen ? teacherSearch : selectedTeacher ? formatTeacherName(`${selectedTeacher.last_name} ${selectedTeacher.first_name}`) : 'Бүх багш'}
            onFocus={() => { setTeacherSearch(''); setTeacherPickerOpen(true); }}
            onChange={(event) => { setTeacherSearch(event.target.value); setTeacherPickerOpen(true); }}
            onBlur={() => window.setTimeout(() => setTeacherPickerOpen(false), 120)}
            className="xstyle-2ecca5996e"
          />
          {teacherPickerOpen && <div id="training-teacher-options" role="listbox" className="xstyle-1c19ea66e3">
            <button type="button" role="option" aria-selected={!teacherId} onMouseDown={(event) => event.preventDefault()} onClick={() => { setTeacherId(''); setTeacherPickerOpen(false); }} className="xstyle-3bcd806d92">Бүх багш</button>
            {matchingTeachers.filter((teacher): teacher is Teacher & { auth_id: string } => typeof teacher.auth_id === 'string').map((teacher) => <button key={teacher.auth_id} type="button" role="option" aria-selected={teacher.auth_id === teacherId} onMouseDown={(event) => event.preventDefault()} onClick={() => { setTeacherId(teacher.auth_id); setTeacherPickerOpen(false); }} className="xstyle-3bcd806d92">
              {formatTeacherName(`${teacher.last_name} ${teacher.first_name}`)}
            </button>)}
            {matchingTeachers.length === 0 && <span className="xstyle-7be9e985fd">Багш олдсонгүй.</span>}
          </div>}
        </span>
      </label>
      <p className="xstyle-6779e45da2">Нийт бүртгэл: <b>{rows.length}</b> · Сургалтад хамрагдсан багш: <b>{new Set(rows.map((row) => row.teacher.auth_id)).size}</b></p>
      <div className="xstyle-274c4b42d4">{['Үндсэн', 'Төрөлжсөн', 'Сонголтот', 'Ажлын байран дээрх сургалт', 'Бусад'].map((type) => <div key={type} className="xstyle-c721fd6702"><span>{type}</span><b>{groupedTypes[type] ?? 0}</b></div>)}</div>
      {rows.length === 0 ? <p>Сургалтын бүртгэл алга.</p> : (
        <div className="xstyle-b6e2194ac5">
          <table className="xstyle-f58e754a2f">
            <thead><tr>{['Багш', 'Сургалтын нэр', 'Төрөл', 'Хугацаа', 'Файл'].map((item) => <th key={item} className="xstyle-583728b4eb">{item}</th>)}</tr></thead>
            <tbody>{rows.map(({ teacher, training }) => {
              const notificationId = `${teacher.auth_id}:${training.id}`;
              const isUnread = unreadNotificationKeys.has(`Сургалт:${notificationId}`);
              return (
              <tr key={`${teacher.auth_id}-${training.id}`} className="xstyle-1caff18334" style={{ "fontWeight": (isUnread ? 600 : 400) }}>
                <td className="xstyle-583728b4eb">{formatTeacherName(`${teacher.last_name} ${teacher.first_name}`)}</td>
                <td className="xstyle-583728b4eb">
                  <button type="button" onClick={() => {
                    onTrainingViewed(notificationId);
                    setSelected({ teacher, training });
                  }} className="xstyle-fd82f8962e" style={{ "fontWeight": (isUnread ? 700 : 400) }}>{training.name}</button>
                </td>
                <td className="xstyle-583728b4eb">{training.trainingType || 'Бусад'}</td>
                <td className="xstyle-583728b4eb">{training.startDate} – {training.endDate}</td>
                <td className="xstyle-583728b4eb">
                  <FileAttachmentActions
                    attachment={{ name: 'Сертификат', url: training.certificateUrl, file_type: training.certificateUrl.toLowerCase().includes('.pdf') ? 'document' : 'image' }}
                    onViewed={() => onTrainingViewed(notificationId)}
                  />
                  {training.attachments?.map((attachment) => <FileAttachmentActions
                    key={attachment.url}
                    attachment={attachment}
                    onViewed={() => onTrainingViewed(notificationId)}
                  />)}
                </td>
              </tr>
              );
            })}</tbody>
          </table>
        </div>
      )}
      {selected && (
        <div role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setSelected(null)} className="xstyle-c2118e9ef5">
          <section role="dialog" aria-modal="true" className="xstyle-8de5026a15">
            <header className="xstyle-a3acec9aae">
              <h3 className="xstyle-7c9528ae61">{selected.training.name}</h3>
              <button type="button" onClick={() => setSelected(null)} className="xstyle-189bbcede8">Хаах</button>
            </header>
            <p className="xstyle-73e7428ec3">{formatTeacherName(`${selected.teacher.last_name} ${selected.teacher.first_name}`)} · {selected.training.trainingType || 'Бусад'} · {selected.training.startDate} – {selected.training.endDate}</p>
            <div className="xstyle-6c0e757d0a">
              <div className="xstyle-8c81274d17">
                <strong>Сертификат</strong>
                <div className="xstyle-9a5de44a45">
                  <img src={cloudinaryPdfPreview(selected.training.certificateUrl)} alt="Сертификат" className="xstyle-14890a4c01" />
                </div>
                <FileAttachmentActions
                  attachment={{ name: 'Сертификат', url: selected.training.certificateUrl, file_type: selected.training.certificateUrl.toLowerCase().includes('.pdf') ? 'document' : 'image' }}
                  onViewed={() => onTrainingViewed(`${selected.teacher.auth_id}:${selected.training.id}`)}
                />
              </div>
              {selected.training.imageUrl && (
                <div className="xstyle-8c81274d17">
                  <strong>Сургалтын зураг</strong>
                  <div className="xstyle-9a5de44a45">
                    <img src={selected.training.imageUrl} alt="Сургалтын зураг" className="xstyle-14890a4c01" />
                  </div>
                  <FileAttachmentActions
                    attachment={{ name: 'Сургалтын зураг', url: selected.training.imageUrl, file_type: 'image' }}
                    onViewed={() => onTrainingViewed(`${selected.teacher.auth_id}:${selected.training.id}`)}
                  />
                </div>
              )}
              {selected.training.attachments?.map((attachment) => <div key={attachment.url} className="xstyle-8c81274d17">
                <strong>{attachment.name}</strong>
                <FileAttachmentActions
                  attachment={attachment}
                  onViewed={() => onTrainingViewed(`${selected.teacher.auth_id}:${selected.training.id}`)}
                />
              </div>)}
            </div>
          </section>
        </div>
      )}
    </section>
  );
}

const linkButton = { border: 0, background: 'transparent', color: 'var(--school-primary)', textDecoration: 'underline', cursor: 'pointer', padding: 0, fontWeight: 700 };
