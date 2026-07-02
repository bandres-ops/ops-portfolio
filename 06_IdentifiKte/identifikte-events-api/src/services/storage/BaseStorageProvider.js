class BaseStorageProvider {
  /**
   * Subir un archivo al proveedor de almacenamiento
   * @param {Object} file - Archivo proveniente de multer (req.file)
   * @param {string} destinationPath - Path destino (ej. 'uploads/image.png')
   * @returns {Promise<string>} - URL o path del archivo subido
   */
  async upload(file, destinationPath) {
    throw new Error('upload() not implemented');
  }

  /**
   * Obtener un Stream de lectura del archivo (para descargar o mostrar)
   * @param {string} filePath - Path del archivo guardado
   * @returns {Promise<ReadableStream>}
   */
  async getStream(filePath) {
    throw new Error('getStream() not implemented');
  }

  /**
   * Eliminar un archivo
   * @param {string} filePath 
   */
  async delete(filePath) {
    throw new Error('delete() not implemented');
  }
}

module.exports = BaseStorageProvider;
