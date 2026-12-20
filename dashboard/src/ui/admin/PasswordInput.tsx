import { useState } from 'react';

interface Props {
  placeholder: string;
  required: boolean;
  value: string;
  onChange: (value: string) => void;
}

/**
 * Password input, masked by default, with a Show/Hide toggle. Autocomplete
 * "new-password" keeps browsers from offering to save a bank password as a login for this site.
 */
export function PasswordInput({ placeholder, required, value, onChange }: Props) {
  const [visible, setVisible] = useState(false);
  return (
    <span className="password-input">
      <input
        type={visible ? 'text' : 'password'}
        autoComplete="new-password"
        placeholder={placeholder}
        required={required}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <button type="button" onClick={() => setVisible(!visible)}>
        {visible ? 'Hide' : 'Show'}
      </button>
    </span>
  );
}
