# Implementation Report — LumosStore Role-Based E-Commerce Platform

**Candidate:** Umang Kanzariya  
**Assessment:** Full Stack Developer Internship (One-Day / Two-Day Task)  
**GitHub Repository:** `https://github.com/UmangKanzariya/lumos-ecommerce`  
**Live Frontend (Vercel):** `https://lumos-ecommerce-4e3o.vercel.app`  
**Live Backend (Render):** `https://lumos-ecommerce.onrender.com`  
**Stack:** MongoDB (Mongoose), Express.js, React (Vite + Tailwind CSS), Node.js, Cloudinary, Razorpay (Test Mode)

---

## 1. Completed Features & Implementation Details

### 1.1 Database Schema Design (`backend/src/models/`)
- **User (`User.js`)**: Stores `name`, unique lowercase `email`, `bcryptjs`-hashed `password` (`select: false`), and `role` (`admin | sales | user`) with an index on `{ role: 1, createdAt: -1 }`.
- **Product (`Product.js`)**: Stores `name`, `description`, `price`, `category`, integer `stock`, `imageUrl`, `imagePublicId`, and `seller` (`ObjectId` ref `User`), indexed on `{ category: 1, price: 1 }` and `{ seller: 1, createdAt: -1 }`.
- **Cart (`Cart.js`) & Wishlist (`Wishlist.js`)**: One document per user (`user` unique index) holding item references/quantities and wishlisted product IDs.
- **Order (`Order.js`)**: Stores buyer ref, immutable item snapshots (`product`, `seller`, `name`, `price`, `imageUrl`, `quantity`), server-calculated `totalAmount`, `shippingAddress`, `paymentStatus`, `orderStatus`, and unique `razorpayOrderId`.

### 1.2 Authentication & Backend Role-Based Access Control (RBAC)
- Passwords are never stored or returned in plain text; `User` hashes passwords via a `pre('save')` hook using `bcryptjs`.
- `protect` middleware validates the Bearer JWT and fetches the latest user record from MongoDB so role updates or deletions apply immediately.
- `authorizeRoles(...roles)` returns `403 Forbidden` for unauthorized roles at the API layer.
- Public `POST /api/auth/register` hardcodes `role: 'user'` regardless of payload input to eliminate self-elevation risks.

### 1.3 Product CRUD, DB Filtering & Cloudinary Uploads
- `GET /api/products` performs MongoDB-level filtering (`keyword` regex with escaped special chars, `category`, `minPrice`, `maxPrice`), sorting, and pagination (`Promise.all` for `find` + `countDocuments`).
- `POST`, `PUT`, and `DELETE` on `/api/products` restrict access to `admin` and `sales`. `ensureProductOwnership` enforces that a `sales` user can modify or delete only products where `product.seller === req.user._id`, while `admin` can manage any product.
- Images are parsed into memory via `multer` (5MB limit, JPEG/PNG/WEBP filter) and streamed directly to Cloudinary (`uploadImageBuffer`). Old Cloudinary assets are removed on product update/delete, and failed DB writes trigger cleanup of newly uploaded images.

### 1.4 Wishlist, Cart & Razorpay Test Mode Checkout
- Cart routes enforce stock bounds (`product.stock >= quantity`) on add and update.
- `POST /api/orders/create-razorpay-order` reads cart items directly from MongoDB and computes `totalAmount` on the server (ignoring client-supplied amounts) before creating a Razorpay order in paise.
- `POST /api/orders/verify-payment` computes the expected HMAC-SHA256 digest of `${razorpay_order_id}|${razorpay_payment_id}` with `RAZORPAY_KEY_SECRET` and compares using `crypto.timingSafeEqual`. Tampered callbacks return `400` without creating orders or clearing carts.
- On valid payment verification, stock is atomically decremented per item with rollback protection if any concurrent request depletes stock, the order is persisted (with `razorpayOrderId` idempotency), and the user's cart is cleared.

### 1.5 Order History & Role Dashboards
- **User (`/orders`)**: Paginated order history showing payment reference, status, shipping summary, and items.
- **Sales Person (`/sales`)**: Manages only their own products and views `/api/orders/sales-orders`, which uses a MongoDB aggregation pipeline (`$match`, `$facet`, `$lookup`, `$filter`, `$reduce`) so each seller sees only their own items and share of multi-seller orders.
- **Admin (`/admin`)**: Uses MongoDB aggregations (`/api/admin/stats`) for total revenue, order counts, and user breakdowns; manages all orders, all products, and user roles (`/api/admin/users/:id/role`) with a guard preventing self-demotion.

---

## 2. Challenges Faced & Solutions

1. **Cross-Seller Order Isolation Without N+1 Queries**
   - *Challenge:* An order can contain products from multiple sellers, so a Sales Person querying orders must not see other sellers' items or totals, without fetching all orders into Node.js memory.
   - *Solution:* Implemented a single MongoDB aggregation pipeline (`$match` on `items.seller`, `$facet` for pagination + count, `$lookup` for buyer info, and `$filter`/`$reduce` to project only the requesting seller's items and subtotal).
2. **Preventing Duplicate Orders & Stock Overselling on Payment Callback**
   - *Challenge:* Retrying `verify-payment` or concurrent checkouts on the last unit in stock could duplicate orders or drive stock negative.
   - *Solution:* Added unique index + idempotency check on `razorpayOrderId`, and atomic conditional stock decrements (`stock: { $gte: qty }`) with compensating rollback if any item fails.
3. **Orphan Cloudinary Images on Validation/DB Errors**
   - *Challenge:* Uploading an image to Cloudinary before saving the MongoDB document can leave unused assets if Mongoose validation fails.
   - *Solution:* Wrapped `Product.create`/`save` in `try/catch` and called `deleteImageAsset` on failure, as well as deleting previous images upon replacement or product deletion.

---

## 3. Pending Features / Known Limitations

- **External Live Service Credentials Required at Deployment:** Cloudinary direct uploads and Razorpay Test Mode checkout require active `CLOUDINARY_*` and `RAZORPAY_*` keys in `backend/.env` / Render environment variables. Automated backend tests verify routing, RBAC, DB queries, and real HMAC-SHA256 signature validation using mocked external SDK calls against an ephemeral MongoDB instance.
- **Render Free Tier Cold Start:** Free Render web services sleep after 15 minutes of inactivity; the first API call after idle may take ~30–50 seconds (handled on the frontend with loading skeletons and a 45s Axios timeout).
- **Order Cancellation Restocking:** Admin status updates support changing status to `cancelled`, though automatic refund/restocking workflows are outside the current scope.

---

## 4. Test Credentials (After Running `npm run seed`)

| Role | Email | Default Seed Password |
| :--- | :--- | :--- |
| **Admin** | `admin@example.com` | `Admin@1234` |
| **Sales Person** | `sales@example.com` | `Sales@1234` |
| **User** | `user@example.com` | `User@1234` |
