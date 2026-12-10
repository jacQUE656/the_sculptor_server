import createAuthorizeResourceAccess from "./authorizeResourceAccess.js";
import authorize from "./authorization.js";
import rbac from "../config/roles.js";
import exercises from "../db_services/exercises.js";

const { PERMISSIONS } = rbac;

// Exercises are admin-managed: only EXERCISE_MANAGE_ANY can modify them.
// Usage: authorizeExerciseAccess("update") — loads the exercise from req.params.id into req.exercise.
const authorizeExerciseAccess = createAuthorizeResourceAccess({
  resourceName: "exercise",
  getById: (id) => exercises.getById(id),
  permissions: {
    manageAny: PERMISSIONS.EXERCISE_MANAGE_ANY,
  },
});

export const authorizeExerciseManage = authorize(PERMISSIONS.EXERCISE_MANAGE_ANY);

// Admin-only user management.
export const authorizeUserList = authorize(PERMISSIONS.USER_LIST);
export const authorizeUserReadAny = authorize(PERMISSIONS.USER_READ_ANY);
export const authorizeUserManage = authorize(PERMISSIONS.USER_MANAGE_ANY);

export default authorizeExerciseAccess;