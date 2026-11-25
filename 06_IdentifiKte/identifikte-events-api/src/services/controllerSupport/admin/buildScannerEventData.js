const buildScannerEventData = (eventRow) => ({
  event: {
    id: eventRow.id,
    name: eventRow.name,
    branding: { logoUrl: eventRow.settings?.logo_url, imageUrl: eventRow.settings?.coverUrl },
  },
  organization: {
    id: eventRow.org_id,
    name: eventRow.org_name,
    logoUrl: eventRow.org_branding?.logo_url,
  },
});
module.exports = { buildScannerEventData };
