'use strict';
const { z } = require('zod');
const { CATEGORIES, SEVERITIES, STATUSES, ROLES } = require('../config/constants');

// Strip control characters and trim; keeps normal unicode (names in any script).
const clean = (s) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
const text = (min, max, label) =>
  z.string({ error: `${label} is required` }).transform(clean).pipe(z.string().min(min, `${label} is required`).max(max, `${label} must be at most ${max} characters`));
const optionalText = (max) => z.string().transform(clean).pipe(z.string().max(max)).optional().nullable().transform((v) => (v ? v : null));

const email = z.string({ error: 'Email is required' }).trim().toLowerCase().pipe(z.string().email('Enter a valid email address').max(255));
const phone = z.string({ error: 'Phone is required' }).trim().regex(/^\+?[0-9][0-9\s\-()]{6,18}$/, 'Enter a valid phone number');
const password = z.string({ error: 'Password is required' }).min(8, 'Password must be at least 8 characters').max(72, 'Password must be at most 72 characters')
  .refine((p) => /[A-Za-z]/.test(p) && /[0-9]/.test(p), 'Password must contain at least one letter and one number');
const id = z.coerce.number().int().positive();
const publicId = z.string().uuid();

exports.register = z.object({ full_name: text(2, 120, 'Full name'), email, phone, password });
exports.verifyOtp = z.object({ email, code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code') });
exports.resendOtp = z.object({ email });
exports.login = z.object({ email, password: z.string().min(1, 'Password is required').max(200) });

exports.updateProfile = z.object({
  full_name: text(2, 120, 'Full name').optional(),
  phone: phone.optional(),
  city: optionalText(100), state: optionalText(100), pincode: optionalText(20), country: optionalText(100),
  blood_group: z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']).optional().nullable(),
  medical_notes: optionalText(500),
  share_location_default: z.boolean().optional(),
}).strict();
exports.changePassword = z.object({ current_password: z.string().min(1).max(200), new_password: password });
exports.deleteAccount = z.object({ password: z.string().min(1).max(200) });

exports.contact = z.object({
  name: text(1, 100, 'Name'), phone,
  email: z.union([email, z.literal('').transform(() => null)]).optional().nullable().transform((v) => v || null),
  relation: optionalText(50),
});

const location = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracy: z.number().min(0).max(100000).optional(),
});
exports.createRequest = z.object({
  category: z.enum(CATEGORIES, { error: 'Choose an emergency category' }),
  severity: z.enum(SEVERITIES, { error: 'Choose a severity' }),
  description: optionalText(1000),
  shareLocation: z.boolean().default(false),
  location: location.optional().nullable(),
  notifyContacts: z.boolean().default(true),
});
exports.cancelRequest = z.object({ reason: optionalText(255) });
exports.updateStatus = z.object({ status: z.enum(STATUSES), note: optionalText(500) });
exports.assign = z.object({ responderId: id });
exports.message = z.object({ body: text(1, 1000, 'Message') });
exports.listRequests = z.object({
  status: z.enum([...STATUSES, 'active', 'closed']).optional(),
  severity: z.enum(SEVERITIES).optional(),
  category: z.enum(CATEGORIES).optional(),
  scope: z.enum(['mine', 'queue', 'all']).optional(),
  q: z.string().trim().max(100).optional(),
  sort: z.enum(['newest', 'oldest', 'priority']).default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(15),
});
exports.respond = z.object({ response: z.enum(['available', 'unavailable']) });
exports.adminUsers = z.object({
  q: z.string().trim().max(100).optional(),
  role: z.enum(ROLES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});
exports.adminUpdateUser = z.object({ role: z.enum(ROLES).optional(), is_active: z.boolean().optional() }).strict();
exports.nearby = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  radius: z.coerce.number().int().min(500).max(20000).default(5000),
});
exports.idParam = z.object({ id });
exports.publicIdParam = z.object({ id: publicId });
exports.notificationsQuery = z.object({
  unread: z.enum(['true', 'false']).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
