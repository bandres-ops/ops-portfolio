const express = require('express');
const { requireRole } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validateRequest');
const schema = require('../validation/commissionPaymentSchemas');
const controller = require('../controllers/commissionPaymentController');
const { uploadMiddleware, validateMagicBytes, uploadToCloud } = require('../middleware/upload');

const superadmin = express.Router();
const privateResponse = (_req, res, next) => { res.set('Cache-Control', 'private, no-store'); res.vary('Authorization'); next(); };
superadmin.use(privateResponse);
superadmin.use(requireRole('superadmin'));
superadmin.get('/', validateRequest({ query: schema.organizationQuery }), controller.list);
superadmin.post('/', validateRequest({ body: schema.body }), controller.report);
superadmin.post('/:id/confirm', validateRequest({ params: schema.params, body: schema.decision }), controller.decide('confirmed'));
superadmin.post('/:id/reject', validateRequest({ params: schema.params, body: schema.decision }), controller.decide('rejected'));
superadmin.post('/:id/reverse', validateRequest({ params: schema.params, body: schema.decision }), controller.decide('reversed'));
superadmin.post('/:id/receipt', validateRequest({ params: schema.params, query: schema.organizationQuery }),
  uploadMiddleware.single('file'), validateMagicBytes, uploadToCloud, controller.attach);
superadmin.get('/:id/receipt', validateRequest({ params: schema.params, query: schema.organizationQuery }), controller.access);
superadmin.get('/:id/history', validateRequest({ params: schema.params, query: schema.organizationQuery }), controller.history);

const organization = express.Router();
organization.use(privateResponse);
organization.use(requireRole('owner', 'admin'));
organization.get('/', validateRequest({ query: schema.ownQuery }), controller.list);
organization.get('/:id/receipt', validateRequest({ params: schema.params, query: schema.ownQuery }), controller.access);
organization.get('/:id/history', validateRequest({ params: schema.params, query: schema.ownQuery }), controller.history);
module.exports = { superadmin, organization };
