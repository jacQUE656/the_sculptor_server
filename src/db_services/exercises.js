import prisma from "../config/dbConnect.js";

// Used by authorizeExerciseAccess to load the exercise addressed by :id.
export const getById = (id) => prisma.exercise.findUnique({ where: { id } });

export default { getById };
