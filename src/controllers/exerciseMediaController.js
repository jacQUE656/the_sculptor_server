import cloudinary from "../config/cloudinary.js";
import prisma from "../config/dbConnect.js";
import { assert } from "../utils/validate.js";

function uploadBuffer(buffer, options) {
  return new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream(options, (err, result) => (err ? reject(err) : resolve(result)))
      .end(buffer);
  });
}

// Best-effort: a failed cleanup must never fail the request.
async function deleteImages(publicIds) {
  if (!publicIds.length) return;
  try {
    await cloudinary.api.delete_resources(publicIds, { resource_type: "image", invalidate: true });
  } catch (err) {
    console.error("Cloudinary cleanup failed:", err.message);
  }
}

// POST /admin/exercises/:id/media  (multipart: images[] up to 12, video x1, optional text field mediaType)
// Expects authorizeExerciseAccess("update") to have set req.exercise.
export async function uploadExerciseMedia(req, res, next) {
  try {
    const exercise = req.exercise;
    const images = req.files?.images ?? [];
    const video = req.files?.video?.[0];

    assert(images.length || video, "Provide 'images' and/or 'video'");

    // Which media the app shows. If both are uploaded and nothing is requested, video wins.
    const requested = req.body?.mediaType;
    if (requested !== undefined) assert(["images", "video"].includes(requested), 'mediaType must be "images" or "video"');
    const mediaType = requested ?? (video ? "video" : "images");
    const willHaveVideo = Boolean(video || exercise.videoPublicId);
    const willHaveImages = Boolean(images.length || exercise.imagePublicIds.length);
    assert(mediaType !== "video" || willHaveVideo, "No video available for mediaType 'video'");
    assert(mediaType !== "images" || willHaveImages, "No images available for mediaType 'images'");

    const folder = `sculptor/${exercise.id}`;
    const data = { mediaType };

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
    }

    if (video) {
      const result = await uploadBuffer(video.buffer, {
        public_id: `${folder}/video`,
        resource_type: "video",
        overwrite: true,
        invalidate: true,
      });
      data.videoPublicId = result.public_id;
    }

    const updated = await prisma.exercise.update({ where: { id: exercise.id }, data });

    // Frame ids are fixed (frame_01…), so a shorter re-upload would leave the old tail behind.
    if (data.imagePublicIds) {
      await deleteImages(exercise.imagePublicIds.filter((id) => !data.imagePublicIds.includes(id)));
    }

    return res.json(updated);
  } catch (err) {
    return next(err);
  }
}
