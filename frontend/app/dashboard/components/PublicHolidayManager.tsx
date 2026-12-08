'use client';

import { FormEvent, useEffect, useState } from 'react';
import styles from '../../styles/TeacherDetailModal.module.css';
import { listPublicHolidays, PublicHoliday, removePublicHoliday, savePublicHoliday, savePublicHolidays } from './publicHolidaysApi';
import { parsePublicHolidayText } from './publicHolidayImport';
import PublicHolidayList from './PublicHolidayList';
import { DASHBOARD_DATA_CHANGED_EVENT } from '../../../lib/dashboardDataCache';

interface Props {
  initialYear: number;
  onChanged?: () => void;
}

export default function PublicHolidayManager({ initialYear, onChanged }: Props) {
  const [open, setOpen] = useState(false);
  const [yearText, setYearText] = useState(String(initialYear));
  const [holidayDate, setHolidayDate] = useState(`${initialYear}-01-01`);
  const [name, setName] = useState('Бүх нийтийн амралт');
  const [bulkText, setBulkText] = useState('');
  const [holidays, setHolidays] = useState<PublicHoliday[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingDate, setDeletingDate] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const year = Number(yearText);
  const validYear = /^\d{4}$/.test(yearText) && Number.isInteger(year) && year >= 1900 && year <= 2200;

  useEffect(() => {
    setYearText(String(initialYear));
    setHolidayDate(`${initialYear}-01-01`);
  }, [initialYear]);

  useEffect(() => {
    if (!open || !validYear) {
      setHolidays([]);
      setLoading(false);
      return;
    }
    let active = true;
    setErrorMessage('');
    const refresh = () => {
      if (!active || document.visibilityState !== 'visible') return;
      setLoading(true);
      void listPublicHolidays(year)
        .then((result) => {
          if (active) setHolidays(result);
        })
        .catch((error: unknown) => {
          if (active) setErrorMessage(error instanceof Error ? error.message : 'Амралтын өдрүүд уншигдсангүй.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };
    refresh();
    window.addEventListener(DASHBOARD_DATA_CHANGED_EVENT, refresh);
    return () => {
      active = false;
      window.removeEventListener(DASHBOARD_DATA_CHANGED_EVENT, refresh);
    };
  }, [open, validYear, year]);

  const addHoliday = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!validYear || !holidayDate.startsWith(`${year}-`)) {
      setErrorMessage('Огноо сонгосон онтой таарах ёстой.');
      return;
    }
    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      const saved = await savePublicHoliday(year, { holiday_date: holidayDate, name });
      setHolidays((current) => [...current.filter((item) => item.date !== saved.date), saved].sort((a, b) => a.date.localeCompare(b.date)));
      setName('Бүх нийтийн амралт');
      setSuccessMessage('Амралтын өдөр хадгалагдлаа.');
      onChanged?.();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Амралтын өдрийг хадгалж чадсангүй.');
    } finally {
      setSaving(false);
    }
  };

  const importHolidays = async () => {
    if (!validYear) {
      setErrorMessage('Оны утга буруу байна.');
      return;
    }
    let imported: ReturnType<typeof parsePublicHolidayText>;
    try {
      imported = parsePublicHolidayText(year, bulkText);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Жагсаалтыг уншиж чадсангүй.');
      setSuccessMessage('');
      return;
    }

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      const saved = await savePublicHolidays(year, imported);
      setHolidays((current) => {
        const byDate = new Map(current.map((holiday) => [holiday.date, holiday]));
        saved.forEach((holiday) => byDate.set(holiday.date, holiday));
        return [...byDate.values()].sort((first, second) => first.date.localeCompare(second.date));
      });
      setBulkText('');
      setSuccessMessage(`${saved.length} амралтын өдөр хадгалагдлаа.`);
      onChanged?.();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Жагсаалтыг хадгалж чадсангүй.');
    } finally {
      setSaving(false);
    }
  };

  const deleteHoliday = async (holiday: PublicHoliday) => {
    setDeletingDate(holiday.date);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      await removePublicHoliday(year, holiday.date);
      setHolidays((current) => current.filter((item) => item.date !== holiday.date));
      onChanged?.();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Амралтын өдрийг устгаж чадсангүй.');
    } finally {
      setDeletingDate('');
    }
  };

  return (
    <div>
      <button type="button" className={styles.secondaryButton} onClick={() => setOpen((current) => !current)}>
        {open ? 'Тохиргоо хаах' : 'Амралтын өдөр оруулах'}
      </button>
      {open && <section aria-label="Бүх нийтийн амралтын өдөр тохируулах" className="xstyle-b1fb157500">
        <h4 className="xstyle-f3d08fb734">{validYear ? `${year} оны бүх нийтийн амралтын өдрүүд` : 'Он сонгоно уу'}</h4>
        <label className={[styles.field, "xstyle-aae1d9a5ae"].filter(Boolean).join(' ')} >
          Жил
          <input
            className={styles.input}
            type="number"
            min={1900}
            max={2200}
            step={1}
            value={yearText}
            onChange={(event) => {
              const nextYear = event.target.value;
              setYearText(nextYear);
              if (/^\d{4}$/.test(nextYear)) setHolidayDate(`${nextYear}-01-01`);
            }}
          />
        </label>
        <label className={[styles.field, "xstyle-6b6b924be1"].filter(Boolean).join(' ')} >
          Жилийн амралтын өдрүүдийг жагсаалтаар оруулах
          <textarea
            className={[styles.input, "xstyle-0b03fa47ae"].filter(Boolean).join(' ')}
            rows={7}
            value={bulkText}
            onChange={(event) => setBulkText(event.target.value)}
            placeholder={'1-р сарын 1 - Пүрэв гараг\n7-р сарын 10-15 /Үндэсний их баяр наадам/ - Баасан, Бямба, Ням, Даваа, Мягмар, Лхагва гараг'}

          />
          <small className="xstyle-2d0173aa75">Мөр бүрийг жишээний хэлбэрээр оруулна. Жилийг дээрх талбараас авна; `/.../` доторх нэрийг амралтын өдөрт хадгална.</small>
        </label>
        <button type="button" className={styles.primaryButton} disabled={!validYear || saving || loading || !bulkText.trim()} onClick={() => void importHolidays()}>
          {saving ? 'Хадгалж байна...' : 'Жагсаалтыг хадгалах'}
        </button>
        <form onSubmit={(event) => void addHoliday(event)} className="xstyle-007ee1a675">
          <label className={styles.field}>
            Огноо
            <input
              className={styles.input}
              required
              type="date"
              min={validYear ? `${year}-01-01` : undefined}
              max={validYear ? `${year}-12-31` : undefined}
              value={holidayDate}
              onChange={(event) => setHolidayDate(event.target.value)}
            />
          </label>
          <label className={styles.field}>
            Нэр
            <input className={styles.input} required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <button type="submit" className={styles.primaryButton} disabled={!validYear || saving || loading}>
            {saving ? 'Хадгалж байна...' : 'Өдөр нэмэх'}
          </button>
        </form>
        {errorMessage && <p role="alert" className={[styles.error, "xstyle-8bb152de9c"].filter(Boolean).join(' ')} >{errorMessage}</p>}
        {successMessage && <p role="status" className="xstyle-d39b1c766b">{successMessage}</p>}
        <PublicHolidayList
          loading={loading}
          validYear={validYear}
          holidays={holidays}
          deletingDate={deletingDate}
          onDelete={(holiday) => void deleteHoliday(holiday)}
        />
      </section>}
    </div>
  );
}
