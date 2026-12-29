export const AuthEvents = {
  /** Every session of the user ended (signed out everywhere, blocked or deleted): open sockets must be closed. */
  SessionsEnded: 'auth.sessions_ended',
} as const;

export interface SessionsEndedEvent { userId: string }
