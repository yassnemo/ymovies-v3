import { getContext, setContext } from 'svelte';
import type { Holiday } from './holidays.ts';

const key = Symbol('holiday');
export const provideHoliday = (current: () => Holiday | null) =>
  setContext(key, current);
export const useHoliday = () =>
  getContext<(() => Holiday | null) | undefined>(key) ?? (() => null);
