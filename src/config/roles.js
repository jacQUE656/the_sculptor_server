const ROLES = Object.freeze({
  ADMIN: "admin",
  USER: "user",
});

const PERMISSIONS = Object.freeze({
  EXERCISE_READ: "exercise:read",
  EXERCISE_MANAGE_ANY: "exercise:manage:any", // admin: update/delete ANY exercise


  // Admin-only user management — listing all accounts / looking up any account by id
  USER_LIST: "user:list",
  USER_READ_ANY: "user:read:any",
  USER_MANAGE_ANY: "user:manage:any", // deactivate/reactivate, reset progress
});

const ROLE_PERMISSIONS = Object.freeze({
  [ROLES.ADMIN]: [
    PERMISSIONS.EXERCISE_READ,
    PERMISSIONS.EXERCISE_MANAGE_ANY,
    PERMISSIONS.USER_LIST,
    PERMISSIONS.USER_READ_ANY,
    PERMISSIONS.USER_MANAGE_ANY,
  ],
  [ROLES.USER]: [
    PERMISSIONS.EXERCISE_READ,
  ],
});

function roleHasPermission(role, permission) {
  const permissions = ROLE_PERMISSIONS[role];
  return Array.isArray(permissions) && permissions.includes(permission);
}

export default { ROLES, PERMISSIONS, ROLE_PERMISSIONS, roleHasPermission };