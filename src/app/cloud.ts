/** The one connection to the online save, shared by the game loop and the account window. */
import { CloudSaveAdapter } from '@/persistence/supabase/cloudSaveAdapter';
import { CloudSync } from '@/persistence/supabase/cloudSync';

export const cloudAdapter = new CloudSaveAdapter();
export const cloudSync = new CloudSync(cloudAdapter);
