'use client';

import { Teacher } from '../types';
import { gradesForUnit, romanGrade } from './records/ClassFields';

type TeachingClass = NonNullable<Teacher['teaching_classes']>[number];

export default function TeachingClassDialog({
  unit,
  selectedClass,
  dialog,
  draft,
  onDraftChange,
  onDialogChange,
  onSave,
  onDelete,
}: {
  unit: string;
  selectedClass: TeachingClass;
  dialog: 'actions' | 'edit' | 'delete';
  draft: TeachingClass;
  onDraftChange: (value: TeachingClass) => void;
  onDialogChange: (value: 'actions' | 'edit' | 'delete' | null) => void;
  onSave: () => void;
  onDelete: () => void;
}) {
  const grades = gradesForUnit(unit);
  return (
    <div role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onDialogChange(null)} className="xstyle-902c777838">
      <section role="dialog" aria-modal="true" className="xstyle-d66426606f">
        {dialog === 'actions' && <>
          <h3 className="xstyle-9a713d0c35">{selectedClass.grade}-р анги {selectedClass.section}</h3>
          <div className="xstyle-cfa3b940ba">
            <button type="button" onClick={() => { onDraftChange(selectedClass); onDialogChange('edit'); }} className={["xstyle-442ebfde58", "xstyle-c667717a26"].filter(Boolean).join(' ')} >Засах</button>
            <button type="button" onClick={() => onDialogChange('delete')} className={["xstyle-442ebfde58", "xstyle-2580b9ea3b"].filter(Boolean).join(' ')} >Устгах</button>
            <button type="button" onClick={() => onDialogChange(null)} className={["xstyle-442ebfde58", "xstyle-f9798fe4f0"].filter(Boolean).join(' ')} >Буцах</button>
          </div>
        </>}
        {dialog === 'edit' && <>
          <h3 className="xstyle-33eb001343">Анги засах</h3>
          <label>Анги<select value={draft.grade} onChange={(event) => onDraftChange({ ...draft, grade: Number(event.target.value) })} className="xstyle-6063f96872">{grades.map((grade) => <option key={grade} value={grade}>{romanGrade(grade)} анги</option>)}</select></label>
          <label>Бүлэг<select value={draft.section} onChange={(event) => onDraftChange({ ...draft, section: event.target.value })} className="xstyle-6063f96872">{['А', 'Б', 'В', 'Г', 'Д', 'Е', 'Ё', 'Ж', 'З', 'С'].map((section) => <option key={section}>{section}</option>)}</select></label>
          <label>7 хоногийн цаг<input type="number" min={1} value={draft.weekly_hours} onChange={(event) => onDraftChange({ ...draft, weekly_hours: Math.max(1, Number(event.target.value)) })} className="xstyle-6063f96872" /></label>
          <div className="xstyle-abf57fc9f1">
            <button type="button" onClick={onSave} className={["xstyle-442ebfde58", "xstyle-1d0ca8ae76"].filter(Boolean).join(' ')} >Хадгалах</button>
            <button type="button" onClick={() => onDialogChange('actions')} className={["xstyle-442ebfde58", "xstyle-f9798fe4f0"].filter(Boolean).join(' ')} >Буцах</button>
          </div>
        </>}
        {dialog === 'delete' && <>
          <h3 className="xstyle-7dfb540af2">Анги устгах уу?</h3>
          <p className="xstyle-597836fa66">{selectedClass.grade}-р анги {selectedClass.section} ангийг устгах гэж байна.</p>
          <div className="xstyle-cfa3b940ba">
            <button type="button" onClick={onDelete} className={["xstyle-442ebfde58", "xstyle-2580b9ea3b"].filter(Boolean).join(' ')} >Устгах</button>
            <button type="button" onClick={() => onDialogChange('actions')} className={["xstyle-442ebfde58", "xstyle-f9798fe4f0"].filter(Boolean).join(' ')} >Буцах</button>
          </div>
        </>}
      </section>
    </div>
  );
}
