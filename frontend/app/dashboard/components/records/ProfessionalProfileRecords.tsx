import RecordFeedCard from './RecordFeedCard';

export type Award = {
  id: string;
  name: string;
  certificate_number: string;
  certificate_url: string;
  organization: string;
  status?: string;
  application_url?: string;
  meeting_minutes_url?: string;
  reference_url?: string;
  justification?: string;
  awarded_date?: string;
};

export type Degree = {
  id: string;
  name: string;
  certificate_number: string;
  certificate_url: string;
  status: string;
  issued_date?: string;
};

interface Props {
  mode: 'award' | 'degree';
  awards: Award[];
  degrees: Degree[];
}

export default function ProfessionalProfileRecords({ mode, awards, degrees }: Props) {
  return (
    <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
      {mode === 'award' ? awards.map((item) => (
        <RecordFeedCard
          key={item.id}
          label="Шагнал"
          title={item.name}
          description={item.justification}
          metadata={[item.certificate_number && `№${item.certificate_number}`, item.organization].filter(Boolean).join(' · ')}
          date={item.awarded_date}
          status={item.status}
          attachments={[
            ...(item.certificate_url ? [{ name: 'Үнэмлэх PDF', url: item.certificate_url, file_type: 'document' as const }] : []),
            ...(item.application_url ? [{ name: 'Анкет PDF', url: item.application_url, file_type: 'document' as const }] : []),
            ...(item.meeting_minutes_url ? [{ name: 'Хурлын протокол PDF', url: item.meeting_minutes_url, file_type: 'document' as const }] : []),
            ...(item.reference_url ? [{ name: 'Тодорхойлолт PDF', url: item.reference_url, file_type: 'document' as const }] : []),
          ]}
        />
      )) : degrees.map((item) => (
        <RecordFeedCard
          key={item.id}
          label="Мэргэжлийн зэрэг"
          title={item.name}
          metadata={item.certificate_number ? `№${item.certificate_number}` : ''}
          date={item.issued_date}
          status={item.status}
          attachments={item.certificate_url ? [{ name: 'Зэргийн үнэмлэх PDF', url: item.certificate_url, file_type: 'document' }] : []}
        />
      ))}
    </div>
  );
}
