// Standard success response
export const successResponse = (res, data, message = "Success", statusCode = 200) => {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
  });
};

// Standard error response
export const errorResponse = (res, message = "Error occurred", statusCode = 500) => {
  return res.status(statusCode).json({
    success: false,
    message,
  });
};

// Validation error response
export const validationError = (res, errors) => {
  return res.status(400).json({
    success: false,
    message: "Validation failed",
    details: errors,
  });
};
