# Pick a kind, we pick the brand

Built 2027-01-01 (REQ-053, platform REQ-148; migrations 0207 and 0208).

Investor update: A customer who just wants a T-shirt or a hoodie picks the kind and sees the lowest price at once. We pick the brand.

- Every kind of garment has one product called our pick, on the site and in the app. It follows the garment that costs us least.
- The price shows first, and it is ordered like any product.
- A kind with nothing left to sell is not shown, and an Admin gets one To do.
- Change record: `docs/changes/2027-01-01-0207_by_category.md`.
