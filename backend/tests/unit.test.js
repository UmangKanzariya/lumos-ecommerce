const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'unit_test_jwt_secret';

const { verifyRazorpaySignature } = require('../src/config/razorpay');
const { escapeRegex, parsePagination } = require('../src/utils/queryHelpers');
const { signAuthToken, verifyAuthToken } = require('../src/utils/token');

test('verifyRazorpaySignature validates authentic HMAC-SHA256 signatures', () => {
  const secret = 'rzp_test_secret_12345';
  const orderId = 'order_Test123';
  const paymentId = 'pay_Test456';
  const validSig = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  assert.equal(
    verifyRazorpaySignature(
      {
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSig,
      },
      secret
    ),
    true
  );

  assert.equal(
    verifyRazorpaySignature(
      {
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: 'tampered_signature_000',
      },
      secret
    ),
    false
  );

  assert.equal(
    verifyRazorpaySignature(
      {
        razorpay_order_id: orderId,
        razorpay_payment_id: 'pay_Other999',
        razorpay_signature: validSig,
      },
      secret
    ),
    false
  );
});

test('escapeRegex escapes regex metacharacters safely', () => {
  assert.equal(escapeRegex('a+b*(c)?[1]'), 'a\\+b\\*\\(c\\)\\?\\[1\\]');
});

test('parsePagination normalizes page and clamps limit', () => {
  assert.deepEqual(parsePagination({}, 12, 50), { page: 1, limit: 12, skip: 0 });
  assert.deepEqual(parsePagination({ page: '-3', limit: '999' }, 12, 50), {
    page: 1,
    limit: 50,
    skip: 0,
  });
  assert.deepEqual(parsePagination({ page: '3', limit: '10' }, 12, 50), {
    page: 3,
    limit: 10,
    skip: 20,
  });
});

test('signAuthToken and verifyAuthToken round-trip user payload', () => {
  const token = signAuthToken({ _id: '65f123456789abcdef012345', role: 'sales' });
  const decoded = verifyAuthToken(token);
  assert.equal(decoded.id, '65f123456789abcdef012345');
  assert.equal(decoded.role, 'sales');
});
