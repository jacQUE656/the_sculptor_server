import multer from "multer";

const MAX_FILE_BYTES = 25 * 1024 * 1024; // 25 MB per file (files are held in memory)
const MAX_IMAGE_BYTES = 8 * 1024 * 1024; //  8 MB per image, checked after parsing

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_BYTES, files: 13 },
  fileFilter: (req, file, cb) => {
    const expected = file.fieldname === "video" ? "video/" : "image/";
    if (file.mimetype.startsWith(expected)) return cb(null, true);
    cb(new Error(`'${file.fieldname}' must be a ${expected.slice(0, -1)} file`));
  },
});

const parseExerciseMedia = upload.fields([
  { name: "images", maxCount: 12 },
  { name: "video", maxCount: 1 },
]);

// Wraps multer so upload errors return 400 instead of a generic 500.
// Mount it AFTER authenticate + authorizeExerciseAccess so only admins can make the server buffer uploads.
export function exerciseMediaUpload(req, res, next) {
  parseExerciseMedia(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message });
    const tooBig = (req.files?.images ?? []).find((f) => f.size > MAX_IMAGE_BYTES);
    if (tooBig) {
      return res.status(400).json({ error: `Each image must be under ${MAX_IMAGE_BYTES / 1024 / 1024} MB` });
    }
    return next();
  });
}