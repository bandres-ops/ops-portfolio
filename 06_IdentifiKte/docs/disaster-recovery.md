# Disaster Recovery (Restauración de Emergencia) 🆘

En caso de corrupción de base de datos, borrado accidental o desastre de infraestructura, sigue estos pasos para recuperar IdentifiKte al último punto de restauración.

## ⚠️ Fase 1: Prevención y Parada de Daños

1. **Cortar Tráfico Externo**: Apaga el contenedor de la API temporalmente para evitar que entren nuevas peticiones (ventas) mientras restauras.
   ```bash
   docker stop identifikte-api
   ```
2. **Identificar el Backup**: Navega al directorio configurado en `BACKUP_DIR` y busca el archivo más reciente (ej. `identifikte-backup-20260628.dump`).

## 🔄 Fase 2: Restauración de Base de Datos

El script oficial automatizado en `scripts/postgres-restore.js` se encarga de limpiar el esquema público y volcar la data íntegra usando `pg_restore`.

**Ejecución:**
```bash
cd identifikte-events-api
npm run db:restore -- /ruta/absoluta/a/tu/archivo.dump
```

**ATENCIÓN:** Esto borrará TODA la data actual (haciendo un `DROP SCHEMA public CASCADE`) y la reemplazará al 100% por el backup seleccionado.

### Restauración Manual (Sin Node.js)
Si el contenedor de la API murió por completo, entra directo a la terminal de PostgreSQL:
```bash
# Limpiar el esquema
docker exec -it postgres psql -U admin -d identifikte -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"

# Restaurar desde el archivo
docker exec -i postgres pg_restore -U admin -d identifikte -1 < /ruta/al/identifikte-backup.dump
```

## 🔄 Fase 3: Recuperación de Caché (Redis)

Redis se utiliza para rate limits y sockets, por lo que es efímero en su mayoría. Sin embargo, si quieres limpiar los estados trabados tras un restore:
```bash
docker exec -it redis redis-cli FLUSHALL
```

## 🚀 Fase 4: Reinicio
Una vez restaurada la base, arranca la API nuevamente:
```bash
docker start identifikte-api
```
Revisa de inmediato los logs (`docker logs -f identifikte-api`) y navega al endpoint `/health/ready` para asegurar que todo levantó correctamente.
