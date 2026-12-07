'use client';

interface Props {
  activeUnit: string;
  allowedUnits?: readonly string[];
  setActiveUnit: (
    unit: 'НИЙТ' | 'БАЗАН' | 'БУЗАН' | 'НУЗАН'
  ) => void;

  totalTeachers: number;
  activeTeachers: number;

  bazanTotal: number;
  bazanActive: number;

  buzanTotal: number;
  buzanActive: number;

  nuzanTotal: number;
  nuzanActive: number;
}

export default function UnitTabs({
  activeUnit,
  allowedUnits = ['НИЙТ', 'БАЗАН', 'БУЗАН', 'НУЗАН'],
  setActiveUnit,
  totalTeachers,
  activeTeachers,
  bazanTotal,
  bazanActive,
  buzanTotal,
  buzanActive,
  nuzanTotal,
  nuzanActive,
}: Props) {
  const tabs = [
    {
      key: 'НИЙТ',
      label: 'НИЙТ',
      value: `${totalTeachers}-${activeTeachers}`,
    },
    {
      key: 'БУЗАН',
      label: 'БУЗАН',
      value: `${buzanTotal}-${buzanActive}`,
    },
    {
      key: 'НУЗАН',
      label: 'НУЗАН',
      value: `${nuzanTotal}-${nuzanActive}`,
    },
    {
      key: 'БАЗАН',
      label: 'БАЗАН',
      value: `${bazanTotal}-${bazanActive}`,
    },
  ] as const;

  return (
    <div
      className="xstyle-c48b7ac27b"
    >
      {tabs.filter((tab) => allowedUnits.includes(tab.key)).map((tab) => (
        <button
          key={tab.key}
          onClick={() =>
            setActiveUnit(
              tab.key as
                | 'НИЙТ'
                | 'БАЗАН'
                | 'БУЗАН'
                | 'НУЗАН'
            )
          }
          className="xstyle-77811b4ac7" style={{ "color": (activeUnit === tab.key
                ? '#111827'
                : '#94a3b8') }}
        >
          <div
  className="xstyle-601aed0ff8"
>
  {tab.label}
</div>

<div
  className="xstyle-10eff9d812"
>
  {tab.value}
</div>
        </button>
      ))}
    </div>
  );
}