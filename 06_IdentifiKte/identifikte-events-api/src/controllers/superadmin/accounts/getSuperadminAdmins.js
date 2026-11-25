const {
  executeGetSuperadminAdmins,
} = require('../../../services/superadmin/operations/getSuperadminAdmins.js');
const getSuperadminAdmins = async (req, res, next) =>
  executeGetSuperadminAdmins(req, {
    reply: (body, status) => (status === undefined ? res.json(body) : res.status(status).json(body)),
    fail: next,
  });
module.exports = { getSuperadminAdmins };
