export const errorHandler = (err, req, res, next) => {
  const userId = req.admin?._id || req.user?._id || 'UNAUTHENTICATED';
  const userRole = req.admin?.role || 'NONE';

  console.error(`[ERROR] URL: ${req.originalUrl || req.url}`);
  console.error(`[ERROR] User ID: ${userId}`);
  console.error(`[ERROR] User Role: ${userRole}`);
  console.error(`[ERROR] Query Params: ${JSON.stringify(req.query || {})}`);
  console.error(`[ERROR] Stack Trace:\n${err.stack}`);

  const statusCode = res.statusCode === 200 ? 500 : res.statusCode;

  // Handle Mongoose/MongoDB duplicate key error (code 11000)
  let message = err.message || 'Internal Server Error';
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || 'field';
    const value = err.keyValue?.[field] || '';
    console.log("this is field:",field);
    console.log("this is value:",value);
    message = `A user or company with this ${field} ("${value}") already exists.`;
  }

  res.status(statusCode).json({
    success: false,
    message: message,
    stack: process.env.NODE_ENV === 'production' ? null : err.stack
  });
};
