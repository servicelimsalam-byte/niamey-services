import { supabase } from '@/infrastructure/supabase/client';
import type { Review } from '@/infrastructure/supabase/types';

export async function listMyReviews(): Promise<Review[]> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  const { data, error } = await supabase
    .from('reviews')
    .select('*, missions(*, service_requests(*, services(id, name, slug, base_price)))')
    .eq('author_id', user.id)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as Review[];
}

export async function createReview(input: {
  mission_id: string;
  rating: number;
  comment?: string | null;
}): Promise<void> {
  const { error } = await supabase.rpc('create_review', {
    p_mission_id: input.mission_id,
    p_rating: input.rating,
    p_comment: input.comment ?? null,
  });
  if (error) throw error;
}
