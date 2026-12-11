import { useCallback, useRef, useState } from 'react';
import type { ShellScreen } from './ShellNavigation';

// Navigation history is presentation-only; the current company remains owned by the game store.
export function useShellNavigation(onChange?: (screen: ShellScreen) => void) {
  const [activeView, updateActiveView] = useState<ShellScreen>('company');
  const current = useRef<ShellScreen>('company');
  const history = useRef<ShellScreen[]>([]);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const setActiveView = useCallback((next: ShellScreen) => {
    current.current = next;
    onChangeRef.current?.(next);
    updateActiveView(next);
  }, []);
  const navigate = useCallback((next: ShellScreen) => {
    if (current.current === next) return;
    history.current.push(current.current);
    setActiveView(next);
  }, [setActiveView]);
  const goBack = useCallback(() => {
    const previous = history.current.pop();
    if (previous) { setActiveView(previous); return true; }
    if (current.current !== 'company') { setActiveView('company'); return true; }
    return false;
  }, [setActiveView]);
  const reset = useCallback((next: ShellScreen) => {
    history.current = [];
    setActiveView(next);
  }, [setActiveView]);
  return { activeView, goBack, navigate, reset, setActiveView };
}
