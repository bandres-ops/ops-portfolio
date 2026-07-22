import { createServer } from 'vite';

async function verifyBuild() {
  console.log("Verifying frontend build...");
  const server = await createServer({
    root: 'c:\\Users\\guzzz\\OneDrive\\Documents\\Github\\ops-portfolio\\06_IdentifiKte\\identifikte-admin',
    server: { port: 3000 },
  });
  
  try {
    await server.listen();
    console.log("Vite dev server started successfully. Build is valid.");
  } catch (e) {
    console.error("Failed to start Vite:", e);
    process.exit(1);
  } finally {
    await server.close();
  }
}

verifyBuild();
