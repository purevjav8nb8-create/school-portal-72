import type { UserProfile } from '../types';

type ManagerUnit = 'БАЗАН' | 'БУЗАН' | 'НУЗАН';

export function managerDashboardScope(user: UserProfile) {
  const bands = user.manager_bands;
  const allowedUnits: ManagerUnit[] = bands === undefined
    ? ['БАЗАН', ...(user.manager_unit ? [user.manager_unit] : [])]
    : [
      ...(bands.includes('primary') ? ['БАЗАН' as const] : []),
      ...(bands.some((band) => band === 'middle' || band === 'high')
        ? user.manager_unit ? [user.manager_unit] : []
        : []),
    ];
  const objectiveGrades = bands
    ? [
      ...(bands.includes('primary') ? [1, 2, 3, 4, 5] : []),
      ...(bands.includes('middle') ? [6, 7, 8, 9] : []),
      ...(bands.includes('high') ? [10, 11, 12] : []),
    ]
    : undefined;

  return {
    allowedUnits,
    objectiveGrades,
    canManageObjectives: bands === undefined || bands.some((band) => band === 'middle' || band === 'high'),
  };
}
