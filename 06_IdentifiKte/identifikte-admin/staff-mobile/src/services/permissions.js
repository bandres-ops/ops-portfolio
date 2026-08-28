export const hasEffectivePermission = (permissions, permission) => Boolean(
  permissions?.['*']
  || permissions?.[permission]
  || permissions?.[`${permission.split('.')[0]}.*`]
);

