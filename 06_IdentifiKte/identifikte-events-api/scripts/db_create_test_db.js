const { Client } = require('pg');
require('dotenv').config();

async function main() {
  const dbUrl = "postgresql://postgres:Arepill0vvv8125@localhost:5432/postgres";
  const client = new Client({ connectionString: dbUrl });

  try {
    await client.connect();
    console.log("Connected to PostgreSQL system database.");

    const res = await client.query("SELECT 1 FROM pg_database WHERE datname='identifikte_test'");
    if (res.rows.length === 0) {
      console.log("Creating database 'identifikte_test'...");
      await client.query("CREATE DATABASE identifikte_test");
      console.log("Database 'identifikte_test' created successfully.");
    } else {
      console.log("Database 'identifikte_test' already exists.");
    }
  } catch (err) {
    console.error("Error creating test database:", err);
  } finally {
    await client.end();
  }
}

main();
