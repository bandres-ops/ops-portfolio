const BaseStorageProvider = require('./BaseStorageProvider');
const fs = require('fs');
const path = require('path');

class LocalStorageProvider extends BaseStorageProvider {
  constructor() {
    super();
    this.baseDir = path.join(process.cwd(), 'uploads');
    if (!fs.existsSync(this.baseDir)) {
      fs.mkdirSync(this.baseDir, { recursive: true });
    }
  }

  async upload(file, destinationPath) {
    const finalPath = path.join(process.cwd(), destinationPath);
    
    // Si el archivo ya está en el destino, no hacemos nada (es como operaba antes multer)
    // Pero como ahora subimos a /tmp o dejamos que multer lo suba, y luego lo movemos:
    if (file.path !== finalPath) {
      fs.copyFileSync(file.path, finalPath);
    }
    
    return `/${destinationPath}`;
  }

  async getStream(filePath) {
    // filePath viene como "uploads/file.png"
    const absolutePath = path.join(process.cwd(), filePath);
    if (!fs.existsSync(absolutePath)) {
      throw new Error('File not found');
    }
    return fs.createReadStream(absolutePath);
  }

  async delete(filePath) {
    const absolutePath = path.join(process.cwd(), filePath);
    if (fs.existsSync(absolutePath)) {
      fs.unlinkSync(absolutePath);
    }
  }
}

module.exports = LocalStorageProvider;
