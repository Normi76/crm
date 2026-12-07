export default function validateId(req, res, next) {
  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return res.status(400).json({
      error: "Ungueltige ID"
    });
  }

  req.recordId = id;
  next();
}
