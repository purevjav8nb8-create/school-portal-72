'use client';

import { useEffect, useState } from 'react';
import ActivityFeed, { ActivityFeedItem } from './ActivityFeed';
import { adminReviewRequest } from './adminReviewApi';

type Activity = {
  id: string;
  category: string;
  title: string;
  date: string;
  submittedAt?: string;
  note: string;
  attachments?: { name: string; url: string; file_type: 'image' | 'document' }[];
  images?: string[];
};

type TeacherRecord = {
  user_id: string;
  teacher: { name: string; email: string; unit: string };
  activities: Activity[];
};

export default function AdminActivityPanel({
  unreadNotificationKeys,
  onActivityViewed,
}: {
  unreadNotificationKeys: ReadonlySet<string>;
  onActivityViewed: (id: string) => void;
}) {
  const [records, setRecords] = useState<TeacherRecord[]>([]);
  const [errorMessage, setErrorMessage] = useState('');
  const [loading, setLoading] = useState(true);

  const loadRecords = async () => {
    setLoading(true);
    try {
      const result = await adminReviewRequest<TeacherRecord[]>('/api/teachers/review?view=activities');
      setRecords(Array.isArray(result) ? result : []);
      setErrorMessage('');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Оролцооны мэдээлэл уншигдсангүй.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void loadRecords(); }, []);

  const activities: ActivityFeedItem[] = records.flatMap((record) => record.activities.map((activity) => ({
    ...activity,
    id: `${record.user_id}:${activity.id}`,
    author: record.teacher.name || record.teacher.email,
  }))).sort((left, right) => (right.submittedAt ?? right.date).localeCompare(left.submittedAt ?? left.date));

  return (
    <section className="xstyle-564c62e75b">
      <h2 className="xstyle-7c9528ae61">Оролцоо</h2>
      {errorMessage && <p role="alert" className="xstyle-e1799de988">{errorMessage}</p>}
      {loading
        ? <p>Оролцооны мэдээлэл ачаалж байна...</p>
        : activities.length === 0
          ? <p>Одоогоор оролцооны мэдээлэл алга.</p>
          : <ActivityFeed
            activities={activities}
            unreadNotificationKeys={unreadNotificationKeys}
            onActivityViewed={onActivityViewed}
          />}
    </section>
  );
}
