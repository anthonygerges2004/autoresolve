import { useCallback, useRef, useState } from 'react';

/** Async action with loading/error; ignores stale responses when a new run starts. */
export function useAsyncField(asyncHandler, options = {}) {
  const { resetErrorOnRun = true } = options;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const seqRef = useRef(0);

  const run = useCallback(
    async (...args) => {
      const id = ++seqRef.current;
      if (resetErrorOnRun) setError('');
      setLoading(true);
      try {
        const result = await asyncHandler(...args);
        if (id !== seqRef.current) return undefined;
        return result;
      } catch (e) {
        if (id !== seqRef.current) return undefined;
        const msg = e instanceof Error ? e.message : String(e);
        setError(msg);
        throw e;
      } finally {
        if (id === seqRef.current) setLoading(false);
      }
    },
    [asyncHandler, resetErrorOnRun],
  );

  const clearError = useCallback(() => setError(''), []);

  return { run, loading, error, clearError };
}

export default useAsyncField;
