export const slugify = (text) =>
  String(text)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');

/**
 * Build the stable match code used in YouTube titles, e.g. BT2026-M01.
 * Match numbers below 100 are padded to two digits.
 */
export const buildMatchCode = (codePrefix, matchNumber) =>
  `${codePrefix}-M${String(matchNumber).padStart(2, '0')}`;

export const parsePagination = (q, defaultLimit = 50, maxLimit = 200) => {
  const page = Math.max(1, Number.parseInt(q.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, Number.parseInt(q.limit, 10) || defaultLimit));
  return { page, limit, offset: (page - 1) * limit };
};

/** Pick only the defined keys from an object (used to build partial UPDATEs). */
export const pickDefined = (obj, keys) =>
  Object.fromEntries(keys.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]));

/**
 * Build a parameterised "SET a = $1, b = $2" clause from an object.
 * Returns { clause, values, nextIndex }.
 */
export const buildUpdateSet = (fields, startIndex = 1) => {
  const keys = Object.keys(fields);
  const clause = keys.map((k, i) => `${k} = $${startIndex + i}`).join(', ');
  return { clause, values: keys.map((k) => fields[k]), nextIndex: startIndex + keys.length };
};
