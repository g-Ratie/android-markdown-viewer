import { useCallback, useEffect, useState } from 'react';

type State<T> = { data: T | null; error: string | null };

/** 画面を開いたときに読み込み、失敗したら retry でやり直せるようにする */
export function useRemote<T>(load: () => Promise<T>): State<T> & { retry: () => void } {
  const [state, setState] = useState<State<T>>({ data: null, error: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    load()
      .then((data) => alive && setState({ data, error: null }))
      .catch((e: unknown) => alive && setState({ data: null, error: e instanceof Error ? e.message : String(e) }));
    return () => {
      alive = false;
    };
  }, [load, attempt]);

  const retry = useCallback(() => {
    setState({ data: null, error: null });
    setAttempt((n) => n + 1);
  }, []);
  return { ...state, retry };
}
