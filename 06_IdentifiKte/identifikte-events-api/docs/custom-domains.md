# Dominios Personalizados (Custom Domains)

Este sistema soporta el uso de dominios personalizados (ej. `eventos.maraton2027.com`) para ofrecer una experiencia White-Label a las distintas organizaciones.
El backend puede resolver dinámicamente de qué organización se trata basándose en la cabecera `Host` de las peticiones HTTP y responder con los `events` y el `branding` correcto, sin requerir re-escribir o añadir rutas.

Para que esto funcione correctamente en entornos de producción, es un requisito indispensable que la infraestructura reenvíe el nombre de host original mediante cabeceras HTTP (`X-Forwarded-Host`).

## 1. Configuración de DNS
El cliente (Organización) debe apuntar su dominio a nuestros servidores utilizando uno de estos métodos:
- **CNAME Record**: (Recomendado para subdominios como `eventos.club.com`). Apuntar hacia el dominio principal de nuestro SaaS (ej. `cname.identifikte.com`).
- **A Record**: (Para dominios root como `maraton2027.com`). Apuntar hacia la dirección IP de nuestro Load Balancer o servidor.

## 2. Configuración en Nginx (Reverse Proxy)
Si estás utilizando Nginx para balancear o exponer la API Node.js al mundo, es fundamental que Nginx capture el `Host` con el que entró el usuario y se lo envíe a Node.js.

```nginx
server {
    listen 80;
    listen 443 ssl;
    server_name _; # Acepta cualquier dominio que llegue aquí

    # [Configuración SSL omitida]

    location / {
        proxy_pass http://localhost:3000; # Tu backend
        
        # Estas cabeceras son críticas para el White-Labeling
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Host $host;       # <--- CRÍTICO
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

## 3. Configuración en Cloudflare
Si pasas el tráfico por Cloudflare para protección DDoS o CDN, ten en cuenta lo siguiente:
1. **SSL/TLS Mode**: Asegúrate de usar "Full" o "Full (Strict)" si tu servidor de origen también tiene HTTPS. Si Nginx/Node corren en HTTP puro, usa "Flexible" (no recomendado para manejo de pagos).
2. **Page Rules / Transform Rules**: Por defecto Cloudflare inyecta `X-Forwarded-Host`. Sin embargo, si configuras un Cloudflare Worker que hace fetch hacia tu origen, asegúrate de reenviar los `headers`.

## ¿Cómo funciona internamente?
1. Un cliente entra a `https://eventos.club.com/api/public/tenant/resolve`
2. El servidor Nginx o Cloudflare pasa el request a Node.js inyectando la cabecera `X-Forwarded-Host: eventos.club.com`.
3. El middleware `domainTenantResolver.js` intercepta la petición.
4. Hace un lookup en memoria caché o en base de datos para buscar si `eventos.club.com` pertenece a alguna organización.
5. Inyecta el contexto de la organización (`tenantStore`), lo cual enruta mágicamente la consulta a nivel Base de Datos (Row Level Security), ocultando datos de otras organizaciones y aplicando el White-Labeling correcto de la marca.
