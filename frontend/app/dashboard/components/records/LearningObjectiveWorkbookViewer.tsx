'use client';

import { useCallback } from 'react';
import { getWorkbookPreview } from './learningObjectivesApi';
import type { LearningObjective } from './learningObjectivesApi';
import WorkbookPreviewDialog from './WorkbookPreviewDialog';
import type { WorkbookPreviewLoader } from './WorkbookPreviewDialog';

interface Props {
  objective: LearningObjective;
  onClose: () => void;
}

export default function LearningObjectiveWorkbookViewer({ objective, onClose }: Props) {
  const loadPreview = useCallback<WorkbookPreviewLoader>(
    (sheet, offset) => getWorkbookPreview(objective.id, sheet, offset),
    [objective.id],
  );
  const title = `${objective.grade}-р анги · ${objective.subject} · Суралцахуйн зорилт`;

  return <WorkbookPreviewDialog title={title} onClose={onClose} loadPreview={loadPreview} />;
}
