const paymentWebhookRepository = require('../../repositories/paymentWebhookRepository');
const findWebhookSeller = async ({ sellerUserId, client, tokenOrganizationId }) => {
  const mpUserId = sellerUserId;
  let sellerId = null;
  if (mpUserId) {
    const tokenRes = await paymentWebhookRepository.findSellerByUserId(client, [String(mpUserId)]);
    if (tokenRes.rows.length > 0) {
      tokenOrganizationId = tokenRes.rows[0].organization_id;
      sellerId = String(tokenRes.rows[0].mp_user_id);
    }
  }
  return { sellerId, tokenOrganizationId };
};
module.exports = { findWebhookSeller };
