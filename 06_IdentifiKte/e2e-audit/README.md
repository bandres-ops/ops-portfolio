# IdentifiKTe E2E

Suite Playwright mínima para los flujos críticos. Usa exclusivamente:

- PostgreSQL local de test (`identifikte_test`, puerto `5433`);
- API local con `NODE_ENV=test`;
- mock HTTP local de Mercado Pago (`127.0.0.1:3999`);
- email en modo mock y Redis deshabilitado.

No configurar `DATABASE_URL`, Neon, Upstash, Resend ni credenciales productivas para esta suite. Se puede sobreescribir únicamente `TEST_DATABASE_URL` si apunta a una base explícitamente temporal y cuyo nombre contenga `identifikte_test`.

## Comandos

Desde `06_IdentifiKte/e2e-audit`:

```bash
npm install
npm run test:install
npm run test:db:up
npm run test:critical
npm run test:db:down
```

El workflow Playwright levanta automáticamente la API local, el mock de Mercado Pago y el admin web. Las migraciones y fixtures se aplican en la base local de test; el cleanup elimina solamente las organizaciones creadas por la suite.

Para diagnóstico sin ejecutar navegadores:

```bash
npm run test:critical -- --list
```

Capturas, vídeo y trace se conservan únicamente ante fallo/reintento.
