export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function invalid(message) {
  throw new ApiError(400, message)
}

export function record(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    invalid('Expected a JSON object')
  }
  return value
}

export function string(value, field, max = 120) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) {
    invalid(field + ' must be a non-empty string of at most ' + max + ' characters')
  }
  return value.trim()
}

export function integer(value, field, min = 0, max = Number.MAX_SAFE_INTEGER) {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    invalid(field + ' must be an integer between ' + min + ' and ' + max)
  }
  return value
}

export function safeNumber(value) {
  if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < -BigInt(Number.MAX_SAFE_INTEGER)) {
    invalid('Amount exceeds the supported range')
  }
  return Number(value)
}
