declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    dataLayer?: unknown[];
  }
  namespace App {
    interface Locals {
      holiday: import('#lib/holidays.ts').HolidayState;
    }
  }
}
export {};
