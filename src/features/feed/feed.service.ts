import * as Crypto from 'expo-crypto';
import { supabase } from '@/infrastructure/supabase/client';
import type { FeedPost, MyPost, PostKind } from '@/infrastructure/supabase/types';

export const FEED_PAGE_SIZE = 10;
export const POST_MEDIA_MAX_BYTES = 10 * 1024 * 1024;
const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function base64ToUint8Array(b64: string): Uint8Array {
  const clean = b64.replace(/=+$/, '');
  const out = new Uint8Array(Math.floor((clean.length * 6) / 8));
  let buffer = 0;
  let bits = 0;
  let idx = 0;
  for (const ch of clean) {
    const v = B64_CHARS.indexOf(ch);
    if (v < 0) throw new Error('INVALID_BASE64');
    buffer = (buffer << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[idx++] = (buffer >> bits) & 0xff;
    }
  }
  return out;
}

export async function listFeed(page: number): Promise<FeedPost[]> {
  const { data, error } = await supabase.rpc('list_feed', {
    p_page: page,
    p_page_size: FEED_PAGE_SIZE,
  });
  if (error) throw error;
  return (data ?? []) as FeedPost[];
}

export async function listMyPosts(): Promise<MyPost[]> {
  const { data, error } = await supabase.rpc('list_my_posts');
  if (error) throw error;
  return (data ?? []) as MyPost[];
}

export async function createPost(input: {
  kind: PostKind;
  title?: string | null;
  body: string;
  mediaPath?: string | null;
  serviceId?: string | null;
  location?: string | null;
}): Promise<void> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('AUTH_REQUIRED');

  const { error } = await supabase.from('posts').insert({
    author_id: user.id,
    kind: input.kind,
    title: input.title?.trim() ? input.title.trim().slice(0, 160) : null,
    body: input.body.trim(),
    media_url: input.mediaPath ?? null,
    service_id: input.serviceId ?? null,
    location: input.location?.trim() ? input.location.trim().slice(0, 120) : null,
    status: 'published',
  });
  if (error) throw error;
}

export async function togglePostLike(postId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('toggle_post_like', { p_post_id: postId });
  if (error) throw error;
  return data as boolean;
}

export async function deletePost(postId: string): Promise<void> {
  const { error } = await supabase.from('posts').delete().eq('id', postId);
  if (error) throw error;
}

/**
 * Upload d'un média de publication dans le bucket `post-media`.
 * Le bucket est volontairement PUBLIC (contenu de vitrine — décision produit,
 * contrairement aux messages E2EE qui restent privés). Le chemin est
 * `<userId>/<uuid>.<ext>` : un utilisateur ne peut écrire que dans son dossier.
 */
export async function uploadPostMedia(localUri: string): Promise<string> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('AUTH_REQUIRED');

  const ext = (localUri.split('.').pop() ?? 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
  const safeExt = ['jpg', 'jpeg', 'png', 'webp', 'heic'].includes(ext) ? ext : 'jpg';
  const path = `${user.id}/${Crypto.randomUUID()}.${safeExt}`;

  const base64 = await readFileAsBase64(localUri);
  const bytes = base64ToUint8Array(base64);
  if (bytes.byteLength > POST_MEDIA_MAX_BYTES) {
    throw new Error('MEDIA_TOO_LARGE');
  }

  const { error } = await supabase.storage
    .from('post-media')
    .upload(path, bytes as unknown as ArrayBuffer, {
      contentType: `image/${safeExt === 'jpg' ? 'jpeg' : safeExt}`,
      upsert: false,
    });
  if (error) throw error;
  return path;
}

async function readFileAsBase64(localUri: string): Promise<string> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const FileSystem = require('expo-file-system') as typeof import('expo-file-system');
  return FileSystem.readAsStringAsync(localUri, { encoding: FileSystem.EncodingType.Base64 });
}

/** URL publique d'un média de publication (bucket public par décision produit). */
export function postMediaUrl(path: string): string {
  return supabase.storage.from('post-media').getPublicUrl(path).data.publicUrl;
}
