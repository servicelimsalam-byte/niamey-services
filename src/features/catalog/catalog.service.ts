import { supabase } from '@/infrastructure/supabase/client';
import type { Service, ServiceCategory } from '@/infrastructure/supabase/types';

export async function listCategories(): Promise<ServiceCategory[]> {
  const { data, error } = await supabase
    .from('service_categories')
    .select('*')
    .eq('active', true)
    .order('sort_order');
  if (error) throw error;
  return (data ?? []) as ServiceCategory[];
}

export async function listServices(categoryId?: string): Promise<Service[]> {
  let q = supabase.from('services').select('*').eq('active', true).order('name');
  if (categoryId) q = q.eq('category_id', categoryId);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as Service[];
}

export async function getCategoryBySlug(slug: string): Promise<ServiceCategory | null> {
  const { data, error } = await supabase
    .from('service_categories')
    .select('*')
    .eq('slug', slug)
    .maybeSingle();
  if (error) throw error;
  return (data as ServiceCategory) ?? null;
}

export async function listServicesByCategorySlug(slug: string): Promise<Service[]> {
  const { data, error } = await supabase
    .from('services')
    .select('*, service_categories!inner(slug)')
    .eq('service_categories.slug', slug)
    .eq('active', true)
    .order('base_price');
  if (error) throw error;
  return (data ?? []) as Service[];
}
