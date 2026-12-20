import type { BankCompany } from '../../../../functions/src/bank-accounts/api.js';
import { PasswordInput } from './PasswordInput.js';

interface Props {
  company: BankCompany;
  values: Record<string, string>;
  onChange: (values: Record<string, string>) => void;
  /** Update form: every field may stay empty, meaning "keep the stored value". */
  optional?: boolean;
}

/** One input per login field of a company; passwords masked, with Show/Hide. */
export function LoginFieldInputs({ company, values, onChange, optional = false }: Props) {
  return (
    <>
      {company.fields.map((field) => {
        const placeholder = optional ? `${field.label} (unchanged)` : field.label;
        const value = values[field.key] ?? '';
        const set = (next: string) => onChange({ ...values, [field.key]: next });
        return field.secret ? (
          <PasswordInput key={field.key} placeholder={placeholder} required={!optional} value={value} onChange={set} />
        ) : (
          <input
            key={field.key}
            autoComplete="off"
            placeholder={placeholder}
            required={!optional}
            value={value}
            onChange={(event) => set(event.target.value)}
          />
        );
      })}
    </>
  );
}
