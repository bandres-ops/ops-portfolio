// Backend-side registration response policy. Keep sensitive registration data
// out of operational and scanner responses by construction.
const pick = (source, fields) => Object.fromEntries(
  fields.filter((field) => source?.[field] !== undefined).map((field) => [field, source[field]])
);

const toStaffRegistrationDTO = (registration) => pick(registration, [
  'id', 'event_id', 'full_name', 'email', 'phone', 'ticket_type', 'ticket_price',
  'payment_status', 'checked_in', 'checked_in_at', 'paid_at', 'created_at', 'updated_at',
  'approved_by', 'approved_at', 'approved_by_name', 'approved_by_email', 'qrCodeValue',
]);

const toAdminRegistrationDTO = (registration) => pick(registration, [
  'id', 'event_id', 'full_name', 'email', 'phone', 'ticket_type', 'ticket_price',
  'payment_status', 'checked_in', 'checked_in_at', 'paid_at', 'created_at', 'updated_at',
  'approved_by', 'approved_at', 'approved_by_name', 'approved_by_email', 'qrCodeValue',
  'payment_id', 'payment_provider', 'registration_source', 'manual_reason',
  'notes', 'document_number',
]);

const toScannerRegistrationDTO = (registration) => pick(registration, [
  'id', 'full_name', 'email', 'ticket_type', 'payment_status', 'checked_in', 'checked_in_at',
]);

const MEDICAL_KEYS = [
  'medical', 'medical_info', 'medicalInfo', 'allergies', 'blood_type', 'bloodType',
  'emergency_contact', 'emergencyContact', 'medical_allergies', 'medical_medication',
  'medical_condition', 'emergency_contact_name', 'emergency_contact_phone',
];

const toPrivilegedRegistrationDetailDTO = (registration) => {
  const additionalData = registration.additional_data || {};
  const nonMedicalData = Object.fromEntries(
    Object.entries(additionalData).filter(([key]) => !MEDICAL_KEYS.includes(key))
  );

  return {
    id: registration.id,
    payment_method: registration.payment_method,
    payment_provider: registration.payment_provider,
    registration_source: registration.registration_source,
    provider_payment_id: registration.provider_payment_id,
    provider_preference_id: registration.provider_preference_id,
    buyer_total: registration.buyer_total,
    additional_data: nonMedicalData,
  };
};

const toSensitiveMedicalDTO = (registration) => ({
  registrationId: registration.id,
  medical: pick(registration.additional_data || {}, MEDICAL_KEYS),
});

module.exports = {
  toStaffRegistrationDTO,
  toAdminRegistrationDTO,
  toScannerRegistrationDTO,
  toSensitiveMedicalDTO,
  toPrivilegedRegistrationDetailDTO,
};
