const { AppError } = require('../../../middleware/errorHandler');
const uploadEventLogo = async (req, res, next) => {
  try {
    if (!req.file) {
      throw new AppError('No se proporcionó ningún archivo', 400, 'BAD_REQUEST');
    }

    const { createStoredFile, CLASSIFICATIONS } = require('../../../services/storedFileService');
    await createStoredFile({
      organizationId: req.user.organizationId,
      eventId: req.params.eventId,
      storageProvider: req.file.storageProvider || (process.env.STORAGE_PROVIDER || 'local').toLowerCase(),
      objectKey: req.file.storageKey,
      classification: CLASSIFICATIONS.PUBLIC_ASSET,
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
      createdBy: req.user.id,
    });
    req.file.storagePersisted = true;

    const fileUrl = req.file.publicUrl || `/uploads/${req.file.filename}`;

    res.json({
      success: true,
      data: {
        url: fileUrl,
      },
    });
  } catch (err) {
    next(err);
  }
};
module.exports = { uploadEventLogo };
