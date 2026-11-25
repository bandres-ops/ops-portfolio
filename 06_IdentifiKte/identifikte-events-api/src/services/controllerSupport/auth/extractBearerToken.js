const extractBearerToken = (header) => {
  if (!header) return null;
  const [scheme, token] = header.split(' ');
  return scheme === 'Bearer' ? token : null;
};
module.exports = { extractBearerToken };
