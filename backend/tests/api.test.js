const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const { spawn } = require('node:child_process');
const mongoose = require('mongoose');
const request = require('supertest');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'integration_test_jwt_secret_key';
process.env.RAZORPAY_KEY_ID = 'rzp_test_integration_id';
process.env.RAZORPAY_KEY_SECRET = 'rzp_test_integration_secret';
process.env.CLOUDINARY_CLOUD_NAME = 'test_cloud';
process.env.CLOUDINARY_API_KEY = 'test_key';
process.env.CLOUDINARY_API_SECRET = 'test_secret';

const cloudinaryService = require('../src/config/cloudinary');
const razorpayService = require('../src/config/razorpay');
const app = require('../src/app');
const { User } = require('../src/models/User');

function findMongodExecutable() {
  if (process.env.MONGOD_PATH && fs.existsSync(process.env.MONGOD_PATH)) {
    return process.env.MONGOD_PATH;
  }
  const candidates = [
    'C:\\Program Files\\MongoDB\\Server\\8.2\\bin\\mongod.exe',
    'C:\\Program Files\\MongoDB\\Server\\8.0\\bin\\mongod.exe',
    'C:\\Program Files\\MongoDB\\Server\\7.0\\bin\\mongod.exe',
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

async function waitForMongod(proc, port, stderrChunks, timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (proc.exitCode !== null) {
      throw new Error(
        `mongod exited early with code ${proc.exitCode}: ${Buffer.concat(stderrChunks).toString('utf8')}`
      );
    }
    const connected = await new Promise((resolve) => {
      const socket = net.createConnection({ host: '127.0.0.1', port }, () => {
        socket.end();
        resolve(true);
      });
      socket.on('error', () => resolve(false));
    });
    if (connected) return;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(
    `Timed out waiting for mongod on port ${port}. stderr: ${Buffer.concat(stderrChunks).toString('utf8')}`
  );
}

let mongodProcess = null;
let tempDbDir = null;

test.describe('LumosStore API, RBAC, Cart, and Razorpay Integration Tests', () => {
  let adminToken;
  let sales1Token;
  let sales2Token;
  let userToken;
  let userId;
  let sales1ProductId;
  let sales2ProductId;

  test.before(async () => {
    let mongoUri = process.env.MONGODB_TEST_URI;

    if (!mongoUri) {
      const mongodBin = findMongodExecutable();
      assert.ok(mongodBin, 'mongod.exe not found for isolated integration test run');
      const port = await getFreePort();
      const testTmpBase = process.env.TEST_MONGO_TMPDIR || path.resolve(__dirname, '../../.tmp-mongo-test');
      fs.mkdirSync(testTmpBase, { recursive: true });
      tempDbDir = fs.mkdtempSync(path.join(testTmpBase, 'run-'));
      const outputChunks = [];
      mongodProcess = spawn(
        mongodBin,
        ['--dbpath', tempDbDir, '--port', String(port), '--bind_ip', '127.0.0.1'],
        { stdio: ['ignore', 'pipe', 'pipe'] }
      );
      mongodProcess.stdout.on('data', (chunk) => outputChunks.push(chunk));
      mongodProcess.stderr.on('data', (chunk) => outputChunks.push(chunk));
      await waitForMongod(mongodProcess, port, outputChunks);
      mongoUri = `mongodb://127.0.0.1:${port}/lumos_test`;
    }

    await mongoose.connect(mongoUri);
    await mongoose.connection.dropDatabase();

    // Stub Cloudinary & Razorpay external network calls while keeping real validation/HMAC logic active
    let uploadCounter = 0;
    test.mock.method(cloudinaryService, 'uploadImageBuffer', async () => {
      uploadCounter += 1;
      return {
        imageUrl: `https://res.cloudinary.com/demo/image/upload/v1/lumos/test_${uploadCounter}.jpg`,
        imagePublicId: `lumos/test_${uploadCounter}`,
      };
    });
    test.mock.method(cloudinaryService, 'deleteImageAsset', async () => {});
    test.mock.method(razorpayService, 'getRazorpayClient', () => ({
      orders: {
        create: async ({ amount, currency }) => ({
          id: `order_mock_${Date.now()}`,
          amount,
          currency,
        }),
      },
    }));

    // Create seeded role users
    const [admin, s1, s2] = await Promise.all([
      User.create({
        name: 'Admin',
        email: 'admin@test.com',
        password: 'Password123!',
        role: 'admin',
      }),
      User.create({
        name: 'Seller One',
        email: 'sales1@test.com',
        password: 'Password123!',
        role: 'sales',
      }),
      User.create({
        name: 'Seller Two',
        email: 'sales2@test.com',
        password: 'Password123!',
        role: 'sales',
      }),
    ]);
    assert.ok(admin && s1 && s2);

    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@test.com', password: 'Password123!' });
    assert.equal(adminLogin.status, 200);
    adminToken = adminLogin.body.token;

    const s1Login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'sales1@test.com', password: 'Password123!' });
    assert.equal(s1Login.status, 200);
    sales1Token = s1Login.body.token;

    const s2Login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'sales2@test.com', password: 'Password123!' });
    assert.equal(s2Login.status, 200);
    sales2Token = s2Login.body.token;
  });

  test.after(async () => {
    await mongoose.disconnect().catch(() => {});
    if (mongodProcess && mongodProcess.exitCode === null) {
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, 4000);
        mongodProcess.once('exit', () => {
          clearTimeout(timer);
          resolve();
        });
        mongodProcess.kill();
      });
    }
    if (tempDbDir && fs.existsSync(tempDbDir)) {
      fs.rmSync(tempDbDir, { recursive: true, force: true });
      const parentDir = path.dirname(tempDbDir);
      if (fs.existsSync(parentDir) && fs.readdirSync(parentDir).length === 0) {
        fs.rmdirSync(parentDir);
      }
    }
  });

  test('health endpoint reports ok and connected DB', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
    assert.equal(res.body.database, 'connected');
  });

  test('public register ignores client-supplied admin role and hashes password', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Regular Shopper',
      email: 'shopper@test.com',
      password: 'UserPass123!',
      role: 'admin',
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.user.role, 'user');
    assert.equal(res.body.user.password, undefined);

    userToken = res.body.token;
    userId = res.body.user.id;

    const dbUser = await User.findById(userId).select('+password');
    assert.notEqual(dbUser.password, 'UserPass123!');
  });

  test('RBAC blocks user from creating products and blocks cross-seller edits/deletes', async () => {
    const fakeJpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);

    const userCreateRes = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${userToken}`)
      .field('name', 'Forbidden Item')
      .field('description', 'Should fail')
      .field('price', '100')
      .field('category', 'Electronics')
      .field('stock', '5')
      .attach('image', fakeJpg, { filename: 'item.jpg', contentType: 'image/jpeg' });
    assert.equal(userCreateRes.status, 403);

    const s1Create = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${sales1Token}`)
      .field('name', 'Pro Mechanical Keyboard')
      .field('description', 'Tactile keyboard')
      .field('price', '3000')
      .field('category', 'Electronics')
      .field('stock', '10')
      .attach('image', fakeJpg, { filename: 'kb.jpg', contentType: 'image/jpeg' });
    assert.equal(s1Create.status, 201);
    assert.match(s1Create.body.product.imageUrl, /^https:\/\/res\.cloudinary\.com/);
    sales1ProductId = s1Create.body.product._id;

    const s2Create = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${sales2Token}`)
      .field('name', 'Noise Cancelling Headphones')
      .field('description', 'Studio audio')
      .field('price', '5000')
      .field('category', 'Audio')
      .field('stock', '8')
      .attach('image', fakeJpg, { filename: 'hp.jpg', contentType: 'image/jpeg' });
    assert.equal(s2Create.status, 201);
    sales2ProductId = s2Create.body.product._id;

    // Sales 2 cannot edit or delete Sales 1's product
    const crossEdit = await request(app)
      .put(`/api/products/${sales1ProductId}`)
      .set('Authorization', `Bearer ${sales2Token}`)
      .send({ price: 999 });
    assert.equal(crossEdit.status, 403);

    const crossDelete = await request(app)
      .delete(`/api/products/${sales1ProductId}`)
      .set('Authorization', `Bearer ${sales2Token}`);
    assert.equal(crossDelete.status, 403);

    // Admin can update any product
    const adminEdit = await request(app)
      .put(`/api/products/${sales1ProductId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ price: 2999 });
    assert.equal(adminEdit.status, 200);
    assert.equal(adminEdit.body.product.price, 2999);
  });

  test('public product listing filters by keyword, category, and price range', async () => {
    const res = await request(app).get('/api/products').query({
      keyword: 'keyboard',
      category: 'Electronics',
      minPrice: 2000,
      maxPrice: 3500,
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.products.length, 1);
    assert.equal(res.body.products[0]._id, sales1ProductId);
  });

  test('wishlist and cart operations enforce stock and compute totals', async () => {
    const wishAdd = await request(app)
      .post(`/api/wishlist/${sales1ProductId}`)
      .set('Authorization', `Bearer ${userToken}`);
    assert.equal(wishAdd.status, 200);
    assert.equal(wishAdd.body.products.length, 1);

    const overStock = await request(app)
      .post('/api/cart')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ productId: sales1ProductId, quantity: 99 });
    assert.equal(overStock.status, 400);

    await request(app)
      .post('/api/cart')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ productId: sales1ProductId, quantity: 2 })
      .expect(200);

    const cartRes = await request(app)
      .post('/api/cart')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ productId: sales2ProductId, quantity: 1 });
    assert.equal(cartRes.status, 200);
    assert.equal(cartRes.body.cart.itemCount, 3);
    assert.equal(cartRes.body.cart.subtotal, 2999 * 2 + 5000);
  });

  test('Razorpay checkout verifies signature, prevents fake callbacks, creates order, and clears cart', async () => {
    const createRes = await request(app)
      .post('/api/orders/create-razorpay-order')
      .set('Authorization', `Bearer ${userToken}`);
    assert.equal(createRes.status, 200);
    assert.equal(createRes.body.amount, (2999 * 2 + 5000) * 100);

    // Upstream Razorpay 401 should map to 502 so user session is not invalidated
    const failingMock = test.mock.method(razorpayService, 'getRazorpayClient', () => ({
      orders: {
        create: async () => {
          const sdkErr = new Error();
          sdkErr.statusCode = 401;
          sdkErr.error = { code: 'BAD_REQUEST_ERROR', description: 'Authentication failed' };
          throw sdkErr;
        },
      },
    }));
    const gatewayErrRes = await request(app)
      .post('/api/orders/create-razorpay-order')
      .set('Authorization', `Bearer ${userToken}`);
    assert.equal(gatewayErrRes.status, 502);
    assert.match(gatewayErrRes.body.message, /Authentication failed/);
    failingMock.mock.restore();

    const shippingAddress = {
      fullName: 'Regular Shopper',
      phone: '9876543210',
      street: '101 Tech Park',
      city: 'Ahmedabad',
      state: 'Gujarat',
      postalCode: '380015',
    };

    // Fake signature must be rejected
    const fakeRes = await request(app)
      .post('/api/orders/verify-payment')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        razorpay_order_id: createRes.body.razorpayOrderId,
        razorpay_payment_id: 'pay_fake_001',
        razorpay_signature: 'invalid_signature',
        shippingAddress,
      });
    assert.equal(fakeRes.status, 400);

    // Valid signature succeeds
    const paymentId = 'pay_valid_001';
    const validSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(`${createRes.body.razorpayOrderId}|${paymentId}`)
      .digest('hex');

    const verifyRes = await request(app)
      .post('/api/orders/verify-payment')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        razorpay_order_id: createRes.body.razorpayOrderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSignature,
        shippingAddress,
      });
    assert.equal(verifyRes.status, 201);
    assert.equal(verifyRes.body.order.totalAmount, 2999 * 2 + 5000);

    // Idempotent duplicate callback must not create a second order or double-decrement stock
    const duplicateVerify = await request(app)
      .post('/api/orders/verify-payment')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        razorpay_order_id: createRes.body.razorpayOrderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSignature,
        shippingAddress,
      });
    assert.equal(duplicateVerify.status, 200);
    assert.equal(duplicateVerify.body.alreadyProcessed, true);

    // Buyer sees order in my-orders
    const myOrdersRes = await request(app)
      .get('/api/orders/my-orders')
      .set('Authorization', `Bearer ${userToken}`);
    assert.equal(myOrdersRes.status, 200);
    assert.equal(myOrdersRes.body.orders.length, 1);

    // Cart should now be empty and stock decremented once
    const cartAfter = await request(app)
      .get('/api/cart')
      .set('Authorization', `Bearer ${userToken}`);
    assert.equal(cartAfter.body.cart.itemCount, 0);

    const p1After = await request(app).get(`/api/products/${sales1ProductId}`);
    assert.equal(p1After.body.product.stock, 8);
  });

  test('sales person sees only their own order items and admin stats, status, & role updates work', async () => {
    const s1Orders = await request(app)
      .get('/api/orders/sales-orders')
      .set('Authorization', `Bearer ${sales1Token}`);
    assert.equal(s1Orders.status, 200);
    assert.equal(s1Orders.body.orders.length, 1);
    assert.equal(s1Orders.body.orders[0].items.length, 1);
    assert.equal(s1Orders.body.orders[0].sellerTotal, 2999 * 2);

    const s2Orders = await request(app)
      .get('/api/orders/sales-orders')
      .set('Authorization', `Bearer ${sales2Token}`);
    assert.equal(s2Orders.status, 200);
    assert.equal(s2Orders.body.orders[0].items.length, 1);
    assert.equal(s2Orders.body.orders[0].sellerTotal, 5000);

    // Non-admin blocked from admin endpoints
    const nonAdminStats = await request(app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${sales1Token}`);
    assert.equal(nonAdminStats.status, 403);

    // Admin stats accurate
    const statsRes = await request(app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(statsRes.status, 200);
    assert.equal(statsRes.body.stats.totalOrders, 1);
    assert.equal(statsRes.body.stats.totalSalesRevenue, 2999 * 2 + 5000);

    // Admin can list and update order status
    const adminOrders = await request(app)
      .get('/api/admin/orders')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(adminOrders.status, 200);
    const orderId = adminOrders.body.orders[0]._id;

    const statusUpdate = await request(app)
      .patch(`/api/admin/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ orderStatus: 'shipped' });
    assert.equal(statusUpdate.status, 200);
    assert.equal(statusUpdate.body.order.orderStatus, 'shipped');

    // Admin updates user role
    const promoteRes = await request(app)
      .patch(`/api/admin/users/${userId}/role`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'sales' });
    assert.equal(promoteRes.status, 200);
    assert.equal(promoteRes.body.user.role, 'sales');
  });
});
