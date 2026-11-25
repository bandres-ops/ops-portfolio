const toPermanentCredentialRegistrationDTO = (registration) => ({
  id: registration.id,
  full_name: registration.full_name,
  ticket_type: registration.ticket_type,
  payment_status: registration.payment_status,
  checked_in: registration.checked_in,
  checked_in_at: registration.checked_in_at,
});
module.exports = { toPermanentCredentialRegistrationDTO };
