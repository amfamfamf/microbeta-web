/** v1.29 §5: what to show for a 403 free limit or unverified email (null: not one of those). */
export function limitMessage(detail: string | undefined, message: string | undefined): string | null {
  if (detail === 'free_limit') return message ?? 'You have used your free videos. Contact the owner for more.'
  if (detail === 'email_not_verified') return 'Confirm your email address first, then try again.'
  return null
}
