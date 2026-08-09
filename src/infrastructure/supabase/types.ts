export type Role = 'customer' | 'provider' | 'admin';
export type RequestStatus =
  | 'draft'
  | 'submitted'
  | 'quoted'
  | 'accepted'
  | 'assigned'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'disputed';
export type PaymentStatus = 'pending' | 'authorized' | 'paid' | 'failed' | 'refunded';
export type PaymentMethod = 'airtel_money' | 'moov_money' | 'cash';
export type ProviderStatus = 'pending' | 'verified' | 'suspended' | 'rejected';
export type OfferStatus = 'pending' | 'accepted' | 'declined' | 'withdrawn';
export type PayoutStatus = 'pending' | 'processing' | 'paid' | 'failed' | 'cancelled';
export type DisputeStatus = 'open' | 'under_review' | 'resolved' | 'dismissed';

export interface Profile {
  id: string;
  full_name: string;
  phone: string | null;
  avatar_url: string | null;
  role: Role;
  public_key: string | null;
  public_key_changed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ServiceCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string;
  sort_order: number;
  active: boolean;
  created_at: string;
}

export interface Service {
  id: string;
  category_id: string;
  name: string;
  slug: string;
  description: string;
  base_price: number;
  active: boolean;
  created_at: string;
}

export interface ProviderProfile {
  id: string;
  status: ProviderStatus;
  vehicle_type: string | null;
  service_radius_km: number | null;
  available: boolean;
  rating: number;
  completed_jobs: number;
  created_at: string;
  updated_at: string;
}

export interface Address {
  id: string;
  user_id: string;
  label: string;
  address_text: string;
  latitude: number | null;
  longitude: number | null;
  created_at: string;
}

export interface ServiceRequest {
  id: string;
  customer_id: string;
  service_id: string;
  status: RequestStatus;
  pickup_address: string;
  dropoff_address: string | null;
  notes: string | null;
  quoted_amount: number | null;
  scheduled_at: string | null;
  created_at: string;
  updated_at: string;
  services?: Pick<Service, 'id' | 'name' | 'slug' | 'base_price'> | null;
}

export type ProviderProfileWithUser = Pick<ProviderProfile, 'id' | 'rating' | 'status' | 'vehicle_type'> & {
  profiles?: Pick<Profile, 'id' | 'full_name' | 'phone'> | null;
};

export interface Mission {
  id: string;
  request_id: string;
  provider_id: string;
  status: RequestStatus;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  service_requests?: ServiceRequest | null;
  provider_profiles?: ProviderProfileWithUser | null;
  profiles?: Pick<Profile, 'id' | 'full_name' | 'phone'> | null;
}

export interface MissionOffer {
  id: string;
  request_id: string;
  provider_id: string;
  status: OfferStatus;
  price: number | null;
  message: string | null;
  created_at: string;
  updated_at: string;
  service_requests?: ServiceRequest | null;
  provider_profiles?: ProviderProfileWithUser | null;
}

export interface Payment {
  id: string;
  request_id: string;
  customer_id: string;
  amount: number;
  method: PaymentMethod;
  status: PaymentStatus;
  provider_reference: string | null;
  created_at: string;
  paid_at: string | null;
  service_requests?: Pick<ServiceRequest, 'id' | 'pickup_address' | 'dropoff_address'> | null;
  profiles?: Pick<Profile, 'id' | 'full_name' | 'phone'> | null;
}

export interface Review {
  id: string;
  mission_id: string;
  author_id: string;
  provider_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  missions?: Mission | null;
}

export type MessageMediaType = 'image' | 'video' | 'voice' | 'file';

export interface Message {
  id: string;
  mission_id: string;
  sender_id: string;
  /** Texte en clair — NULL pour les messages chiffrés (E2EE). */
  body: string | null;
  /** Base64 du ciphertext AES-256-GCM du texte (E2EE v1/v2). */
  body_ciphertext: string | null;
  /** Base64 du nonce du chiffrement du texte (E2EE). */
  body_iv: string | null;
  /** Version du protocole de chiffrement : 1 = legacy (clé de conversation), 2 = v2. */
  crypto_version: number;
  /** Base64 de la clé publique éphémère par message (v2). */
  sender_eph_pub: string | null;
  /** Enveloppe de relecture de la clé de message (v2, expéditeur). */
  sender_key_wrap: string | null;
  sender_key_iv: string | null;
  read_at: string | null;
  created_at: string;
  reply_to_id: string | null;
  edited_at: string | null;
  deleted_at: string | null;
  deleted_by: string | null;
  deleted_for_all: boolean;
  media_type: MessageMediaType | null;
  /** Chemin objet Storage privé (jamais d'URL publique). */
  media_url: string | null;
  media_name: string | null;
  media_size: number | null;
  voice_duration: number | null;
  /** Enveloppe (AES-GCM avec la clé de MESSAGE v2) de la clé du fichier. */
  media_key_enc: string | null;
  media_iv: string | null;
  reply_to?: Message | null;
  sender?: Pick<Profile, 'id' | 'full_name'> | null;
}

