const crypto = require('crypto');

const checksum = (content) => crypto.createHash('sha256').update(content).digest('hex');

const assertMigrationChecksum = ({ version, storedChecksum, filesystemContent }) => {
  const filesystemChecksum = checksum(filesystemContent);
  if (storedChecksum !== filesystemChecksum) {
    throw new Error(
      `Migration checksum drift detected before rollback for ${version}. `
      + `Database checksum: ${storedChecksum}. Filesystem checksum: ${filesystemChecksum}. `
      + 'down.sql was not executed; use the explicit reconcile-checksum command.'
    );
  }
  return filesystemChecksum;
};

module.exports = { checksum, assertMigrationChecksum };
