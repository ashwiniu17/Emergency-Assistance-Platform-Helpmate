'use strict';
/** Never return password hashes or internal flags to clients. */
exports.publicUser = (u) => ({
  id: u.id, fullName: u.full_name, email: u.email, phone: u.phone, role: u.role,
  profileImage: u.profile_image ? `/uploads/avatars/${u.profile_image}` : null,
  city: u.city, state: u.state, pincode: u.pincode, country: u.country,
  bloodGroup: u.blood_group, medicalNotes: u.medical_notes,
  shareLocationDefault: !!u.share_location_default, createdAt: u.created_at,
});
