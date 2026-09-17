const assertDistinctJwtSecrets = ({ accessSecret, refreshSecret }) => {
  if (accessSecret === refreshSecret) {
    throw new Error('JWT access and refresh secrets must be distinct');
  }
};

module.exports = { assertDistinctJwtSecrets };
