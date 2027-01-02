// The page that the link of a new sign-in email opens, and the one of two accounts that become one (/account/email, ?join=1). The app shows the same.
export const EMAIL_LINK = {
  change: { title: 'Confirm your new email', text: 'Press the button and you sign in with this address from now on. Every other device is signed out.', button: 'Confirm this address' },
  join: { title: 'Join your two accounts', text: 'The email names the account that yours goes into. Press the button only when both are yours: the orders, quotes, messages and points of this address move there, and whoever signs in there sees them. This cannot be taken back.', button: 'Join the accounts' },
  broken: { title: 'This link is not complete', text: 'Open it again from the email, or ask for a new one.' }
} as const;
