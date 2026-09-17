import { supabase } from '../../../lib/supabaseClient';
import type { Character } from '../../../types';

export const charactersApi = {
  getCharacters: async (): Promise<Character[]> => {
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) {
      // Évite le crash serveur lors du SSR (Next.js)
      if (typeof window === 'undefined') return [];
      throw new Error("Utilisateur non connecté");
    }

    const { data, error } = await supabase
      .from("characters")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (error) throw error;
    return data || [];
  }
};
