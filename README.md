# LumosStore — Role-Based E-Commerce Platform

A full-stack MERN (MongoDB, Express, React, Node.js) role-based e-commerce web application supporting strict backend RBAC (`Admin`, `Sales Person`, `User`), Cloudinary direct image uploads, persistent Wishlist & Cart management, and Razorpay Test Mode checkout with server-side HMAC-SHA256 signature verification.

---

## Live Deployment URLs

> Replace the placeholders below immediately after deploying to Render and Vercel.

- **Live Frontend (Vercel):** `https://<your-vercel-app>.vercel.app`
- **Live Backend (Render):** `https://<your-render-service>.onrender.com`
- **Backend Health Check:** `https://<your-render-service>.onrender.com/api/health`

---

## Tech Stack

- **Frontend:** React 19, Vite, Tailwind CSS v4, React Router v7, Axios, Lucide Icons
- **Backend:** Node.js, Express, Mongoose ODM, JWT (`jsonwebtoken`), `bcryptjs`, Helmet, CORS, Multer (memory storage)
- **Database:** MongoDB (MongoDB Atlas for production; MongoDB 8.2 for local testing)
- **Media Storage:** Cloudinary (stores returned `secure_url` and `public_id` in MongoDB; no raw files written to server disk)
- **Payments:** Razorpay Test Mode (`orders.create` + HMAC-SHA256 signature verification)
- **Deployment:** Render (Backend) + Vercel (Frontend)

---

## Project Structure

```text
lumos-ecommerce/
├── .gitignore
├── README.md
├── IMPLEMENTATION_REPORT.md
├── backend/
│   ├── .env.example
│   ├── render.yaml
│   ├── package.json
│   ├── src/
│   │   ├── app.js
│   │   ├── server.js
│   │   ├── config/          # db.js, cloudinary.js, razorpay.js
│   │   ├── models/          # User, Product, Cart, Wishlist, Order
│   │   ├── middleware/      # authMiddleware, roleMiddleware, uploadMiddleware, errorMiddleware
│   │   ├── controllers/     # auth, product, wishlist, cart, order, admin
│   │   ├── routes/          # REST endpoints per domain
│   │   ├── utils/           # ApiError, asyncHandler, queryHelpers, token
│   │   └── scripts/seed.js  # Idempotent demo seed script
│   └── tests/               # Unit + isolated MongoDB RBAC/API tests
└── frontend/
    ├── .env.example
    ├── vercel.json
    ├── package.json
    └── src/
        ├── api/             # Axios client with Bearer token interceptor
        ├── context/         # AuthContext, StoreContext, ToastContext
        ├── components/      # Navbar, ProductCard, ProductFormModal, ProtectedRoute, Pagination
        ├── pages/           # Storefront, Detail, Auth, Wishlist, Cart, Orders, Sales & Admin Dashboards
        └── utils/           # Currency/date formatters & dynamic Razorpay Checkout loader
```

---

## Roles & Backend Permissions

All permissions are enforced on the Express backend using JWT authentication (`protect`), role checks (`authorizeRoles`), and ownership checks (`ensureProductOwnership`).

