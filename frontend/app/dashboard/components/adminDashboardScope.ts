import type { UserProfile } from '../types';

type ManagerUnit = 'БАЗАН' | 'БУЗАН' | 'НУЗАН';

export function managerDashboardScope(user: UserProfile) {
  const bands = user.manager_bands;
  const allowedUnits: ManagerUnit[] = user.manager_unit
    ? [user.manager_unit]
    : bands === undefined || bands.includes('primary')
      ? ['БАЗАН']
      : [];
  const objectiveGrades = bands
    ? [
      ...(bands.includes('primary') ? [1, 2, 3, 4, 5] : []),
      ...(bands.includes('middle') ? [6, 7, 8, 9] : []),
      ...(bands.includes('high') ? [10, 11, 12] : []),
    ]
    : undefined;
  const evaluationBands: Array<'primary' | 'middle' | 'high'> = bands === undefined
    ? user.manager_unit ? ['middle', 'high'] : ['primary']
    : [
      ...(bands.includes('primary') ? ['primary' as const] : []),
      ...(bands.some((band) => band === 'middle' || band === 'high') ? ['middle' as const, 'high' as const] : []),
    ];

  return {
    allowedUnits,
    objectiveGrades,
    evaluationBands,
    canManageObjectives: bands === undefined || bands.some((band) => band === 'middle' || band === 'high'),
  };
}
