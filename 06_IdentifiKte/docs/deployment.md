# Guía de Despliegue (Deployment) 🚀

El entorno de producción de IdentifiKte se despliega eficientemente a través de contenedores Docker utilizando orquestación con `docker-compose`.

## 🏗️ Topología del Despliegue

El archivo `docker-compose.prod.yml` orquesta los siguientes servicios:
- **`postgres`**: Instancia de PostgreSQL (Versión 16) con almacenamiento persistente para los datos críticos del negocio.
- **`redis`**: Instancia de Redis (Versión 7 Alpine) con persistencia (AOF) para el cacheo, Rate Limiting y el adaptador Pub/Sub de WebSockets.
- **`api`**: El contenedor de Node.js (`identifikte-events-api`) que ejecuta el backend.
- **`admin`, `attendee`, `staff-mobile`**: (Opcional si se sirven por SSR/Nginx) Servidores estáticos o contenedores Nginx sirviendo el `dist` de React de cada front-end.

## 🛠️ Requisitos del Servidor

- Sistema Operativo: Ubuntu 22.04 LTS o Debian 12 (Recomendado).
- RAM: 4GB mínimo (Recomendado 8GB para picos de tráfico en eventos).
- CPU: 2 vCores mínimo.
- Docker: v24.0.0+ y Docker Compose v2+.

## 🚀 Pasos de Despliegue

### 1. Preparar el Servidor y Repositorio
Ingresa a tu servidor de producción (vía SSH) y clona el repositorio:

```bash
git clone https://github.com/tu-organizacion/identifikte.git
cd identifikte
```

### 2. Configurar Variables de Entorno
Copia los ejemplos de `.env` a su versión real de producción:
```bash
cp identifikte-events-api/.env.example identifikte-events-api/.env
```
⚠️ **Crítico:** Consulta la [Guía de Variables de Entorno](environment-variables.md) para configurar correctamente `DATABASE_URL`, `JWT_SECRET`, credenciales de MercadoPago, y la URL de Sentry.

### 3. Construir e Iniciar Contenedores
Lanza el clúster en modo "detached":

```bash
docker-compose -f docker-compose.prod.yml up -d --build
```

Esto descargará las imágenes base (PostgreSQL, Redis, Node), instalará dependencias, ejecutará el proceso de compilación y levantará los servicios detrás de la red de Docker.

### 4. Validar el Despliegue
Verifica que todos los contenedores estén en estado `Up`:

```bash
docker-compose -f docker-compose.prod.yml ps
```

### 5. Configurar el Primer SuperAdmin (Bootstrap)
Al ser un despliegue fresco, no existen administradores. Debes entrar al contenedor de la API y ejecutar el script de inicialización:

```bash
docker exec -it identifikte-api sh
npm run create-superadmin
exit
```
Esto te pedirá interactivamente el Email y Contraseña del root.

## 🌐 Reverse Proxy & SSL (HTTPS)

La API y los frontends están expuestos en puertos crudos (ej. 3000, 5173, etc.). Para producción, es **estrictamente obligatorio** colocar un proxy inverso (como Nginx, Caddy o Traefik) con certificados SSL generados por Let's Encrypt.

### Ejemplo de Bloque Nginx (Para la API):
```nginx
server {
    listen 443 ssl;
    server_name api.identifikte.com;

    ssl_certificate /etc/letsencrypt/live/api.identifikte.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.identifikte.com/privkey.pem;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        
        # Necesario para WebSockets (Staff-Mobile y Geofencing)
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "Upgrade";
        
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

## 🔄 Integración Continua (CI/CD)
En IdentifiKte priorizamos la seguridad. Por defecto, el GitHub Action validará Lint, Unit Tests, E2E y Migraciones construyendo el contenedor Docker de manera efímera.
Si deseas configurar despliegue continuo (Continuous Deployment), deberás extender el archivo `.github/workflows/ci.yml` añadiendo un Job final que ejecute SSH hacia el droplet de producción, haga un `git pull` y un `docker-compose up -d --build`.
