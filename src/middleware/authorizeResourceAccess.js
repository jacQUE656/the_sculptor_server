import rbac from "../config/roles.js";

const { roleHasPermission } = rbac;

function createAuthorizeResourceAccess({
  resourceName,
  getById,
  ownerField, // optional: only needed if users can own this resource
  permissions,
}) {
  const ownPermissionByAction = {
    update: permissions.updateOwn,
    add: permissions.updateOwn,
    delete: permissions.deleteOwn,
    publish: permissions.publishOwn,
  };

  return function authorizeResourceAccess(action) {
    if (!(action in ownPermissionByAction)) {
      throw new Error(`Unknown action: ${action}`);
    }
    const ownPermission = ownPermissionByAction[action];

    const forbidden = (res) =>
      res.status(403).json({
        error: ownPermission
          ? `Forbidden: you can only ${action} ${resourceName}s you own`
          : `Forbidden: only admins can ${action} ${resourceName}s`,
      });

    return async function (req, res, next) {
      try {
        const userRole = req.user?.userRole;
        if (!userRole) {
          return res.status(401).json({ error: "Not authenticated" });
        }

        const isAdminOverride = roleHasPermission(userRole, permissions.manageAny);
        const hasOwnPermission =
          Boolean(ownPermission) && roleHasPermission(userRole, ownPermission);

        // Decide what this ROLE may do before touching the database, so a caller without
        // any permission gets 403 whether or not the id exists (no probing for valid ids).
        if (!isAdminOverride && !hasOwnPermission) return forbidden(res);

        const resource = await getById(req.params.id);
        if (!resource) {
          return res.status(404).json({ error: `${resourceName} not found` });
        }

        const userId = req.user.id ?? req.user.userId;
        const ownerId = ownerField ? resource[ownerField] : undefined;
        const isOwner =
          ownerId != null && userId != null && String(ownerId) === String(userId);

        if (isAdminOverride || isOwner) {
          req[resourceName] = resource;
          return next();
        }

        return forbidden(res);
      } catch (err) {
        console.error(err);
        return res.status(500).json({ error: "Authorization check failed" });
      }
    };
  };
}

export default createAuthorizeResourceAccess;