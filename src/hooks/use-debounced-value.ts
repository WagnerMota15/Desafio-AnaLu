"use client";

import { useCallback, useEffect, useState } from "react";

export function useDebouncedValue<T>(
  value: T,
  delayMs = 400,
): [T, (nextValue: T) => void] {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(value);
    }, delayMs);

    return () => {
      clearTimeout(timer);
    };
  }, [value, delayMs]);

  const setImmediate = useCallback((nextValue: T) => {
    setDebounced(nextValue);
  }, []);

  return [debounced, setImmediate];
}
