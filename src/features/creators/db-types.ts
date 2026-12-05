import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/supabase/database.types";

/**
 * TEMPORARY hand-written types for migration 20261205100000_creators_foundation.sql.
 * The generated file (database.types.ts) cannot include these until the migration is applied.
 * After it is applied: regenerate database.types.ts, delete this file and use `Database` directly
 * (the casts in `asCreatorsClient` then become unnecessary). Keep this in sync with the SQL.
 */

export type CreatorApplicationStatus = "pending" | "under_review" | "approved" | "rejected";
export type CreatorAccountStatus = "active" | "suspended" | "blocked";

/** public.locale_code is a domain over text (fr | ar | en). */
type Locale = string;

type Table<Row> = { Row: Row; Insert: Partial<Row>; Update: Partial<Row>; Relationships: [] };

export type CreatorApplicationRow = {
  id: string;
  reference: string;
  submission_id: string;
  locale: Locale;
  full_name: string;
  email: string;
  phone: string;
  city: string | null;
  description: string;
  social_links: Json;
  portfolio_urls: string[];
  consent: boolean;
  status: CreatorApplicationStatus;
  rejection_reason: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  ip_hash: string | null;
  created_at: string;
  updated_at: string;
};

export type CreatorApplicationEventRow = {
  id: number;
  application_id: string;
  from_status: CreatorApplicationStatus | null;
  to_status: CreatorApplicationStatus;
  note: string | null;
  created_by: string | null;
  created_at: string;
};

export type CreatorRow = {
  id: string;
  application_id: string;
  display_name: string;
  slug: string | null;
  bio: string | null;
  social_links: Json;
  status: CreatorAccountStatus;
  status_reason: string | null;
  created_at: string;
  updated_at: string;
};

export type CreatorAccountEventRow = {
  id: number;
  creator_id: string;
  from_status: CreatorAccountStatus | null;
  to_status: CreatorAccountStatus;
  note: string | null;
  created_by: string | null;
  created_at: string;
};

export type CreatorTermsVersionRow = {
  version: string;
  is_current: boolean;
  published_by: string | null;
  published_at: string;
};

export type CreatorTermsAcceptanceRow = {
  id: number;
  creator_id: string;
  version: string;
  locale: Locale;
  text_sha256: string;
  ip_hash: string | null;
  accepted_at: string;
};

type CreatorTables = {
  creator_applications: Table<CreatorApplicationRow>;
  creator_application_events: Table<CreatorApplicationEventRow>;
  creators: Table<CreatorRow>;
  creator_account_events: Table<CreatorAccountEventRow>;
  creator_terms_versions: Table<CreatorTermsVersionRow>;
  creator_terms_acceptances: Table<CreatorTermsAcceptanceRow>;
};

type CreatorFunctions = {
  submit_creator_application: { Args: { payload: Json; submission_key: string }; Returns: string };
  track_creator_application: {
    Args: { p_reference: string; p_email: string; submission_key: string; ip_hash: string | null };
    Returns: Json;
  };
  creator_sign_in_allowed: { Args: { p_email: string; submission_key: string }; Returns: boolean };
  creator_claim_account: { Args: never; Returns: string };
  my_creator_access: { Args: never; Returns: Json };
  creator_accept_terms: {
    Args: { p_version: string; p_locale: string; p_text_sha256: string; p_ip_hash: string | null };
    Returns: undefined;
  };
  creator_update_profile: {
    Args: { p_display_name: string; p_slug: string | null; p_bio: string | null; p_social_links: Json };
    Returns: undefined;
  };
  review_creator_application: {
    Args: { p_id: string; p_action: "start_review" | "approve" | "reject"; p_reason?: string | null };
    Returns: CreatorApplicationStatus;
  };
  set_creator_status: {
    Args: { p_creator: string; p_status: CreatorAccountStatus; p_reason?: string | null };
    Returns: undefined;
  };
  publish_creator_terms: { Args: { p_version: string }; Returns: undefined };
  // Shop (migration 20261206100000_creators_shop.sql). Payloads are parsed in shop-schema.ts.
  shop_creators: { Args: never; Returns: Json };
  shop_products: { Args: { p_limit?: number }; Returns: Json };
  shop_creator: { Args: { p_slug: string }; Returns: Json };
  shop_product: { Args: { p_creator_slug: string; p_product_slug: string }; Returns: Json };
  shop_slugs: { Args: never; Returns: Json };
  shop_cart_quote: { Args: { p_items: Json }; Returns: Json };
  record_creator_link_click: { Args: { p_code: string; p_ip_hash: string | null; submission_key: string }; Returns: Json };
  creator_shop_overview: { Args: never; Returns: Json };
};

type PublicSchema = Database["public"];

export type CreatorsDatabase = Omit<Database, "public"> & {
  public: Omit<PublicSchema, "Tables" | "Functions" | "Enums"> & {
    Tables: PublicSchema["Tables"] & CreatorTables;
    Functions: PublicSchema["Functions"] & CreatorFunctions;
    Enums: PublicSchema["Enums"] & {
      creator_application_status: CreatorApplicationStatus;
      creator_account_status: CreatorAccountStatus;
    };
  };
};

export type CreatorsClient = SupabaseClient<CreatorsDatabase>;

/** View a generated-type client with the creator tables/RPCs added (types only, no runtime change). */
export function asCreatorsClient(client: SupabaseClient<Database>): CreatorsClient {
  return client as unknown as CreatorsClient;
}
