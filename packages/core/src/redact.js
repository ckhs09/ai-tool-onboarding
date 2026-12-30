function redactSecret(value) {
  if (typeof value !== 'string' || value.length < 8) return value;
  return `${value.slice(0, 3)}…${value.slice(-3)}`;
}

function redactObject(input) {
  if (Array.isArray(input)) return input.map(redactObject);
  if (!input || typeof input !== 'object') return input;

  const sensitive = /key|token|secret|password|authorization/i;
  return Object.fromEntries(Object.entries(input).map(([key, value]) => [
    key,
    sensitive.test(key) && typeof value === 'string' ? redactSecret(value) : redactObject(value),
  ]));
}

module.exports = { redactSecret, redactObject };
