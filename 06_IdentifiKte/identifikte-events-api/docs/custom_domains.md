# Dominios Personalizados en IdentifiKte (SaaS)

El sistema soporta múltiples organizaciones operando bajo sus propios dominios (ej. `eventos.club.com`). El backend identifica automáticamente la organización (Tenant) interceptando la cabecera `Host` o `X-Forwarded-Host`.

## 1. Configuración de DNS (Para el Organizador)

Cuando una organización asigne un dominio personalizado en su **Workspace > Dominios y Correos**, deberá configurar sus registros DNS.

Si la IP del servidor principal del SaaS es `203.0.113.50` (o usa un equilibrador de carga):

### Opción A: Subdominio (Recomendado)
- **Tipo:** `CNAME`
- **Nombre:** `eventos`
- **Destino:** `hosting.identifikte.com`

### Opción B: Dominio Raíz
- **Tipo:** `A`
- **Nombre:** `@`
- **Destino:** `203.0.113.50`

---

## 2. Configuración de Cloudflare

Si el organizador usa Cloudflare y la nube naranja (Proxy) está activada, los certificados SSL se auto-gestionarán, pero Cloudflare pasará solicitudes HTTP. Para que la aplicación Node identifique correctamente el dominio de origen:

1. IdentifiKte debe aceptar cabeceras `X-Forwarded-Host`. Esto ya está configurado en el `domainTenantResolver.js` (`req.headers['x-forwarded-host'] || req.hostname`).
2. En la configuración general del servidor (Nginx/Traefik), asegúrate de que se conserven las cabeceras originales del proxy.

---

## 3. Configuración Nginx (Reverse Proxy)

Si IdentifiKte se ejecuta detrás de Nginx en la máquina del cliente o en tu propio VPS, el `server_name` en Nginx debe atrapar **TODOS** los dominios. Para eso, se usa un bloque comodín `server_name _` (o un catch-all), o se automatiza con OpenResty / Let's Encrypt.

### Ejemplo de Bloque `server` (Nginx):

```nginx
server {
    listen 80;
    listen 443 ssl;
    # Atrapa todos los dominios que apunten a esta IP
    server_name _; 

    # Certificados SSL genéricos o Let's Encrypt Wildcard
    ssl_certificate /etc/letsencrypt/live/hosting.identifikte.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/hosting.identifikte.com/privkey.pem;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        
        # PASO CRÍTICO: Propagar el host original a Node.js
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-Host $host;
    }
}
```

### Auto-generación de SSL (Caddy / Traefik)
Si se desea emitir certificados SSL al vuelo de forma gratuita para cada organización nueva sin reiniciar Nginx, la mejor práctica en un entorno SaaS es sustituir Nginx frontend por **Caddy Server** usando su propiedad `on_demand_tls`.

## 4. Troubleshooting
Si un usuario navega a su dominio y ve un 404 o cae en otro evento:
1. Asegurarse que el usuario no tiene errores tipográficos en el campo de "Dominio Web".
2. Revisar que los DNS hayan propagado.
3. Verificar si `nginx` está pasando correctamente el header `Host`. Se puede ver haciendo `console.log(req.headers)` en el middleware de Express.
