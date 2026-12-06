// An operator request answered 401 cannot succeed by pressing again: there is no operator sign-in, or the 12-hour sign-in ended. The
// operator site's sign-in asks for the username and password and comes back to the screen open now. 403 OPERATOR_AUTH_REQUIRED was the
// 30-minute authenticator window, not asked for since 2026-12-06; it is still read here in case the step is turned back on.
// [최고관리자 계정](../../../OPERATOR-SECURITY-CANON.md#최고관리자-계정)

/** The sign-in that returns to this screen after the username and password. */
export const operatorSignInHref = () => '/admin/login?next=' + encodeURIComponent(location.pathname + location.search)

/** True for an answer that needs the operator to sign in again. */
export const needsOperatorSignIn = (status: number, code?: string) => status === 401 || (status === 403 && code === 'OPERATOR_AUTH_REQUIRED')

/** Opens the sign-in when the answer needs it, and says whether it did. */
export function signInAgainIfNeeded(status: number, code?: string) {
  if (!needsOperatorSignIn(status, code)) return false
  location.assign(operatorSignInHref())
  return true
}
