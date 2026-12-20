import type { BankCompany } from '../../../../functions/src/bank-accounts/api.js';
import { PasswordInput } from './PasswordInput.js';

interface Props {
  company: BankCompany;
  values: Record<string, string>;
  onChange: (values: Record<string, string>) => void;
  /** Update form: every field may stay empty, meaning "keep the stored value". */
  optional?: boolean;
}

/** One labeled input per login field of a company; passwords masked, with Show/Hide. */
export function LoginFieldInputs({ company, values, onChange, optional = false }: Props) {
  return (
    <>
      {company.fields.map((field) => {
        const value = values[field.key] ?? '';
        const set = (next: string) => onChange({ ...values, [field.key]: next });
        const placeholder = optional ? 'unchanged' : '';
        return (
          <label key={field.key} className="field">
            <span>{field.label}</span>
            {field.secret ? (
              <PasswordInput placeholder={placeholder} required={!optional} value={value} onChange={set} />
            ) : (
              <input
                autoComplete="off"
                placeholder={placeholder}
                required={!optional}
                value={value}
                onChange={(event) => set(event.target.value)}
              />
            )}
          </label>
        );
      })}
    </>
  );
}
