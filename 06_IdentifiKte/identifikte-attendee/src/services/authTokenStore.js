let _accessToken = null;

export const setAccessToken = (token) => {
  _accessToken = token;
};

export const getAccessToken = () => {
  return _accessToken;
};

export const clearAccessToken = () => {
  _accessToken = null;
};
