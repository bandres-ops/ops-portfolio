/**
 * @typedef {Object} ValidationOptions
 * @property {number} [maxSizeMB] - Maximum file size in MB
 * @property {string[]} [allowedMimeTypes] - Allowed MIME types (e.g., ['image/jpeg', 'image/png'])
 * @property {string[]} [allowedExtensions] - Allowed extensions (e.g., ['.jpg', '.png'])
 */

/**
 * Validates a file against specified options.
 * @param {File} file 
 * @param {ValidationOptions} options 
 * @returns {{isValid: boolean, error: string | null}}
 */
export function validateFile(file, options = {}) {
  if (!file) {
    return { isValid: false, error: 'No se ha seleccionado ningun archivo.' };
  }

  const { maxSizeMB, allowedMimeTypes, allowedExtensions } = options;

  if (maxSizeMB) {
    const fileSizeMB = file.size / (1024 * 1024);
    if (fileSizeMB > maxSizeMB) {
      return { 
        isValid: false, 
        error: `El archivo supera el tamano maximo permitido de ${maxSizeMB} MB.` 
      };
    }
  }

  if (allowedMimeTypes && allowedMimeTypes.length > 0) {
    const isMimeAllowed = allowedMimeTypes.some(type => {
      if (type.endsWith('/*')) {
        const baseType = type.split('/')[0];
        return file.type.startsWith(`${baseType}/`);
      }
      return file.type === type;
    });

    if (!isMimeAllowed) {
      return { 
        isValid: false, 
        error: 'El formato del archivo no esta permitido.' 
      };
    }
  }

  if (allowedExtensions && allowedExtensions.length > 0) {
    const fileName = file.name.toLowerCase();
    const hasValidExtension = allowedExtensions.some(ext => fileName.endsWith(ext.toLowerCase()));
    
    if (!hasValidExtension) {
      return { 
        isValid: false, 
        error: `La extension del archivo no es valida. Solo se permiten: ${allowedExtensions.join(', ')}` 
      };
    }
  }

  return { isValid: true, error: null };
}
