export const cardStyle = { padding: 14, border: '1px solid #e2e8f0', borderRadius: 12, background: '#fff' };
export const sectionTitle = { margin: '0 0 10px', color: '#0f172a', fontSize: 16 };
export const fieldStyle = { display: 'grid', gap: 5, minWidth: 160, color: '#475569', fontSize: 12, fontWeight: 700 };
export const inputStyle = { width: '100%', minHeight: 36, padding: '7px 9px', border: '1px solid #cbd5e1', borderRadius: 7, boxSizing: 'border-box' as const, background: '#fff', color: '#172033', font: 'inherit' };
export const buttonStyle = (background: string) => ({ display: 'inline-flex', minHeight: 36, alignItems: 'center', justifyContent: 'center', padding: '7px 11px', border: 0, borderRadius: 7, background, color: '#fff', cursor: 'pointer', fontWeight: 700, fontSize: 12 });
export const tableCell = { padding: '7px 8px', textAlign: 'left' as const, fontSize: 12, whiteSpace: 'nowrap' as const };
export const messageStyle = (color: string) => ({ margin: 0, color, whiteSpace: 'pre-wrap' as const, fontSize: 13 });

export function errorText(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}
