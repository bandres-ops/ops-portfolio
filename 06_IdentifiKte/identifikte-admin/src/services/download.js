const getFilenameFromDisposition = (headerValue) => {
  if (!headerValue) return '';

  const match = /filename\*=UTF-8''([^;]+)|filename="([^"]+)"/i.exec(headerValue);
  const raw = match?.[1] || match?.[2];
  if (!raw) return '';

  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
};

export const downloadResponseFile = (response, fallbackName = 'export') => {
  const blob = new Blob([response.data], { type: response.headers?.['content-type'] || 'application/octet-stream' });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = getFilenameFromDisposition(response.headers?.['content-disposition']) || fallbackName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
};
