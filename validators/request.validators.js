const yup = require('yup');
const { isBizagistCloudinaryUrl } = require('../utils/cloudinary-url');

const email = yup.string().trim().email().max(254).required();
const loginPassword = yup.string().required();
const strictObject = (shape) => yup.object().shape(shape).noUnknown(true).strict();

const commonPasswords = new Set([
  'password', 'password1', 'password123', 'password1234', 'password1!',
  '12345678', '123456789', 'qwerty', 'qwerty123', 'abc12345',
  'iloveyou', 'iloveyou1', 'admin', 'admin123', 'letmein', 'letmein1',
  'welcome1', 'welcome123', 'monkey123', 'dragon123', 'football1',
]);
const registerSchema = yup.object().shape({
  name: yup.string()
    .transform((value) => typeof value === 'string' ? value.trim().replace(/\s+/gu, ' ') : value)
    .test('name-length', 'Name must be 2 to 50 characters.', (value) => !value || ([...value].length >= 2 && [...value].length <= 50))
    .matches(/^[\p{L}][\p{L}\s'.-]*$/u, 'Use letters, spaces, hyphens, apostrophes, or full stops only; digits and markup are not allowed in a name.')
    .test('name-letter-count', 'Name must contain at least 2 letters.', (value) => !value || (value.match(/\p{L}/gu) || []).length >= 2)
    .required('Name is required.'),
  email: yup.string()
    .transform((value) => typeof value === 'string' ? value.trim().toLowerCase() : value)
    .max(254, 'Email must be no more than 254 characters.')
    .matches(/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/, 'Enter a full email such as name@example.com.')
    .required('Email is required.'),
  password: yup.string()
    .test('registration-password', function validateRegistrationPassword(value) {
      if (!value) return true;

      const failures = [];
      const characters = [...value];
      if (characters.length < 8 || characters.length > 15) failures.push('Password must be 8 to 15 characters.');
      if (!/\p{Lu}/u.test(value)) failures.push('Add an uppercase letter.');
      if (!/\p{Ll}/u.test(value)) failures.push('Add a lowercase letter.');
      if (!/\p{N}/u.test(value)) failures.push('Add a number.');
      if (!/[^\p{L}\p{N}\s]/u.test(value)) failures.push('Add a special character such as ! @ # $.');
      if (/\s/u.test(value)) failures.push('Password must not contain whitespace.');
      if (commonPasswords.has(value.toLowerCase())) failures.push('That password is too common.');

      const normalizedPassword = value.toLowerCase();
      const personalParts = [];
      const emailLocalPart = this.parent.email?.split('@')[0];
      if (emailLocalPart && [...emailLocalPart].length >= 4) personalParts.push(emailLocalPart);

      const name = this.parent.name || '';
      const nameParts = name.split(/[\s'.-]+/u).filter((part) => [...part].length >= 4);
      const compactName = name.replace(/\s+/gu, '');
      if ([...compactName].length >= 4) nameParts.push(compactName);
      personalParts.push(...nameParts);
      if (personalParts.some((part) => normalizedPassword.includes(part.toLowerCase()))) {
        failures.push('Password must not contain your email username or name.');
      }
      if (Buffer.byteLength(value, 'utf8') > 72) failures.push('Password must be no more than 72 UTF-8 bytes.');

      return failures.length ? this.createError({ message: failures.join(' ') }) : true;
    })
    .required('Password is required.'),
}).test('unknown-fields', 'Unknown field provided.', (value) => (
  Object.keys(value || {}).every((key) => ['name', 'email', 'password'].includes(key))
));

const loginSchema = strictObject({ email, password: loginPassword });

const categoryFields = {
  name: yup.string().trim().min(1).max(80),
  slug: yup.string().trim().lowercase().matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100),
  description: yup.string().trim().max(500),
  group: yup.string().oneOf(['sport', 'general']),
};

const categoryCreateSchema = strictObject({
  name: categoryFields.name.required(),
  group: categoryFields.group.required(),
});
const categoryUpdateSchema = strictObject(categoryFields).test('has-update', 'At least one field is required.', (value) => Object.keys(value || {}).length > 0);

const postFields = {
  title: yup.string().trim().min(1).max(180),
  excerpt: yup.string().trim().min(1).max(500),
  content: yup.string().min(1).max(100000),
  category: yup.string().matches(/^[a-f\d]{24}$/i),
  tags: yup.array().of(yup.string().trim().lowercase().min(1).max(30)).max(5),
  coverImage: yup.string().nullable().url().max(2048).test(
    'cloudinary-folder',
    'Cover image must be an HTTPS image in this Cloudinary account under bizagist/posts.',
    (value) => !value || isBizagistCloudinaryUrl(value, process.env.CLOUDINARY_CLOUD_NAME),
  ),
  coverImageAlt: yup.string().nullable().trim().max(300),
};

const postCreateSchema = strictObject({
  ...postFields,
  status: yup.string().oneOf(['draft', 'published']),
  title: postFields.title.required(),
  excerpt: postFields.excerpt.required(),
  content: postFields.content.required(),
  category: postFields.category.required(),
}).test('cover-alt', 'coverImageAlt is required when coverImage is set.', (value) => !value?.coverImage || Boolean(value.coverImageAlt?.trim()));

const postUpdateSchema = strictObject({
  ...postFields,
  slug: yup.string().trim().lowercase().matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(200),
})
  .test('has-update', 'At least one field is required.', (value) => Object.keys(value || {}).length > 0)
  .test('cover-alt', 'coverImageAlt is required when coverImage is set.', (value) => !value?.coverImage || Boolean(value.coverImageAlt?.trim()));

const paginationFields = {
  page: yup.number().integer().min(1).default(1),
  limit: yup.number().integer().min(1).max(50).default(10),
  search: yup.string().trim().max(100),
  q: yup.string().trim().max(100),
  category: yup.string().trim().max(100),
  group: yup.string().oneOf(['sport', 'general']),
  featured: yup.boolean().transform((value, original) => original === 'true' ? true : original === 'false' ? false : value),
  tag: yup.string().trim().lowercase().max(30),
  sort: yup.string().oneOf(['latest', 'popular']).default('latest'),
};
const makePaginationSchema = (extraFields = {}) => {
  const allowed = new Set([...Object.keys(paginationFields), ...Object.keys(extraFields)]);
  return yup.object().shape({ ...paginationFields, ...extraFields }).test(
    'unknown-fields', 'Unknown field provided.', (value) => Object.keys(value || {}).every((key) => allowed.has(key)),
  );
};
const paginationSearchSchema = makePaginationSchema();
const adminPaginationSchema = makePaginationSchema({ status: yup.string().oneOf(['draft', 'published']) });
const commentCreateSchema = strictObject({
  body: yup.string().min(1).max(1000).required(),
});
const commentPaginationSchema = yup.object().shape({
  page: paginationFields.page,
  limit: paginationFields.limit,
}).test('unknown-fields', 'Unknown field provided.', (value) => (
  Object.keys(value || {}).every((key) => ['page', 'limit'].includes(key))
));
const statusSchema = strictObject({ status: yup.string().oneOf(['draft', 'published']).required() });
const featuredSchema = strictObject({ featured: yup.boolean().required() });
const validateBody = (schema, { trimFields = [] } = {}) => (req, res, next) => {
  try {
    if (Array.isArray(req.body?.tags)) {
      req.body.tags = req.body.tags.map((tag) => typeof tag === 'string' ? tag.trim().toLowerCase() : tag);
    }
    for (const field of trimFields) {
      if (typeof req.body?.[field] === 'string') req.body[field] = req.body[field].trim();
    }
    req.validatedBody = schema.validateSync(req.body, { abortEarly: false, strict: true });
    next();
  }
  catch (error) {
    const fields = (error.inner || []).map((item) => ({ field: item.path || 'body', message: item.message }));
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Request validation failed.', fields } });
  }
};
const validateQuery = (schema = paginationSearchSchema) => (req, res, next) => {
  try { req.validatedQuery = schema.validateSync(req.query, { abortEarly: false, strict: false }); next(); }
  catch (error) {
    const fields = (error.inner || []).map((item) => ({ field: item.path || 'query', message: item.message }));
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Request validation failed.', fields } });
  }
};

module.exports = {
  registerSchema,
  loginSchema,
  categoryCreateSchema,
  categoryUpdateSchema,
  postCreateSchema,
  postUpdateSchema,
  paginationSearchSchema,
  adminPaginationSchema,
  commentCreateSchema,
  commentPaginationSchema,
  statusSchema,
  featuredSchema,
  validateBody,
  validateQuery,
};
