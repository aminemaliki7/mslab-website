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
  /** Null for the house store (MSLAB Originals, is_house). */
  application_id: string | null;
  is_house: boolean;
  /** Auth user of a real creator (= id); null for the house store. Generated column. */
  user_id: string | null;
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

// Designs (migration 20261207100000_creators_designs.sql).
export type CreatorDesignStatus = "submitted" | "under_review" | "approved" | "rejected";

export type CreatorDesignRow = {
  id: string;
  creator_id: string;
  slug: string;
  title: string;
  description: string | null;
  file_path: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  width: number | null;
  height: number | null;
  status: CreatorDesignStatus;
  status_reason: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type CreatorDesignRequestRow = {
  id: string;
  design_id: string;
  product_key: string;
  color_option_ids: string[];
  product_id: string | null;
  created_at: string;
};

export type CreatorProductRow = {
  id: string;
  creator_id: string;
  design_id: string | null;
  product_key: string;
  slug: string;
  title_fr: string;
  title_ar: string | null;
  title_en: string | null;
  description_fr: string | null;
  description_ar: string | null;
  description_en: string | null;
  status: string;
  published_revision_id: string | null;
  published_at: string | null;
  status_reason: string | null;
  created_at: string;
  updated_at: string;
};

export type CreatorProductRevisionRow = {
  id: string;
  product_id: string;
  number: number;
  design: Json;
  artwork_paths: string[];
  mockups: Json;
  submitted_at: string | null;
  created_at: string;
};

export type CreatorProductVariantRow = {
  id: string;
  revision_id: string;
  color_option_id: string | null;
  size_option_id: string | null;
  is_active: boolean;
  created_at: string;
};

export type CreatorLinkRow = {
  id: string;
  creator_id: string;
  product_id: string | null;
  design_id: string | null;
  code: string;
  is_active: boolean;
  created_at: string;
};

type CreatorTables = {
  creator_links: Table<CreatorLinkRow>;
  creator_designs: Table<CreatorDesignRow>;
  creator_design_requests: Table<CreatorDesignRequestRow>;
  creator_products: Table<CreatorProductRow>;
  creator_product_revisions: Table<CreatorProductRevisionRow>;
  creator_product_variants: Table<CreatorProductVariantRow>;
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
  // Designs (migration 20261207100000_creators_designs.sql).
  creator_submit_design: {
    Args: {
      p_title: string;
      p_description: string | null;
      p_slug: string;
      p_file_path: string;
      p_file_name: string;
      p_mime_type: string;
      p_size_bytes: number;
      p_width: number | null;
      p_height: number | null;
      p_products: Json;
    };
    Returns: Json;
  };
  review_creator_design: {
    Args: { p_id: string; p_action: "start_review" | "approve" | "reject"; p_reason?: string | null };
    Returns: CreatorDesignStatus;
  };
  publish_design_product: {
    Args: {
      p_request_id: string;
      p_title_fr: string;
      p_title_ar: string | null;
      p_title_en: string | null;
      p_description_fr: string | null;
      p_description_ar: string | null;
      p_description_en: string | null;
      p_mockups: Json;
      p_color_ids: string[];
      p_size_ids: string[];
    };
    Returns: string;
  };
  set_creator_product_status: { Args: { p_product: string; p_status: "published" | "paused" | "removed"; p_reason?: string | null }; Returns: undefined };
  shop_design: { Args: { p_creator_slug: string; p_design_slug: string }; Returns: Json };
  // Orders (migration 20261208100000_shop_house_store_orders.sql).
  submit_shop_order: { Args: { payload: Json; submission_key: string }; Returns: Json };
  // Print files (migration 20261209100000_order_print_files.sql).
  set_product_print_file: {
    Args: {
      p_product: string;
      p_file_path: string;
      p_file_name: string;
      p_mime_type: string;
      p_size_bytes: number;
      p_width: number | null;
      p_height: number | null;
    };
    Returns: Json;
  };
  sale_print_files: { Args: { p_sale: string }; Returns: Json };
};

type PublicSchema = Database["public"];

export type CreatorsDatabase = Omit<Database, "public"> & {
  public: Omit<PublicSchema, "Tables" | "Functions" | "Enums"> & {
    Tables: PublicSchema["Tables"] & CreatorTables;
    Functions: PublicSchema["Functions"] & CreatorFunctions;
    Enums: PublicSchema["Enums"] & {
      creator_application_status: CreatorApplicationStatus;
      creator_account_status: CreatorAccountStatus;
      creator_design_status: CreatorDesignStatus;
    };
  };
};

export type CreatorsClient = SupabaseClient<CreatorsDatabase>;

/** View a generated-type client with the creator tables/RPCs added (types only, no runtime change). */
export function asCreatorsClient(client: SupabaseClient<Database>): CreatorsClient {
  return client as unknown as CreatorsClient;
}
