import { publicAuthConfig } from '../server/auth';

export const load = ({ locals }) => ({
  supabase: publicAuthConfig(),
  holiday: locals.holiday
});
