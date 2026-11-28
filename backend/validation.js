const categories = new Set([
  'Electronics',
  'Documents',
  'School Supplies',
  'Jewellery',
  'Books',
  'Accessories',
  'Other'
]);
const maxImageDataUrlLength = 7_000_000;

export function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

export function validateRegistration(body) {
  const fullName = typeof body?.fullName === 'string' ? body.fullName.trim() : '';
  const email = normalizeEmail(body?.email);
  const password = typeof body?.password === 'string' ? body.password : '';

  if (fullName.length < 2 || fullName.length > 80) {
    return { error: 'Name must be between 2 and 80 characters.' };
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: 'Enter a valid email address.' };
  }
  if (password.length < 8 || password.length > 128) {
    return { error: 'Password must be between 8 and 128 characters.' };
  }

  return { value: { fullName, email, password } };
}

export function validateLogin(body) {
  const email = normalizeEmail(body?.email);
  const password = typeof body?.password === 'string' ? body.password : '';

  if (!email || email.length > 254 || !password || password.length > 128) {
    return { error: 'Enter a valid email address and password.' };
  }

  return { value: { email, password } };
}

export function validateReport(body) {
  if (body?.imageUri !== undefined && typeof body.imageUri !== 'string') {
    return { error: 'The report image must be a PNG, JPEG, or WebP data URL.' };
  }
  if (body?.reward !== undefined && typeof body.reward !== 'string') {
    return { error: 'Reward must be text.' };
  }

  const type = body?.type;
  const title = typeof body?.title === 'string' ? body.title.trim() : '';
  const category = typeof body?.category === 'string' ? body.category.trim() : '';
  const location = typeof body?.location === 'string' ? body.location.trim() : '';
  const description = typeof body?.description === 'string' ? body.description.trim() : '';
  const reward = typeof body?.reward === 'string' ? body.reward.trim() : '';
  const imageUri = typeof body?.imageUri === 'string' ? body.imageUri : undefined;

  if (!['lost', 'found'].includes(type)) return { error: 'Choose lost or found for the report.' };
  if (!title || title.length > 70) return { error: 'Item title must be between 1 and 70 characters.' };
  if (!categories.has(category)) return { error: 'Choose a valid item category.' };
  if (!location || location.length > 100) return { error: 'Location must be between 1 and 100 characters.' };
  if (!description || description.length > 800) return { error: 'Description must be between 1 and 800 characters.' };
  if (reward.length > 40) return { error: 'Reward must be 40 characters or fewer.' };
  if (type === 'found' && reward) return { error: 'Rewards can only be added to lost-item reports.' };
  if (imageUri && (
    imageUri.length > maxImageDataUrlLength ||
    !/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(imageUri)
  )) {
    return { error: 'Choose a PNG, JPEG, or WebP image up to 5 MB.' };
  }

  return {
    value: {
      type,
      title,
      category,
      location,
      description,
      reward: reward || null,
      imageUri: imageUri || null
    }
  };
}

export function validateClaim(body) {
  const message = typeof body?.message === 'string' ? body.message.trim() : '';
  if (message.length < 15 || message.length > 600) {
    return { error: 'Claim message must be between 15 and 600 characters.' };
  }
  return { value: { message } };
}

export function isItemStatus(value) {
  return ['open', 'in-review', 'claimed', 'resolved'].includes(value);
}

export function isUuid(value) {
  return typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export function isClaimReviewStatus(value) {
  return value === 'approved' || value === 'rejected';
}