export interface ConversationState {
  user_id: string;
  mission_id: string;
  archived_at: string | null;
  muted: boolean;
  last_read_at: string | null;
  updated_at: string;
}

export interface ConversationSummary {
  mission_id: string;
  status: RequestStatus;
  service_id: string;
  service_name: string;
  other_id: string | null;
  other_name: string | null;
  /** Clé publique X25519 de l'autre participant (E2EE). */
  other_public_key: string | null;
  /** Clé publique de session éphémère de l'autre participant (E2EE v2). */
  other_session_key: string | null;
  pickup_address: string | null;
  dropoff_address: string | null;
  quoted_amount: number | null;
  scheduled_at: string | null;
  last_message_id: string | null;
  /** Aperçu en clair — NULL quand le dernier message est chiffré. */
  last_message_body: string | null;
  /** Aperçu chiffré (base64) à déchiffrer localement (E2EE). */
  last_message_body_ciphertext: string | null;
  last_message_body_iv: string | null;
  last_message_crypto_version: number | null;
  last_message_eph_pub: string | null;
  last_message_sender_key_wrap: string | null;
  last_message_sender_key_iv: string | null;
  last_message_media_type: string | null;
  last_message_at: string | null;
  last_message_sender_id: string | null;
  unread_count: number;
  archived: boolean;
  muted: boolean;
}

export interface AppSettings {
  id: boolean;
  app_name: string;
  short_name: string;
  slogan: string;
  description: string | null;
  support_phone: string | null;
  support_email: string | null;
  logo_url: string | null;
  contact_whatsapp: string | null;
  updated_by: string | null;
  updated_at: string;
}

export type ThemeMode = 'light' | 'dark' | 'system';

export interface ThemeSettings {
  id: boolean;
  mode: ThemeMode;
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  success_color: string;
  danger_color: string;
  gradient_start: string;
  gradient_end: string;
  dark_primary: string;
  dark_accent: string;
  updated_by: string | null;
  updated_at: string;
}

export interface FeatureFlag {
  key: string;
  enabled: boolean;
  description: string | null;
  updated_at: string;
}

export type LegalPageStatus = 'draft' | 'published';

