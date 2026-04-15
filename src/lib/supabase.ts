import { createClient } from '@supabase/supabase-js'
import AsyncStorage from '@react-native-async-storage/async-storage'

const SUPABASE_URL = 'https://fomxawijwydnjtbrcuix.supabase.co'
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZvbXhhd2lqd3lkbmp0YnJjdWl4Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3NTA3OTQ1OCwiZXhwIjoyMDkwNjU1NDU4fQ.eINUu4iJOrikyZoA2BpdQzgPzV6owj6tYUECjtSbP-U'

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { storage: AsyncStorage, autoRefreshToken: false, persistSession: false },
})
