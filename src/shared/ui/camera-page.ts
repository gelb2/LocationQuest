// The screens that use the camera. They load as a whole page so the browser applies their own camera permission.
// [브라우저 BFF와 응답](../../../OPERATOR-SECURITY-CANON.md#브라우저-bff와-응답)
export const cameraPage = (href: string) => /^\/(quests\/|check(?:[?#]|$))/u.test(href)
