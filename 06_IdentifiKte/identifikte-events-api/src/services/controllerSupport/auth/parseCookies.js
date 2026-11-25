const parseCookies = (cookieHeader = '') =>
  cookieHeader.split(';').reduce((acc, part) => {
    const [rawName, ...rawValueParts] = part.trim().split('=');
    if (!rawName) return acc;
    const rawValue = rawValueParts.join('=');
    if (!rawValue) return acc;
    acc[rawName] = decodeURIComponent(rawValue);
    return acc;
  }, {});
module.exports = { parseCookies };
