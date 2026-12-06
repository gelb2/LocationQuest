// An operator request answered 401 (no operator sign-in) or 403 OPERATOR_AUTH_REQUIRED (the authenticator code is older than 30 minutes)
// cannot succeed by pressing again. The operator site's sign-in asks for the code and comes back to the screen open now.
// [최고관리자 계정](../../../OPERATOR-SECURITY-CANON.md#최고관리자-계정)

/** The sign-in that returns to this screen after the code. */
export const operatorSignInHref = () => '/admin/login?next=' + encodeURIComponent(location.pathname + location.search)

/** True for an answer that needs the operator to sign in again. */
export const needsOperatorSignIn = (status: number, code?: string) => status === 401 || (status === 403 && code === 'OPERATOR_AUTH_REQUIRED')

/** Opens the sign-in when the answer needs it, and says whether it did. */
export function signInAgainIfNeeded(status: number, code?: string) {
  if (!needsOperatorSignIn(status, code)) return false
  location.assign(operatorSignInHref())
  return true
}
