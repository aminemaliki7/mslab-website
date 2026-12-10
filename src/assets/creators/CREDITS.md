# MSLAB Creators — illustrative photos

Supplied by the owner on 2026-12-05 (`MSLAB_Creators_15_Photos.zip`, 15 WebP files cut from one
contact sheet). The owner's README describes them as **original AI-generated illustrative
assets**: not photographs of MSLAB inventory, not Threadless or Gelato photographs, and the
graphic designs on them are not attributed to real creators.

Processing: slivers of the neighbouring contact-sheet cells were trimmed from the edges
(white gutters and parts of other photos). Those trimmed originals (about 300 × 330 px) are kept
in `design/creators-photos/originals`. The files here are built from them by
`scripts/build-creator-photos.mjs` (owner request 2026-12-05: no faces, sharper): photos of
people are cut from below the chin in the 4:5 tile shape, and every photo is cleaned of
enlarged to 1000 px wide (served at next/image quality 90). Since 2026-12-05 the enlargement
comes from the AI-upscaled crops in `design/creators-photos/upscaled` (Real-ESRGAN, model
realesrgan-x4plus, 4×, run locally with the owner's OK; command in the script header).

Use: on 2026-12-05 the owner approved these photos for the website even though they are
AI-generated, and asked for them to replace every earlier picture in the MSLAB Creators section
(registered in `src/config/creator-photos.ts`). Still:

- Never present a design shown here as a real creator's work.
- Since 2026-12-05, ten of them (the T-shirts, hoodies, mug and tote) are sold as MSLAB's own
  products in the house store "MSLAB Originals" (copies in `public/shop/mslab-originals/`,
  docs/CREATOR_SHOP_PROPOSAL.md §11); they are no longer lent to other products (`productPhoto`).
- Product photos (owner decision 2026-12-05): a creator product without an approved mockup is
  shown with a photo of its product type (`productPhoto`). The product page must label it as an
  illustrative photo and also show the creator's design on the live preview.

Cleanup 2026-12-10 (docs/PROJECT_CLEANUP_AUDIT.md, A1 #4): the five photos the site never imported
(`mens-graphic-tee-02`, `mens-graphic-tee-04`, `womens-graphic-tee-02`, `womens-graphic-tee-04`,
`printed-cap-04`) were removed from this folder. The four T-shirts still exist as house-store photos in
`public/shop/mslab-originals/`, and every original stays in `design/creators-photos/`.
`scripts/build-creator-photos.mjs` writes all fifteen again if it is re-run: delete the unused ones afterwards.

| File | Shows |
|---|---|
| `mens-graphic-tee-01.webp` | Man, cream tee, sunset-over-waves print |
| `mens-hoodie-03.webp` | Man, sage hoodie, small mountain chest print |
| `mens-sweatshirt-05.webp` | Man, charcoal sweatshirt, small globe chest print |
| `womens-graphic-tee-01.webp` | Woman, white tee, pink flowers |
| `womens-hoodie-03.webp` | Woman, cream hoodie, small sun chest print |
| `womens-sweatshirt-05.webp` | Woman, black sweatshirt, small daisy |
| `folded-printed-apparel-05.webp` | Four folded printed tees |
| `printed-cushion-03.webp` | Cushion, leaf and sun print |
| `printed-mug-02.webp` | White mug, wave print |
| `printed-tote-bag-01.webp` | Canvas tote, mountains and sun |
