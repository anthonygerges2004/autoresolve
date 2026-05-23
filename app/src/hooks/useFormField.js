import { useCallback, useState } from 'react';

/** Controlled field with sync validation (validate returns empty string if OK). */
export function useFormField(initialValue = '', options = {}) {
  const { validate } = options;
  const [value, setValueState] = useState(initialValue);
  const [touched, setTouched] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');

  const validateSync = useCallback(
    (next) => {
      if (!validate) return '';
      return validate(next) || '';
    },
    [validate],
  );

  const setValue = useCallback((next) => {
    setValueState((prev) => {
      const v = typeof next === 'function' ? next(prev) : next;
      setDirty(true);
      setError(validateSync(v));
      return v;
    });
  }, [validateSync]);

  const onChange = useCallback(
    (e) => {
      const v = e.target.value;
      setDirty(true);
      setValueState(v);
      setError(validateSync(v));
    },
    [validateSync],
  );

  const onBlur = useCallback(() => {
    setTouched(true);
    setError(validateSync(value));
  }, [value, validateSync]);

  const validateNow = useCallback(() => {
    const err = validateSync(value);
    setError(err);
    setTouched(true);
    return err;
  }, [value, validateSync]);

  const reset = useCallback((next = initialValue) => {
    setValueState(next);
    setTouched(false);
    setDirty(false);
    setError('');
  }, [initialValue]);

  const showError = Boolean(touched && error);

  return {
    value,
    setValue,
    onChange,
    onBlur,
    error,
    showError,
    touched,
    dirty,
    validateNow,
    reset,
  };
}

export default useFormField;
