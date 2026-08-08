import { useQuery } from '@tanstack/react-query';
import {
  getCategoryBySlug,
  listCategories,
  listServices,
  listServicesByCategorySlug,
} from './catalog.service';

export const useCategories = () =>
  useQuery({ queryKey: ['categories'], queryFn: listCategories, staleTime: 300000 });

export const useServices = (categoryId?: string) =>
  useQuery({
    queryKey: ['services', categoryId],
    queryFn: () => listServices(categoryId),
    enabled: Boolean(categoryId),
    staleTime: 300000,
  });

export const useCategoryBySlug = (slug: string) =>
  useQuery({
    queryKey: ['category', slug],
    queryFn: () => getCategoryBySlug(slug),
    enabled: Boolean(slug),
    staleTime: 300000,
  });

export const useServicesByCategorySlug = (slug: string) =>
  useQuery({
    queryKey: ['services-by-slug', slug],
    queryFn: () => listServicesByCategorySlug(slug),
    enabled: Boolean(slug),
    staleTime: 300000,
  });