export interface LegalPage {
  id: string;
  slug: string;
  title: string;
  content: string;
  status: LegalPageStatus;
  sort_order: number;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AppNotification {
  id: string;
  user_id: string;
  title: string;
  body: string;
  type: string;
  data: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
}

export interface SupportTicket {
  id: string;
  user_id: string;
  subject: string;
  description: string;
  status: string;
  created_at: string;
  updated_at: string;
  profiles?: Pick<Profile, 'id' | 'full_name' | 'phone'> | null;
}

export interface AuditLog {
  id: number;
  actor_id: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  profiles?: Pick<Profile, 'id' | 'full_name'> | null;
}

export interface Wallet {
  id: string;
  user_id: string;
  balance: number;
  currency: string;
  created_at: string;
  updated_at: string;
}

export interface WalletTransaction {
  id: string;
  wallet_id: string;
  amount: number;
  type: 'credit' | 'debit';
  reference_type: string;
  reference_id: string | null;
  description: string | null;
  created_at: string;
}

export interface Payout {
  id: string;
  provider_id: string;
  amount: number;
  method: PaymentMethod;
  status: PayoutStatus;
  provider_reference: string | null;
  processed_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  provider_profiles?: { id: string; profiles?: Pick<Profile, 'id' | 'full_name'> | null } | null;
}

export interface Dispute {
  id: string;
  request_id: string;
  raised_by: string;
  reason: string;
  details: string | null;
  status: DisputeStatus;
  resolution: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
  profiles?: Pick<Profile, 'id' | 'full_name'> | null;
}

export interface PlatformSettings {
  key: string;
  value: string;
  updated_by: string | null;
  updated_at: string;
}

export interface AdminStats {
  users: number;
  providers: number;
  pending_verifications: number;
  requests: number;
  missions: number;
  active_missions: number;
  revenue: number;
  open_tickets: number;
  open_disputes: number;
}

// --- Domaine tracking ---

export interface MissionPosition {
  id: string;
  mission_id: string;
  provider_id: string;
  latitude: number;
  longitude: number;
  accuracy: number | null;
  recorded_at: string;
}

export interface LatestPosition {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  recorded_at: string;
}

// --- Domaine analytics ---

export interface ProviderStats {
  total_missions: number;
  completed_missions: number;
  cancelled_missions: number;
  active_missions: number;
  total_revenue: number;
  rating: number;
  completed_jobs: number;
  response_rate: number;
  last_7d_missions: number;
}

// --- Domaine matching ---

export interface MatchedProvider {
  provider_id: string;
  full_name: string;
  phone: string | null;
  rating: number;
  completed_jobs: number;
  vehicle_type: string | null;
  service_radius_km: number | null;
}

// --- Domaine scheduling ---

export interface ProviderSlot {
  id: string;
  provider_id: string;
  day_of_week: number;
  start_minute: number;
  end_minute: number;
  active: boolean;
  created_at: string;
}

// --- Domaine search ---

export type SearchResultKind = 'service' | 'category' | 'provider';

export interface SearchResult {
  kind: SearchResultKind;
  id: string;
  slug: string | null;
  title: string;
  subtitle: string;
}

// --- Domaine settings ---

export interface UserSettings {
  user_id: string;
  locale: string;
  notifications_enabled: boolean;
  push_enabled: boolean;
  email_notifications: boolean;
  theme_mode: 'light' | 'dark' | 'system';
  updated_at: string;
}

// --- Domaine découverte (plateforme nationale) ---

export type PostKind = 'post' | 'work' | 'before_after' | 'product' | 'offer';
export type PostStatus = 'published' | 'hidden' | 'draft';

export interface Post {
  id: string;
  author_id: string;
  kind: PostKind;
  title: string | null;
  body: string;
  media_url: string | null;
  service_id: string | null;
  location: string | null;
  status: PostStatus;
  like_count: number;
  created_at: string;
  updated_at: string;
}

/** Élément du feed (RPC `list_feed`) — auteur + état du like, prêt à afficher. */
export interface FeedPost {
  id: string;
  kind: PostKind;
  title: string | null;
  body: string;
  media_url: string | null;
  location: string | null;
  created_at: string;
  like_count: number;
  liked: boolean;
  author_id: string;
  author_name: string;
  author_avatar: string | null;
  author_verified: boolean;
  service_name: string | null;
}

export interface MyPost extends Post {
  liked: boolean;
}

export interface TopProvider {
  id: string;
  full_name: string;
  avatar_url: string | null;
  location: string | null;
  rating: number;
  completed_jobs: number;
  verified: boolean;
  available: boolean;
}

export interface PublicProviderProfile {
  id: string;
  full_name: string;
  avatar_url: string | null;
  created_at: string;
  is_provider: boolean;
  provider: {
    status: ProviderStatus;
    verified: boolean;
    rating: number;
    completed_jobs: number;
    available: boolean;
    vehicle_type: string | null;
    service_radius_km: number | null;
    bio: string | null;
    location: string | null;
    cover_url: string | null;
  } | null;
  counts: { posts: number; favorites: number; reviews: number };
  favorited: boolean;
}

export interface PublicProviderReview {
  author_name: string;
  rating: number;
  comment: string | null;
  created_at: string;
}

export interface ProviderPost {
  id: string;
  kind: PostKind;
  title: string | null;
  body: string;
  media_url: string | null;
  like_count: number;
  created_at: string;
}

export type PlatformSearchKind = 'provider' | 'service' | 'post';

export interface PlatformSearchResult {
  kind: PlatformSearchKind;
  id: string;
  title: string;
  subtitle: string;
  meta: {
    avatar_url?: string | null;
    rating?: number;
    completed_jobs?: number;
    verified?: boolean;
    location?: string | null;
    slug?: string;
    base_price?: number;
    media_url?: string | null;
    created_at?: string;
    author_name?: string;
  };
}

export interface FavoriteProvider {
  provider_id: string;
  full_name: string;
  avatar_url: string | null;
  location: string | null;
  rating: number;
  verified: boolean;
  created_at: string;
}
