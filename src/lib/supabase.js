import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const configured = Boolean(url && anonKey);

// 브라우저에는 anon(publishable) 키만 씁니다. service_role 키는 여기에 두지 않습니다.
export const supabase = configured ? createClient(url, anonKey) : null;
