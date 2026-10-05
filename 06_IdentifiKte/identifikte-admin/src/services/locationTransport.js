const statusOf = (value) => value?.status ?? value?.response?.status ?? null;

const locationError = (status) => {
  const error = new Error(`Location request failed with ${status}`);
  error.status = status;
  return error;
};

const assertSuccessfulResponse = (response) => {
  const status = statusOf(response);
  if (status != null && (status < 200 || status >= 300)) throw locationError(status);
  return response;
};

export const postNativeLocationWithAuth = async ({
  post,
  refresh,
  getToken,
  url,
  ping,
}) => {
  const send = (token) => post({
    url,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    data: ping,
    responseType: 'json',
  });

  let response;
  try {
    response = assertSuccessfulResponse(await send(getToken()));
  } catch (error) {
    if (statusOf(error) !== 401) throw error;
    let session;
    try {
      session = await refresh();
    } catch (refreshError) {
      const refreshStatus = statusOf(refreshError);
      if (refreshError?.authFailure || (refreshStatus >= 400 && refreshStatus < 500)) {
        throw locationError(refreshStatus === 403 ? 403 : 401);
      }
      throw refreshError;
    }
    const refreshedToken = session?.accessToken || getToken();
    if (!refreshedToken) throw locationError(401);
    try {
      response = assertSuccessfulResponse(await send(refreshedToken));
    } catch (retryError) {
      if (statusOf(retryError) != null) throw locationError(statusOf(retryError));
      throw retryError;
    }
  }
  return response;
};
