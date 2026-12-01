import { useCallback } from 'react';

export default function useProfessionalProfileSubmit(
  onSave: (path: string, payload: object) => Promise<void>,
  setMessage: (message: string) => void,
  setMessageIsError: (isError: boolean) => void,
) {
  return useCallback(async (path: string, payload: object, reset: () => void) => {
    try {
      const normalized = {
        ...payload,
        ...('awarded_date' in payload ? { awarded_date: payload.awarded_date || null } : {}),
        ...('issued_date' in payload ? { issued_date: payload.issued_date || null } : {}),
      };
      await onSave(path, normalized);
      reset();
      setMessageIsError(false);
      setMessage('Мэдээлэл хадгалагдлаа.');
    } catch (error) {
      setMessageIsError(true);
      setMessage(error instanceof Error ? error.message : 'Мэдээлэл хадгалагдсангүй.');
    }
  }, [onSave, setMessage, setMessageIsError]);
}
