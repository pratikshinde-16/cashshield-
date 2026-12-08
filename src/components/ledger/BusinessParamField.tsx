import type React from 'react';

export function BusinessParamField({
  id,
  label,
  type = 'text',
  value,
  onChange,
  error,
  min,
  max,
  step,
  maxLength,
  className = '',
}: {
  id: string;
  label: string;
  type?: 'text' | 'number' | 'date';
  value: string | number;
  onChange: (value: string) => void;
  error?: string;
  min?: number;
  max?: number;
  step?: number | string;
  maxLength?: number;
  className?: string;
}) {
  const errorId = `${id}-error`;
  const inputProps: React.InputHTMLAttributes<HTMLInputElement> = {
    id,
    type,
    value,
    min,
    max,
    step,
    maxLength,
    'aria-invalid': Boolean(error),
    'aria-describedby': error ? errorId : undefined,
    onChange: (e) => onChange(e.target.value),
    className: `w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${type === 'text' ? '' : 'tabular-nums'}`,
  };

  return (
    <div className={className}>
      <label
        htmlFor={id}
        className="mb-1 block text-xs font-semibold text-slate-700"
      >
        {label}
      </label>
      <input {...inputProps} />
      {error && (
        <p id={errorId} role="alert" className="mt-1 text-xs text-rose-700">
          {error}
        </p>
      )}
    </div>
  );
}
