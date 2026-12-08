export const sendSuccess = (res, data, { status = 200, message, meta } = {}) =>
  res.status(status).json({
    success: true,
    ...(message && { message }),
    data,
    ...(meta && { meta }),
  });

export const sendCreated = (res, data, message = 'Created successfully') =>
  sendSuccess(res, data, { status: 201, message });
