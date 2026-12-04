import 'server-only'

/** Who runs the service. The privacy policy and the location terms stay closed until every value is set. */
export function serviceProvider() {
  const { LOCATIONQUEST_PROVIDER_NAME: name, LOCATIONQUEST_PROVIDER_ADDRESS: address, LOCATIONQUEST_PROVIDER_PHONE: phone,
    LOCATIONQUEST_PROVIDER_EMAIL: email, LOCATIONQUEST_PRIVACY_OFFICER: officer, LOCATIONQUEST_TERMS_DATE: date } = process.env
  return name && address && phone && email && officer && date ? { name, address, phone, email, officer, date } : undefined
}
