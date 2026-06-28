# Manual del SuperAdmin 👑

El usuario **SuperAdmin** (Root) tiene acceso total a la plataforma IdentifiKte. Su rol principal es gobernar los Tenants (Organizadores/Clientes) y velar por el estado del sistema.

## 🚀 Acceso al Sistema
El panel de SuperAdmin se encuentra integrado en el dashboard de `identifikte-admin`.
Si eres el primer SuperAdmin, fuiste creado mediante el script `npm run create-superadmin` en el backend.

## 👥 Gestión de Administradores (Tenants)
Los "Admins" (Organizadores) son entidades aisladas. Cada uno manejará sus propios eventos y ventas.
1. Navega a **Admins** en el menú lateral.
2. Haz clic en **Nuevo Admin**.
3. Ingresa su Nombre, DNI, Email y Teléfono.
4. Una vez creado, se le enviará un enlace de reseteo de contraseña o podrás compartirle unas credenciales provisorias. 

> **Aislamiento**: Ningún Admin puede ver los eventos, tickets o base de datos de los otros Admins. La plataforma funge como un SaaS Multi-tenant.

## 📊 Monitoreo Global
Desde el Dashboard, el SuperAdmin puede observar métricas macro:
- Eventos activos en toda la red.
- Total de tickets vendidos a nivel macro.
- (Próximamente) Alertas de sistema.

## 🛑 Acciones de Seguridad
Si sospechas que la cuenta de un Organizador ha sido vulnerada, puedes Inhabilitarlo o resetear sus credenciales. Esto inmediatamente revocará todos los Access Tokens (`JWT`) vigentes de esa persona.
