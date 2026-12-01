import { fileURLToPath } from 'node:url';

export const sharedCardAliases = {
  '@identifikte/card-artwork': fileURLToPath(new URL('../shared/cardArtwork.cjs', import.meta.url)),
  '@identifikte/card-geometry': fileURLToPath(new URL('../shared/cardLayoutGeometry.cjs', import.meta.url)),
  '@identifikte/card-data': fileURLToPath(new URL('../shared/cardData.cjs', import.meta.url)),
};