| Role | Permissions |
| :--- | :--- |
| **Admin** | Manage all products across sellers, manage users & assign roles, view/update all orders, view aggregated sales stats summary. |
| **Sales Person** | Create, edit, and delete **only their own** products (`403` on other sellers' products); view orders filtered to **only their own** items. |
| **User** | Browse, search, filter, and sort products; manage persistent Wishlist & Cart; complete Razorpay checkout; view own order history. |

---

## Environment Variables

Copy `.env.example` into `.env` inside both `backend/` and `frontend/` (never commit `.env` files).

### Backend (`backend/.env.example`)

| Key | Description |
| :--- | :--- |
| `PORT` | Backend server port (`5000` locally) |
| `NODE_ENV` | `development` or `production` |
| `MONGODB_URI` | MongoDB connection string (MongoDB Atlas URI) |
| `JWT_SECRET` | Long random string used to sign JWT tokens |
| `JWT_EXPIRES_IN` | Token lifetime (e.g., `7d`) |
| `CLIENT_URL` | Allowed frontend origin(s), comma-separated for CORS |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret |
| `RAZORPAY_KEY_ID` | Razorpay Test Mode Key ID (`rzp_test_...`) |
| `RAZORPAY_KEY_SECRET` | Razorpay Test Mode Key Secret |

### Frontend (`frontend/.env.example`)

| Key | Description |
| :--- | :--- |
| `VITE_API_URL` | Backend API base URL (e.g., `http://localhost:5000/api`) |
| `VITE_RAZORPAY_KEY_ID` | Razorpay Test Mode Key ID (`rzp_test_...`) |

---

## Local Setup & Installation

1. **Install Backend Dependencies:**
   ```bash
   cd backend
   npm install
   cp .env.example .env
   ```
   Fill in `MONGODB_URI`, `JWT_SECRET`, Cloudinary credentials, and Razorpay Test credentials in `backend/.env`.

2. **Seed Demo Accounts & Sample Products (optional):**
   ```bash
   npm run seed
   ```

3. **Run Backend Server & Tests:**
   ```bash
   npm run dev      # Starts Express API on http://localhost:5000
   npm test         # Runs unit + API/RBAC integration tests
   ```

4. **Install & Run Frontend:**
   ```bash
   cd ../frontend
   npm install
   cp .env.example .env
   npm run dev      # Starts Vite dev server on http://localhost:5173
   ```

---

## Test Login Credentials (Seeded Roles)

> Run `npm run seed` inside `backend/` against your database to create these demo accounts. Override defaults via `SEED_*` keys in `.env` if needed.

| Role | Email | Default Seed Password |
| :--- | :--- | :--- |
| **Admin** | `admin@example.com` | `Admin@1234` |
| **Sales Person (1)** | `sales@example.com` | `Sales@1234` |
| **Sales Person (2)** | `sales2@example.com` | `Sales2@1234` |
| **User (Shopper)** | `user@example.com` | `User@1234` |

---

## Screenshots

> Add 2–3 screenshots of the running application (Storefront Catalog, Cart + Razorpay Checkout, and Admin/Sales Dashboard) under `docs/screenshots/` after deploying or running locally.

- Storefront & Search Filters: `docs/screenshots/storefront.png`
- Cart & Razorpay Test Checkout: `docs/screenshots/checkout.png`
- Admin / Sales Role Dashboard: `docs/screenshots/dashboard.png`

---

## Feature Completion Summary

| Feature | What Was Implemented & How It Works | Assumptions / Limitations |
| :--- | :--- | :--- |
| **Authentication** | `POST /api/auth/register` & `/login` with `bcryptjs` password hashing (`select: false`) and JWT issuance. Public register always forces `role: 'user'` to block privilege escalation. | Demo `admin` and `sales` accounts are created via `seed.js` or promoted by an Admin. |
| **Role-Based Access** | Backend `protect` verifies JWT + loads fresh user role from MongoDB; `authorizeRoles` restricts routes; `ensureProductOwnership` blocks Sales Persons from modifying another seller's items (`403`). | UI hides unauthorized controls for clarity, while backend remains the source of truth. |
| **Product CRUD & Cloudinary** | Paginated DB-level search (`keyword`, `category`, `minPrice`, `maxPrice`, `sort`). Multer memory buffer streams directly to Cloudinary; only `imageUrl` & `imagePublicId` are saved in MongoDB. | Requires valid Cloudinary credentials in `.env` for live uploads. |
| **Wishlist & Cart** | Persistent MongoDB collections per user (`$addToSet`/`$pull` for wishlist; stock-checked quantity updates, item removal, and live item count badge in navbar). | Stock availability is re-validated both on cart update and at checkout. |
| **Razorpay Checkout** | Backend computes order total strictly from DB cart, calls `razorpay.orders.create`, and verifies `razorpay_signature` via HMAC-SHA256 (`crypto.timingSafeEqual`) before atomically decrementing stock, creating the Order, and clearing the cart. | Requires Razorpay Test Mode keys (`rzp_test_...`). Uses official Test Mode without real money. |
| **Order History & Role Dashboards** | Users view paginated past orders; Sales Persons view aggregation-filtered order items belonging strictly to them; Admin views sales stats summary, manages all products, updates order statuses, and updates user roles. | Admin cannot remove their own `admin` role to prevent accidental lockout. |
| **Deployment** | Render blueprint (`backend/render.yaml`) with `/api/health` + Vercel SPA rewrite (`frontend/vercel.json`) and comma-separated CORS origins (`CLIENT_URL`). | Render free tier services spin down on inactivity (~30–50s cold start on first wake). |
