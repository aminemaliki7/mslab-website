-- ═══════════════════════════════════════════════════════════════════════════════
-- Item barcodes — sale scanner (ADR-030, docs/BUSINESS_MANAGEMENT.md §"Scanner")
--
-- An item may carry the barcode printed by its manufacturer (EAN-13 / UPC on books and
-- stationery, ISBN, Code 128…). The phone scanner matches a scanned value against this barcode
-- first, then against the item reference (SKU) printed on MSLAB's own labels.
--
--  * Optional, descriptive column: editable through the existing business_products RLS update
--    policy (business.products.manage) like name or price. Not in the protected-column guard.
--  * Printable ASCII without spaces, 3–64 characters (covers EAN/UPC/ISBN/Code 128/QR text).
--  * Unique among items (archived ones included: clear the barcode before reusing it), so a scan
--    never matches two items.
--
-- Additive only: one nullable column and one index, no data rewritten. Apply only with the
-- owner's explicit approval.
-- ═══════════════════════════════════════════════════════════════════════════════

alter table public.business_products
  add column barcode text check (barcode ~ '^[!-~]{3,64}$');

comment on column public.business_products.barcode is 'Manufacturer barcode (EAN/UPC/ISBN/Code 128…) read by the sale scanner (ADR-030). Unique; optional.';

create unique index business_products_barcode_idx on public.business_products (barcode) where barcode is not null;
