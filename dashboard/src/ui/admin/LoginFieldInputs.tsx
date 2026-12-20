import type { BankCompany } from '../../../../functions/src/bank-accounts/api.js';

interface Props {
  company: BankCompany;
  values: Record<string, string>;
  onChange: (values: Record<string, string>) => void;
  /** Update form: every field may stay empty, meaning "keep the stored value". */
  optional?: boolean;
}

/**
 * One input per login field of a company. Passwords use a password input with
 * autocomplete "new-password", so browsers do not offer to save them as a login for this site.
 */
export function LoginFieldInputs({ company, values, onChange, optional = false }: Props) {
  return (
    <>
      {company.fields.map((field) => (
        <input
          key={field.key}
          type={field.secret ? 'password' : 'text'}
          autoComplete={field.secret ? 'new-password' : 'off'}
          placeholder={optional ? `${field.label} (unchanged)` : field.label}
          required={!optional}
          value={values[field.key] ?? ''}
          onChange={(event) => onChange({ ...values, [field.key]: event.target.value })}
        />
      ))}
    </>
  );
}
