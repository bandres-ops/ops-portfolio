# IdentifiKte Admin

Frontend en React + Vite.

## Imagen Docker

Ejecutar desde `06_IdentifiKte`, que contiene el panel y `shared/`:

```bash
docker build --pull --no-cache -f identifikte-admin/Dockerfile -t identifikte-admin:local .
docker run --rm -p 8080:80 identifikte-admin:local
```

El contexto debe ser `06_IdentifiKte`, no la carpeta del panel. El módulo
`shared/cardLayoutGeometry.cjs` se incorpora al bundle durante el build;
la imagen Nginx final sólo necesita `dist/` y su configuración. Compose ya
utiliza este contexto y no requiere montar archivos del anfitrión para producción.

Para construir ambas imágenes sin caché y comprobar HTTP dentro de contenedores
sin red externa ni volúmenes del anfitrión, desde `06_IdentifiKte`:

```bash
bash scripts/smoke-docker-packaging.sh
```

El smoke de API carga Express y el renderizador con dependencias de producción;
verifica liveness y el HTML del panel SaaS, sin iniciar workers ni comprobar
readiness de PostgreSQL/Redis. Las imágenes quedan disponibles para inspección.

## Inicio rapido

1. Copiar `./.env.example` a `./.env`.
2. Ajustar `VITE_API_URL` para apuntar al backend.
3. Instalar dependencias con `npm install`.
4. Levantar la app con `npm run dev`.

## Variables de entorno

- `VITE_API_URL`: URL base de la API. Si no se define, el codigo usa `http://localhost:3000`.
- `VITE_CARTO_BASEMAPS_API_KEY`: clave pública restringida de CARTO Basemaps. Configurala como variable de entorno de compilación; no la subas al repositorio.
