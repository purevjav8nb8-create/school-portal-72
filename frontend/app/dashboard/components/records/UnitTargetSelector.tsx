'use client';

import { Dispatch, SetStateAction } from 'react';

export const SCHOOL_UNITS = ['БАЗАН', 'БУЗАН', 'НУЗАН'] as const;

export default function UnitTargetSelector({
  selectedUnits,
  setSelectedUnits,
  label,
  compact = false,
  allowedUnits = SCHOOL_UNITS,
}: {
  selectedUnits: string[];
  setSelectedUnits: Dispatch<SetStateAction<string[]>>;
  label?: string;
  compact?: boolean;
  allowedUnits?: readonly string[];
}) {
  const units = SCHOOL_UNITS.filter((unit) => allowedUnits.includes(unit));
  const allSelected = units.length > 0 && units.every((unit) => selectedUnits.includes(unit));

  const selectAll = () => setSelectedUnits([...units]);
  const toggleUnit = (unit: string, checked: boolean) => {
    setSelectedUnits((current) => {
      return checked
        ? [...new Set([...current, unit])]
        : current.filter((item) => item !== unit);
    });
  };

  return (
    <fieldset className="xstyle-b0e7e0ee51" style={{ "padding": (compact ? '5px 8px' : 8) }}>
      {label && <legend style={{ "fontSize": (compact ? 12 : undefined) }}>{label}</legend>}
      <button
        type="button"
        aria-pressed={allSelected}
        onClick={selectAll}
        className="xstyle-f0c511320e" style={{ "marginRight": (compact ? 8 : 10), "padding": (compact ? '2px 6px' : '3px 8px'), "border": (`1px solid ${allSelected ? 'var(--school-teal)' : '#cbd5e1'}`), "background": (allSelected ? '#ccfbf1' : '#fff') }}
      >
        Бүгд
      </button>
      {units.map((unit) => (
        <label key={unit} style={{ "marginRight": (compact ? 8 : 10), "fontSize": (compact ? 12 : undefined) }}>
          <input
            type="checkbox"
            checked={selectedUnits.includes(unit)}
            onChange={(event) => toggleUnit(unit, event.target.checked)}
          />{' '}
          {unit}
        </label>
      ))}
      {selectedUnits.length === 0 && (
        <small className="xstyle-39b51a0f6c">
          Хүлээн авагчийн нэгжийг сонгоно уу.
        </small>
      )}
    </fieldset>
  );
}
