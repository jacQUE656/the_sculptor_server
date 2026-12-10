import cloudinary from "../config/cloudinary.js";
import prisma from "../config/dbConnect.js";

function uploadBuffer(buffer, options) {
  return new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream(options, (err, result) => (err ? reject(err) : resolve(result)))
      .end(buffer);
  });
}

// POST /exercises/:id/media  (fields: images[] up to 12, video x1)
// Expects authorizeExerciseAccess("update") to have set req.exercise.
export async function uploadExerciseMedia(req, res, next) {
  try {
    const exercise = req.exercise;
    const images = req.files?.images ?? [];
    const video = req.files?.video?.[0];

    if (!images.length && !video) {
      return res.status(400).json({ error: "Provide 'images' and/or 'video'" });
    }

    const folder = `sculptor/${exercise.id}`;
    const data = {};

    if (images.length) {
      // Promise.all keeps upload order, so frames stay in sequence.
      const results = await Promise.all(
        images.map((file, i) =>
          uploadBuffer(file.buffer, {
            public_id: `${folder}/frame_${String(i + 1).padStart(2, "0")}`,
            resource_type: "image",
            overwrite: true,
            invalidate: true,
          })
        )
      );
      data.imagePublicIds = results.map((r) => r.public_id);
      data.mediaType = "images";
    }

    if (video) {
      const result = await uploadBuffer(video.buffer, {
        public_id: `${folder}/video`,
        resource_type: "video",
        overwrite: true,
        invalidate: true,
      });
      data.videoPublicId = result.public_id;
      data.mediaType = "video";
    }

    const updated = await prisma.exercise.update({
      where: { id: exercise.id },
      data,
    });

    return res.json(updated);
  } catch (err) {
    return next(err);
  }
}