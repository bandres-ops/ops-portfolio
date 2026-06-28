# Gestión de Backups 💾

La estrategia de resguardo de IdentifiKte es vital para asegurar los datos transaccionales de eventos y ventas.

## 🛠️ Herramienta
Usamos un script en Node.js localizado en `identifikte-events-api/scripts/postgres-backup.js` que actúa como envoltorio del ejecutable nativo `pg_dump`.

## ⚙️ Características de la Estrategia

- **Formato:** Archivos `.dump` comprimidos en formato Custom de PostgreSQL (que permite restore parcial y paralelo).
- **Compresión:** Nivel 6 nativo (balance óptimo entre CPU y tamaño).
- **Retención:** 30 días de antigüedad por defecto (purgado automático de backups más viejos para evitar llenar el disco).
- **Verificación:** El script valida la integridad inmediatamente después de generar el backup.

## 🚀 Ejecución

### Manual
Desde la terminal del contenedor o servidor de API:
```bash
cd identifikte-events-api
npm run db:backup
```

### Automatizada (Cronjob Recomendado)
Debes configurar un cronjob en el servidor anfitrión que ejecute el script todos los días a las 3:00 AM (hora de bajo tráfico).
```bash
0 3 * * * cd /ruta/a/identifikte-events-api && /usr/bin/npm run db:backup >> /var/log/identifikte-backup.log 2>&1
```

## 📦 Almacenamiento Externo (Recomendado)
El directorio `BACKUP_DIR` alojará los archivos localmente. Sin embargo, en producción de grado enterprise, debes montar este directorio a un bucket S3 mediante herramientas como `s3fs` o ejecutar un script posterior que mueva el dump de hoy hacia AWS S3 o Google Cloud Storage.
