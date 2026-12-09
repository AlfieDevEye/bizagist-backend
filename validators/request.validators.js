const yup = require('yup');
const { isBizagistCloudinaryUrl } = require('../utils/cloudinary-url');

const email = yup.string().trim().email().max(254).required();
const password = yup.string()
  .test('password-min-characters', 'Password must be at least 8 characters.', (value) => !value || [...value].length >= 8)
  .test('password-max-bytes', 'Password must be no more than 72 UTF-8 bytes.', (value) => !value || Buffer.byteLength(value, 'utf8') <= 72)
  .required();
const strictObject = (shape) => yup.object().shape(shape).noUnknown(true).strict();

const registerSchema = strictObject({
  name: yup.string().trim().min(1).max(100).required(),
  email,
  password,
});

const loginSchema = strictObject({ email, password });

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
