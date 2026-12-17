import { useId } from 'react';

const inputBase =
  'block w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 shadow-xs ' +
  'placeholder:text-slate-400 focus:outline-2 focus:outline-offset-0 focus:outline-teal-600';

function inputClasses(error) {
  return `${inputBase} ${error ? 'border-red-400' : 'border-slate-300'}`;
}

/** Label + control + hint/error, with the ARIA links screen readers need. */
function Field({ id, label, hint, error, children }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-700">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-sm text-red-600">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="mt-1 text-xs text-slate-500">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

function describedBy(id, error, hint) {
  if (error) return `${id}-error`;
  return hint ? `${id}-hint` : undefined;
}

export function TextField({ label, hint, error, ...inputProps }) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <input
        id={id}
        className={inputClasses(error)}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy(id, error, hint)}
        {...inputProps}
      />
    </Field>
  );
}

export function SelectField({ label, hint, error, options, ...selectProps }) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <select
        id={id}
        className={inputClasses(error)}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy(id, error, hint)}
        {...selectProps}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </Field>
  );
}
