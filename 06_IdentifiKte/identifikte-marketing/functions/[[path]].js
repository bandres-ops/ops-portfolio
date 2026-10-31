const ADMIN_ORIGIN = "https://admin.identifikte.app";

export async function onRequest(context) {
  const { request } = context;
  const incoming = new URL(request.url);

  // Keep the public page URL on identifikte.app while serving the event app
  // and its Vite-built assets from the admin deployment.
  const isPublicEvent = incoming.pathname.startsWith("/public/event/");
  const isAdminAsset = incoming.pathname.startsWith("/assets/");

  if (!isPublicEvent && !isAdminAsset) {
    return context.next();
  }

  const upstreamUrl = new URL(incoming.pathname + incoming.search, ADMIN_ORIGIN);
  const upstreamRequest = new Request(upstreamUrl, request);
  return fetch(upstreamRequest);
}
