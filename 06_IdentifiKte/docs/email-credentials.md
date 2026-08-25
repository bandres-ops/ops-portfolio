# Credenciales de email

Las credenciales SMTP/API de organizaciones y de `global_email` se almacenan
únicamente como un payload cifrado mediante el helper de cifrado existente.

El runtime clasifica cada valor como:

- `ENCRYPTED_V1`: se descifra solo en memoria cuando el proveedor debe usarlo.
- `LEGACY_PLAINTEXT`: requiere migración explícita y nunca se usa como fallback.
- `INVALID`: requiere revisión manual; no se interpreta como plaintext.
- `MISSING`: no hay credenciales configuradas.

## Migración segura

El script administrativo no se ejecuta automáticamente:

```text
node scripts/migrate-email-credentials.js --dry-run
node scripts/migrate-email-credentials.js --apply
```

`--dry-run` solo devuelve estados y cantidades. `--apply` procesa cada fila en
una transacción corta, vuelve a leerla con lock, verifica que siga siendo legacy,
cifra en memoria y elimina la representación plaintext. Es seguro reejecutarlo:
las filas ya cifradas se omiten.

Los valores inválidos quedan para revisión manual. No se imprimen secretos ni se
modifican backups históricos. Tras migrar, se recomienda rotar credenciales que
pudieron haber estado expuestas en plaintext.
